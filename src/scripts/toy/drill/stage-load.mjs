import {notifyPortal} from '../../../client/portal-bridge.js';
import {loadCast} from './classic-cast.mjs';
import {sectorName} from './sector-info.mjs';

export function returnToLobby(){
  if(window.parent!==window)notifyPortal('return');
  else location.replace(new URL('./index.html?tab=play',document.baseURI));
}

// A transfer owns just its own controller, watchdog and buttons. Slow or
// abandoned work must not replace a newer match or partially reveal its HUD.
export function stageLoad(sector,back=returnToLobby){
  const controller=new AbortController(),{signal}=controller;
  const screen=document.createElement('section');
  screen.className='station-prep sector-transit';
  screen.setAttribute('role','status');
  screen.innerHTML=`<div><small>DUSKRAIN　 /　 <span></span></small><h2></h2>
    <progress aria-label="地图和角色资源"></progress><p aria-live="polite"></p>
    <button type="button" class="try-again" hidden>重新加载</button>
    <button type="button" class="go-back"></button></div>`;
  const find=s=>screen.querySelector(s),name=sector?sectorName(sector):'训练场';
  if(sector){
    // url() in a custom property is resolved from the stylesheet's folder.
    const cover=new URL('./assets/siege-'+sector+'.webp',document.baseURI);
    screen.style.setProperty('--scene','url("'+cover.href+'")');
  }
  find('span').textContent=sector?'变异模式':'个人训练';
  find('h2').textContent=name;
  const bar=find('progress'),info=find('p'),retry=find('.try-again'),exit=find('.go-back');
  exit.textContent=back===returnToLobby?'返回大厅':'返回配置';
  let timer=0,closed=false,failed=false,timeout,transferred=0;
  const expire=new Promise((_,reject)=>{timeout=reject;});
  // A timeout is also handled when there is no async work outstanding.
  expire.catch(()=>{});
  const deadline=()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>{
      timeout(new Error('scene-timeout'));controller.abort();
    },35000);
  };
  function detach(){
    clearTimeout(timer);window.removeEventListener('pagehide',onHide);
  }
  function close(){
    if(closed)return;
    closed=true;detach();controller.abort();screen.remove();
  }
  function tell(message,n,total){
    if(closed||failed||signal.aborted)return;
    // Repeated progress callbacks for the same byte count do not qualify
    // as progress. A healthy, slow download may take longer than 35 s.
    if(!timer||(total?n>transferred:info.textContent!==message))deadline();
    if(total){bar.max=total;bar.value=n;transferred=Math.max(n,transferred);}else bar.removeAttribute('value');
    if(info.textContent===message)return;
    info.textContent=message;
    if(back===returnToLobby)notifyPortal('toy-transfer',{message,moving:true});
  }
  function fail(error,again=()=>location.reload()){
    if(closed||failed)return;
    failed=true;detach();controller.abort();
    console.error('DUSKRAIN',name,error);
    const graphic=/webgl|graphics context|gpu/i.test(String(error));
    find('h2').textContent=graphic?'无法显示游戏画面':name+'未能载入';
    info.textContent=graphic?'图形设备不可用。请关闭多余的游戏页面，确认浏览器启用了硬件加速后重试。':
      error?.message==='scene-timeout'?'加载长时间没有进展，可重试或返回。':'资源未就绪，请重新加载。已经缓存的部分可以继续使用。';
    bar.hidden=true;retry.hidden=false;
    retry.onclick=()=>{close();again();};
    retry.focus({preventScroll:true});
    if(back===returnToLobby)notifyPortal('shown');
  }
  // A cached document resumes with its existing DOM and in-flight transfer.
  function onHide(event){if(!event.persisted)close();}
  window.addEventListener('pagehide',onHide);
  exit.onclick=()=>{close();back();};
  document.body.append(screen);
  tell(sector?'正在检查地图和角色缓存':'正在准备训练场');
  return {screen,signal,close,tell,fail,wait:job=>Promise.race([job,expire]),
    get closed(){return closed;},get failed(){return failed;}};
}

export async function loadSector(id,loader,hive){
  const {signal,tell}=loader;
  const [{openFiles},{media},{openScene}]=await Promise.all([
    import('./scene-files.mjs'),import('../assets.mjs'),import('./map34.mjs')
  ]);
  signal.throwIfAborted();
  const local=__TOY_SIEGE_LOCAL__&&['127.0.0.1','localhost'].includes(location.hostname)?async hash=>{
    const res=await fetch('./assets/siege-parts/'+hash+'.bin',{signal});
    if(!res.ok)throw Error('本地测试分块缺失');
    return new Uint8Array(await res.arrayBuffer());
  }:null;
  const [level,cast]=await openFiles(media,__TOY_SIEGE_PACKS__,id,{
    signal,local,includeCast:!hive,update(n,total,{hits,uncached}){
      const progress=Math.floor(n/total*100)+'%';
      tell(n===total?(uncached?'存储空间不足，本局仍可游玩':'正在校验地图资源'):
           (hits===n?'读取缓存 ':'正在加载 ')+progress,n,total);
    }
  });
  signal.throwIfAborted();tell(hive?'正在准备地图与碰撞':'正在准备地图和角色');
  const [zone,library]=await Promise.all([openScene(level,id),hive||loadCast(cast)]);
  zone.hive=library;
  return zone;
}
