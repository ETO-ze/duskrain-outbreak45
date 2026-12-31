// Tests for the *extracted* ZIP. Uses the actual front door and real input.
// No data or SDK is supplied by the harness apart from the ZIP contents.
import {strict as assert} from 'node:assert';
import {join} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';
import {launch,harness,stats,tick} from './harness.mjs';
import {readFileSync} from 'node:fs';
const {names}=JSON.parse(readFileSync(new URL('../../src/catalog/content.json',import.meta.url),'utf8'));
const [source,out,mode='all']=process.argv.slice(2);
const browser=await launch(),summary={};
mkdirSync(out,{recursive:true});
const ids=[...Object.keys(names),'map34','wind'];
const rules=['hero','classic','evolution'],strains=['mist','guard','spore','howl','rush'];
const round=n=>Number(n.toFixed(3));

async function run(id,options,fn){
  const data=summary[id]={},rig=await harness(browser,source,join(out,id),options);
  try{
    const menu=await rig.menu();
    await menu.locator('.grid button').last().waitFor();
    await menu.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())));
    assert.equal(await menu.locator('[data-id]').count(),16);
    assert.equal(await menu.locator('.grid [aria-pressed=true]').count(),1);
    const select=async(map,type,role='human',strain='rush',side='T')=>{
      for(const value of [map,type])await menu.locator('[data-id='+value+']').click();
      if(type!=='roam')await menu.locator('#role').selectOption(role);
      await menu.locator('#strain').selectOption(strain);
      await menu.locator('#side').selectOption(side);
    };
    const enter=async(direct=true)=>{
      const start=Date.now(),control=menu.locator(direct?'#play':'#setup');
      if(options.touch)await control.tap();else await control.click();
      const f=await rig.waitRoom();
      if(direct)await tick(f,.29);else await f.locator('.start').waitFor();
      (data.load??=[]).push(Date.now()-start);
      return f;
    };
    const pause=async f=>{
      await rig.page.keyboard.press('Escape');
      await f.locator('#leave-button').waitFor();
      assert.equal((await stats(f)).running,false);
    };
    const leave=async f=>{
      if((await stats(f))?.running)await pause(f);
      await f.locator('#leave-button').click();
      await menu.locator('#play').waitFor();
      assert.equal(await menu.locator('#stage iframe').count(),0);
    };
    await fn({data,rig,menu,select,enter,pause,leave,page:rig.page});
    data.ok=true;
    console.log(id,'OK',rig.seen.size,'files');
  }catch(error){
    data.error=String(error).slice(0,280);
    await rig.snap('failed').catch(()=>{});
    console.error(id,data.error);
    throw error;
  }finally{
    try{await rig.close(data);}
    finally{writeFileSync(join(out,'report.json'),JSON.stringify(summary,null,2)+'\n');}
  }
}

async function openAll({data,rig,menu,select,enter,leave,page}){
  data.maps=[];
  await menu.locator('#about').click();
  await menu.locator('#ack').click();
  assert.equal(await menu.locator('#guide').isVisible(),false);
  const before=await menu.locator('#location').textContent();
  await menu.locator('#shuffle').click();
  assert.notEqual(await menu.locator('#location').textContent(),before);
  for(const [i,id] of ids.entries()){
    const rule=rules[i%3],role=['human','mother','random'][i%3],strain=strains[i%5];
    await select(id,rule,role,strain,i%2?'CT':'T');
    const f=await enter();
    await f.waitForFunction(()=>window.__duskDrill.status().audio.ready,null,{timeout:15000});
    const s=await stats(f);
    assert.deepEqual([s.zone,s.mode,s.targets,s.rule,s.role,s.strain,s.options],[id,'siege',11,rule,role,strain,12]);
    assert.ok(s.pose.every(Number.isFinite)&&s.visible&&s.audio.samples>0&&!s.audio.failed);
    if(i===0){
      await rig.snap('opening');
      await page.keyboard.down('w');
      await tick(f,s.elapsed+.52);await page.keyboard.up('w');
      const next=await stats(f);
      data.meters=round(Math.hypot(next.pose[0]-s.pose[0],next.pose[2]-s.pose[2]));
      assert.ok(data.meters>.32,'movement');
      await page.keyboard.press('2');await tick(f,next.elapsed+.41);
      assert.equal(await f.evaluate(()=>window.__duskDrill.status().bio.slot),2);
      await page.keyboard.press('3');await tick(f,next.elapsed+.86);
      assert.equal(await f.evaluate(()=>window.__duskDrill.status().bio.slot),3);
      await page.keyboard.press('1');await tick(f,next.elapsed+1.35);
      assert.equal(await f.evaluate(()=>window.__duskDrill.status().bio.slot),1);
      await tick(f,next.elapsed+2.35);
      await page.mouse.down();await tick(f,next.elapsed+2.79);await page.mouse.up();
      data.shots=await f.evaluate(()=>window.__duskDrill.status().shots);
      assert.ok(data.shots>0,'weapon fired');
    }
    data.maps.push({id,rule,role,strain,targets:s.targets,samples:s.audio.samples,ready:s.audio.ready,materials:s.textures});
    await leave(f);
    assert.equal(await menu.locator('.grid [aria-pressed=true]').getAttribute('data-id'),id);
    console.log(id,rule,role,strain);
  }
  await menu.goto(menu.url(),{waitUntil:'domcontentloaded'});await menu.locator('.grid button').last().waitFor();
  assert.equal(await menu.locator('.grid [aria-pressed=true]').getAttribute('data-id'),ids.at(-1));
}

