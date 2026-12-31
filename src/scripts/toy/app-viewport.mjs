import {supports} from './reward-sdk.mjs';
import {appMode} from './fullscreen.mjs';

const mobile=s=>s?.deviceType==='phone'||s?.deviceType==='tablet';
const sides=['top','right','bottom','left'];
const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:0;
// The platform reports CSS pixels, including the top capsule. Avoid a
// second device-pixel scaling or clipping a valid 98px preview inset.
const dimension=(size,reported,px)=>Math.ceil(Math.min(positive(px),positive(size)/3));
export function safeEdges(state,w,h){
  const area=state?.safeArea||{},vp=state?.viewport||{};
  // During rotation an old portrait rectangle can precede a new landscape one.
  if(!mobile(state)||vp.width&&vp.height&&(vp.width>vp.height)!==(w>h))return [0,0,0,0];
  return sides.map((side,i)=>i%2?dimension(w,vp.width,area[side]):dimension(h,vp.height,area[side]));
}
function bounded(task,ms=3500){
  let timer;
  return Promise.race([task,new Promise((_,fail)=>timer=setTimeout(()=>fail(Error('timeout')),ms))])
    .finally(()=>clearTimeout(timer));
}
function response(res){
  if(res===false||res?.code!=null&&res.code!==0||res?.status!=null&&res.status!=='ok')
    throw Error('host declined');
  return res?.data??res;
}
// One owner at the top of our game. Nested same-origin match frames only see
// the two operations in the adapter, and no authorization or storage bridge.
export function bindAppViewport(doc,sdk){
  const root=doc.documentElement,win=doc.defaultView;
  let state,stop,closed=false,switchable=false,turn=0,request=0,moving=false,timer;
  const announce=()=>doc.dispatchEvent(new win.Event('toycontainerchange'));
  const measure=()=>{
    const values=safeEdges(state,win.innerWidth,win.innerHeight);
    if(values.some(Boolean))root.dataset.toyEdge='1';else delete root.dataset.toyEdge;
    sides.forEach((side,i)=>{
      const key='--toy-'+side,val=values[i]+'px';
      if(!values[i])root.style.removeProperty(key);
      else if(root.style.getPropertyValue(key)!==val)root.style.setProperty(key,val);
    });
  };
  function accept(s){
    if(closed||!s||typeof s!=='object')return;
    ++turn;state=s;measure();
    if(mobile(s)&&switchable)doc[appMode]=adapter;
    else if(doc[appMode]===adapter)delete doc[appMode];
    announce();
  }
  const read=async()=>{
    const current=turn,id=++request;
    try{
      const data=response(await bounded(sdk.getContainerState(),2000));
      if(!closed&&turn===current&&id===request)accept(data);
    }catch{/* Optional. Wait for an authoritative update from the host. */}
  };
  function resize(){
    if(closed)return;
    measure();clearTimeout(timer);
    if(!doc.hidden)timer=setTimeout(read,220);
  }
  const adapter={
    active:()=>!!state?.immersive,
    async set(full){
      if(moving||closed||!switchable)return {fullscreen:adapter.active(),reason:'busy'};
      moving=true;const current=turn;
      try{
        // Call directly inside the tap. The documented method resolves void.
        response(await bounded(sdk.setContainerMode({orientation:full?'landscape':'auto',immersive:full})));
        if(closed)return {fullscreen:false,reason:'disposed'};
        if(full)delete root.dataset.toyWindowed;else root.dataset.toyWindowed='1';
        if(current===turn||adapter.active()!==full)await read();
        if(adapter.active()!==full){
          clearTimeout(timer);timer=setTimeout(read,440);
        }
        return {fullscreen:adapter.active()};
      }catch{
        return {fullscreen:adapter.active(),reason:'denied'};
      }finally{moving=false;}
    }
  };
  const ready=(async()=>{
    if(!sdk||typeof sdk.getContainerState!=='function')return;
    const [hasState,mode,listener]=await Promise.all(['getContainerState','setContainerMode','onContainerChange'].map(k=>supports(sdk,k)));
    if(closed||!hasState)return;
    switchable=mode;
    if(listener)try{stop=sdk.onContainerChange(accept);}catch{/* May be unsupported on web. */}
    win.addEventListener('resize',resize);
    doc.addEventListener('visibilitychange',resize);
    await read();
  })();
  function release(){
    if(closed)return;
    closed=true;clearTimeout(timer);
    if(typeof stop==='function')try{stop();}catch{/* Host may have torn down. */}
    if(doc[appMode]===adapter)delete doc[appMode];
    win.removeEventListener('resize',resize);
    doc.removeEventListener('visibilitychange',resize);
    delete root.dataset.toyEdge;
    for(const side of sides)root.style.removeProperty('--toy-'+side);
    if(state)announce();
  }
  return {ready,release};
}
