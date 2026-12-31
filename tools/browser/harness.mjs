// All frames are fulfilled from disk. Every unrecognized host/path is blocked.
import {chromium} from 'playwright-core';
import {strict as assert} from 'node:assert';
import {existsSync,statSync,mkdirSync,writeFileSync} from 'node:fs';
import {extname,resolve,sep,join} from 'node:path';
const gpuArgs=['--disable-background-networking','--disable-sync','--no-first-run',
  '--enable-gpu','--enable-webgl','--ignore-gpu-blocklist','--use-angle=d3d11',
  '--force-high-performance-gpu','--enable-unsafe-swiftshader','--disable-gpu-watchdog',
  '--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'];
if(process.platform!=='win32')gpuArgs.splice(gpuArgs.indexOf('--use-angle=d3d11'),1);

export const base='https://www.bilibilitoy.com/toy/test/embedded/duskrain/';
const parent='https://player.invalid/embed/';
export const sdkUrl='https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js';
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.json':'application/json','.mp3':'audio/mpeg','.woff2':'font/woff2','.svg':'image/svg+xml'};
export const launch=()=>chromium.launch({channel:'chrome',headless:true,args:[...gpuArgs,'--mute-audio','--disable-component-update',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1']});
export async function harness(browser,folder,out,{width=1440,height=810,touch=false,alter,expected,denyStorage=false,standalone=false,pointer=true,params=''}={}){
  const directory=resolve(folder);
  let viewportRequests=0;
  mkdirSync(out,{recursive:true});
  const ctx=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,deviceScaleFactor:touch&&standalone?2:1,
    locale:'zh-CN',serviceWorkers:'block',reducedMotion:'reduce'});
  const seen=new Set(),miss=new Set(),external=new Set(),errors=[],diagnostics=[];
  const trace=msg=>{
    if(!errors.includes(msg)){
      errors.push(msg);
      console.error(msg.slice(0,310));
    }
  };
  const page=await ctx.newPage();
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>trace(e.stack||e.message));
  page.on('console',msg=>{
    const s=msg.text();
    // Only the explicit no-lock test expects this browser diagnostic. It has
    // to demonstrate a working camera, including Alt-to-recenter, separately.
    if(!pointer&&/^Blocked pointer lock on an element because the element's frame is sandboxed/.test(s)){
      diagnostics.push(s);return;
    }
    if(msg.type()==='error'&&expected?.(s)){diagnostics.push(s.slice(0,220));return;}
    if(msg.type()==='error'||/Shader Error|Missing export|缺少|加载失败/.test(s))trace(s);
    else if(msg.type()==='warning'&&diagnostics.length<12)diagnostics.push(s.slice(0,200));
  });
  if(denyStorage)await ctx.addInitScript(()=>{
    for(const key of ['localStorage','sessionStorage','caches','indexedDB'])Object.defineProperty(window,key,{get(){throw new DOMException('Storage disabled','SecurityError');}});
  });
  await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());
    try{
      if(u.href===parent)return await route.fulfill({contentType:mime['.html'],body:
        '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{margin:0;border:0}iframe{display:block;width:100vw;height:100dvh}</style>'+
        '<iframe sandbox="allow-same-origin allow-scripts'+(pointer?' allow-pointer-lock':'')+'" allow="fullscreen; autoplay" src="'+base+'index.html'+params+'"></iframe>'});
      if(u.pathname==='/favicon.ico')return await route.fulfill({status:204});
      if(alter&&await alter(route,u))return;
      if(u.href===sdkUrl){
        viewportRequests++;
        return await route.fulfill({contentType:mime['.js'],body:'/* Web: no App bridge. */'});
      }
      if(!u.href.startsWith(base)){
        external.add(u.origin+u.pathname);
        return await route.abort('blockedbyclient');
      }
      const name=decodeURIComponent(u.pathname.slice(new URL(base).pathname.length));
      const file=resolve(directory,name);
      assert.ok(file.startsWith(directory+sep),'Scope violation');
      if(!existsSync(file)||!statSync(file).isFile()){
        miss.add(name);
        return await route.fulfill({status:404,body:'missing'});
      }
      seen.add(name);
      return await route.fulfill({path:file,contentType:mime[extname(name)]||'application/octet-stream'});
    }catch(error){
      if(!page.isClosed()&&!/closed|canceled|aborted/i.test(error.message))trace(String(error));
    }
  });
  const snap=key=>page.screenshot({path:join(out,key+'.jpg'),type:'jpeg',quality:85});
  const menu=async()=>{
    await page.goto(standalone?base+'index.html'+params:parent,{waitUntil:'domcontentloaded'});
    const el=standalone?page:page.frameLocator('iframe');
    await el.locator('#arena').waitFor();
    await el.locator('#boot[hidden]').waitFor({state:'attached'});
    const menuFrame=page.frames().find(f=>f.url().startsWith(base+'index.html'));
    // The embedded renderer and its outer page may present on different
    // frames. Do not dispatch real input before Chrome paints the menu.
    const painted=()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())));
    await page.waitForLoadState('load');
    await menuFrame.evaluate(painted);
    if(!standalone)await page.evaluate(painted);
    if(!standalone&&!touch){
      // Wait for the first pointer crossing to enter the cross-site iframe.
      // Do not replay any clicks, touches or in-game controls.
      for(let i=0;i<12;i++){
        await page.mouse.move(12+i,12);
        if(await menuFrame.evaluate(()=>document.documentElement.matches(':hover')))break;
        await menuFrame.evaluate(painted);
      }
      assert.ok(await menuFrame.evaluate(()=>document.documentElement.matches(':hover')));
    }
    return menuFrame;
  };
  const game=()=>page.frames().find(f=>f.url().startsWith(base+'private.html'));
  const waitRoom=async()=>{
    const end=Date.now()+35000;
    for(;Date.now()<end;){
      if(errors.length)throw Error(errors[0]);
      const f=game();
      if(f&&await f.evaluate(()=>!!window.__duskDrill).catch(()=>false))return f;
      await page.waitForTimeout(100);
    }
    throw Error('game frame not mounted');
  };
  const close=async(report={})=>{
    const status={...report,errors,diagnostics,viewportRequests,miss:[...miss],external:[...external],seen:[...seen]};
    writeFileSync(join(out,'status.json'),JSON.stringify(status,null,2)+'\n');
    await ctx.close();
    assert.equal(errors.length+miss.size+external.size,0,'Unexpected error or attempted network access');
  };
  return {ctx,page,menu,game,waitRoom,snap,errors,diagnostics,seen,close};
}

export const stats=f=>f.evaluate(()=>{
  const s=window.__duskDrill?.status();if(!s)return null;
  const {running,mode,bio,memory,elapsed,player,targets,visible,model,finish,audio}=s;
  const {x,y,z,yaw,pitch}=player;
  return {running,mode,zone:bio?.zone,rule:bio?.rule,role:bio?.role,strain:bio?.strain,phase:bio?.phase,elapsed,targets,visible,model,finish,audio,
    pose:[x,y,z,yaw,pitch],options:document.querySelector('[data-sector]')?.options?.length,
    geometry:memory.geometries,textures:memory.textures};
});
export const tick=(f,dt=.26)=>f.waitForFunction(t=>{
  const s=window.__duskDrill?.status();return s?.running&&s.elapsed>t;
},dt,{timeout:18000});