async function recycle({data,rig,menu,select,enter,pause,leave}){
  await select('wind','hero');
  const f=await enter();data.circuit=[];
  for(let loop=0;loop<3;loop++)for(const [i,id] of ids.entries()){
    await pause(f);
    await f.locator('#drill-options').click();
    await f.locator('[data-sector]').selectOption(id);
    const rule=[...rules,'roam'][i%4];
    await f.locator('[data-rule='+rule+']').click();
    if(rule==='roam')await f.locator('select[name=site]').first().selectOption({index:1});
    await f.locator('.start').click();
    await f.waitForFunction(zone=>{
      const s=window.__duskDrill.status();
      return s.running&&s.bio.zone===zone&&s.elapsed>.38;
    },id,{timeout:24000});
    const s=await stats(f);
    assert.equal(s.rule,rule);
    assert.equal(s.targets,rule==='roam'?0:11);
    assert.equal(rig.game(),f,'Frame was replaced');
    data.circuit.push({id,rule,geometry:s.geometry,textures:s.textures});
  }
  data.deltas=ids.map((id,i)=>{
    const [a,b,c]=[0,1,2].map(l=>data.circuit[l*ids.length+i]);
    return {id,textures:[b.textures-a.textures,c.textures-b.textures],geometry:[b.geometry-a.geometry,c.geometry-b.geometry]};
  });
  await leave(f);
  assert.equal(await menu.locator('.rules [aria-pressed=true]').getAttribute('data-id'),'roam');
  assert.equal(await menu.locator('.grid [aria-pressed=true]').getAttribute('data-id'),'wind');
  for(const d of data.deltas)assert.ok(d.textures[1]<=4&&d.geometry[1]<=4,'Accumulated GPU resources on '+d.id);
}

async function gear({data,rig,menu,select,enter,leave}){
  await select('map26','hero','human','rush','CT');
  let f=await enter(false);
  const before=await stats(f);
  assert.equal(before.running,false);
  await f.locator('.kit-summary').click();
  await f.locator('dialog[open] select[name=primary]').selectOption('m4a1');
  await f.locator('dialog[open] select[name=secondary]').selectOption('deagle');
  await f.locator('dialog[open] select[name=knife]').selectOption('default-t-vanilla');
  await f.locator('[data-kit=growth]').click();
  await f.locator('[data-plus=jump]').click();
  await f.locator('[data-apply]').click();
  await f.locator('[data-strain=guard]').click();
  await f.locator('[data-sector]').selectOption('map31');
  await f.locator('[data-rule=evolution]').click();
  await f.locator('.start').click();
  await tick(f,.81);
  const s=await stats(f);
  assert.equal(s.zone,'map31');assert.equal(s.rule,'evolution');assert.equal(s.strain,'guard');
  assert.equal(s.model,'m4a1');await rig.snap('m4');
  await leave(f);
  assert.equal(await menu.locator('#strain').inputValue(),'guard');
  assert.equal(await menu.locator('#location').textContent(),names.map31);
  await menu.goto(menu.url(),{waitUntil:'domcontentloaded'});await menu.locator('#play').waitFor();
  f=await enter();await tick(f,.86);
  data.loaded=await f.evaluate(()=>{
    const s=window.__duskDrill.status(),record=s.bio.profile;
    return {model:s.model,primary:record.pack.primary,secondary:record.pack.secondary,
      blade:record.pack.blade,jump:record.skills.jump,strain:s.bio.strain,zone:s.bio.zone};
  });
  assert.deepEqual(data.loaded,{model:'m4a1',primary:'m4a1',secondary:'deagle',blade:'default-t-vanilla',jump:1,strain:'guard',zone:'map31'});
}

async function steer({data,rig,menu,select,enter,page}){
  await select('map7','hero','human','rush');
  const f=await enter(false);
  await f.locator('.start').tap();
  await tick(f,.42);
  await rig.snap('live');
  const r=await f.locator('.touch-joystick').boundingBox();
  assert.ok(r&&r.width>45&&r.height>45,'movement stick');
  const client=await page.context().newCDPSession(page);
  const touch=(type,pts)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
  const a=await stats(f);
  const x=r.x+r.width*.5,y=r.y+r.height*.5;
  await touch('touchStart',[[x,y]]);
  await touch('touchMove',[[x,y-r.height*.43]]);
  await tick(f,a.elapsed+.58);
  await touch('touchEnd',[]);
  const b=await stats(f);
  const [cx,cy]=await f.evaluate(()=>[innerWidth*.63,innerHeight*.42]);
  await touch('touchStart',[[cx,cy]]);
  for(let i=1;i<7;i++)await touch('touchMove',[[cx-10*i,cy+2*i]]);
  await touch('touchEnd',[]);
  await tick(f,b.elapsed+.17);
  const c=await stats(f);
  data.move=round(Math.hypot(a.pose[0]-b.pose[0],a.pose[2]-b.pose[2]));
  data.look=round(Math.abs(c.pose[3]-b.pose[3]));
  data.dpr=await f.evaluate(()=>devicePixelRatio);
  assert.ok(data.move>.45&&data.look>.025,'Joystick and camera must both move');
  assert.equal(c.targets,11);
  await client.detach();
}
async function combat({data,rig,select,enter}){
  await select('map23','hero','mother','guard');
  const f=await enter();
  await tick(f,8.45);
  data.active=await f.evaluate(()=>{
    const s=window.__duskDrill.status();
    return {infected:s.bio.infected,humans:s.bio.humans,mother:s.player.mother,strain:s.player.strain,phase:s.bio.phase,round:s.match.round};
  });
  assert.equal(data.active.phase,'active');assert.ok(data.active.humans>0&&data.active.infected>0&&data.active.mother);
  await rig.snap('outbreak');
  await f.waitForFunction(()=>{
    const s=window.__duskDrill.status();return s.done||s.match.round>1;
  },null,{timeout:245000});
  data.finish=await f.evaluate(()=>{
    const s=window.__duskDrill.status();
    return {elapsed:s.elapsed,humans:s.bio.humans,infected:s.bio.infected,mutations:s.bio.mutations,
      verdict:s.match.last,score:[s.match.human,s.match.infected],xp:s.bio.profile.xp};
  });
  assert.equal(data.finish.score[0]+data.finish.score[1],1);
  await f.waitForFunction(()=>window.__duskDrill.status().match.round===2,null,{timeout:16000});
  await tick(f,.23);data.resumed=true;
}
try{
  if(mode==='direct'||mode==='all')await run('direct',{},openAll);
  if(mode==='circuit'||mode==='all')await run('circuit',{},recycle);
  if(mode==='gear'||mode==='all')await run('gear',{},gear);
  if(mode==='phone'||mode==='all'){
    await run('phone',{width:844,height:390,touch:true},steer);
    await run('hiDpi',{width:915,height:412,touch:true,standalone:true},steer);
  }
  if(mode==='round'||mode==='all')await run('round',{width:1160,height:660},combat);
}finally{await browser.close();}
