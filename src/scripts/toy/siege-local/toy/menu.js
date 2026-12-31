import {bindAppViewport} from 'virtual:solo-container';
import {isGameFullscreen,requestGameFullscreen} from '../../fullscreen.mjs';
const fields=[
 ['map7','77号研究所','沿蓝线穿过中庭，留意天台上方的突袭。'],
 ['map11','山谷矿区','守住矿车与石墙之间的隘口，给队伍留一条退路。'],
 ['map17','游乐场','绕过旋转台，利用二层走廊掩护广场上的队友。'],
 ['map22','失重山谷','低重力会延长滞空时间。起跳前看好落点和身后的追兵。','低重力'],
 ['map23','生化实验室','培养舱隔断了视野，分守两翼，交叉掩护走廊。'],
 ['map26','变异工地','踩上蓝色平台腾空转点，想从台面穿过时按下蹲。','升降台'],
 ['map31','死亡沙漠','贴着砂岩矮墙移动，越过木箱前先看拱门背后。'],
 ['map35','死亡基地','利用库房外的货箱换弹，转入室内时提防侧门。'],
 ['map37','古城遗迹','神殿外射界开阔，变异体可借昏暗的甬道绕到后方。'],
 ['map38','死亡工厂','绕着箱堆甩开追击，转过拐角再装填弹药。'],
 ['map34','圣诞游乐场','从飘雪的广场向断桥集结，盯住长廊和树旁站台。'],
 ['wind','风洞训练室','乘气流登上环台，守住连廊，留意下方的突袭。','风口']
];
const rules=[
 ['hero','终极变异','躲过感染，坚持到最后 45 秒。英雄与进化母体将迎来决战。'],
 ['evolution','变异进化','人类受击会失去生命值。保存实力，迎接最后 45 秒的决战。'],
 ['classic','经典感染','人类要坚持到倒计时结束，变异体要感染所有幸存者。'],
 ['roam','单人跑图','没有敌人和时限。进入准备室选择起点，练习跳跃和转点。']
];
const q=selector=>document.querySelector(selector),all=s=>Array.from(document.querySelectorAll(s));
const arena=q('#arena'),guide=q('#guide'),wait=q('#wait'),stage=q('#stage');
const role=q('#role'),strain=q('#strain'),side=q('#side');
const key='duskrain.siege.solo.1',art=id=>'./assets/siege-'+id+'.webp';
let pref={};
try{pref=JSON.parse(localStorage.getItem(key))||{};}catch{}
let map=fields.find(r=>r[0]===pref.sector)||fields[4],rule=rules.find(r=>r[0]===pref.rule)||rules[0];
for(const select of [role,strain,side]){
  if(Array.from(select.options).some(o=>o.value===pref[select.id]))select.value=pref[select.id];
  select.addEventListener('change',refresh);
}
let frame,stopwatch,toastTimer,opener,requested=false,entered=false;
const buttons=(rows,parent,choose)=>{
  for(const r of rows){
    const [id,name,,trait]=r;
    const b=document.createElement('button');
    b.dataset.id=id;b.setAttribute('aria-label',name+(trait?' · '+trait:''));
    if(rows===fields){
      const im=new Image();im.src=art(id);im.alt='';im.draggable=false;b.append(im);
      if(trait){const extra=document.createElement('small');extra.textContent=trait;b.append(extra);}
    }
    const title=document.createElement('span');title.textContent=name;b.append(title);
    b.addEventListener('click',()=>{choose(r);refresh();});
    q(parent).append(b);
  }
};
function refresh(){
  const [id,name,note]=map,[type,label,brief]=rule,roam=type==='roam';
  role.options[0].textContent=roam?'默认':'随机';
  q('#theatre').style.backgroundImage='url("'+art(id)+'")';
  q('#title').textContent=q('#location').textContent=name;
  q('#intel').textContent=note;q('#brief').textContent=brief;q('#mode').textContent=label;
  q('#people').textContent=roam?'自由探索':'1 名玩家 + 11 名人机';
  for(const b of all('[data-id]'))b.setAttribute('aria-pressed',String([id,type].includes(b.dataset.id)));
  try{localStorage.setItem(key,JSON.stringify({sector:id,rule:type,role:role.value,strain:strain.value,side:side.value}));}catch{}
}
buttons(fields,'.grid',r=>map=r);buttons(rules,'.rules',r=>rule=r);
q('#shuffle').onclick=()=>{
  map=fields[(fields.indexOf(map)+1+Math.floor(Math.random()*(fields.length-1)))%fields.length];
  refresh();
  const selected=q('.grid [aria-pressed=true]');
  selected.scrollIntoView({block:'nearest',inline:'nearest'});
};
function toast(msg){
  const tip=q('#toast');tip.textContent=msg;tip.hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{tip.hidden=true;},2800);
}
const fullscreen=q('#fullscreen');
// The platform SDK belongs in the outer Toy document. Playing is independent
// of sign-in. Text imports from the nested settings page require a positive check.
let binding;
const here=new URL(location.href);
const platform=here.protocol==='https:'&&['www.bilibilitoy.com','www.bilibili.com'].includes(here.hostname);
if(platform&&here.searchParams.get('preview')==='1'){
  for(const dir of ['top','bottom','left','right']){
    const n=Number(here.searchParams.get('toy_preview_safe_'+dir));
    if(!Number.isFinite(n)||n<=0)continue;
    const root=document.documentElement;
    root.dataset.toyEdge='1';
    root.style.setProperty('--toy-'+dir,Math.min(136,n)+'px');
  }
}
function attach(){
  if(!binding&&window.toy?.getContainerState)binding=bindAppViewport(document,window.toy);
}
attach();
if(platform&&!window.toy){
  const sdk=document.createElement('script');
  sdk.src='https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js';
  sdk.async=true;sdk.referrerPolicy='no-referrer';
  sdk.addEventListener('load',attach,{once:true});
  sdk.addEventListener('error',()=>sdk.remove(),{once:true});
  document.head.append(sdk);
}
// Only accept explicit single-code submissions from the active same-origin
// game frame. Do not forward gestures, controls, keystrokes or other settings.
window.checkSiegeImport=async function(source,scene,text){
  if(!platform||!frame||source!==frame.contentWindow||
     !['crosshair_code','touch_layout_code'].includes(scene)||
     typeof text!=='string'||!text.trim()||new TextEncoder().encode(text).length>16384)
    return {status:'unavailable',passed:false};
  if(typeof window.toy?.checkInputSafety!=='function')return {status:'unavailable',passed:false};
  return await window.toy.checkInputSafety({text,scene});
};
window.addEventListener('load',attach);
window.addEventListener('pageshow',attach);
window.addEventListener('pagehide',()=>{binding?.release();binding=null;});
const isFull=()=>isGameFullscreen(document);
function labelFull(){
  fullscreen.title=isFull()?'退出全屏':'进入全屏';
  fullscreen.setAttribute('aria-label',fullscreen.title);
}
fullscreen.onclick=async()=>{
  attach();
  const result=await requestGameFullscreen({toggle:true});
  if(result.reason&&result.reason!=='busy')toast('当前窗口未开放全屏，可以使用播放器的全屏键。');
  labelFull();
};
for(const name of ['fullscreenchange','webkitfullscreenchange','toycontainerchange'])document.addEventListener(name,labelFull);
labelFull();
function explain(show){
  guide.hidden=!show;arena.inert=show;
  if(show)q('.sheet').scrollTop=0;
  q(show?'#close':'#about').focus({preventScroll:true});
}
q('#about').onclick=()=>explain(true);
q('#ack').onclick=q('#close').onclick=()=>explain(false);
guide.onclick=e=>{if(e.target===guide)explain(false);};
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!guide.hidden)explain(false);
  else if(e.key==='Escape'&&!wait.hidden)leave();
  else if(e.key==='Tab'&&!guide.hidden){
    e.preventDefault();q(document.activeElement===q('#close')?'#ack':'#close').focus();
  }else if(e.key==='Enter'&&!frame&&guide.hidden&&e.target===document.body)q('#play').click();
});
function release(){
  clearTimeout(stopwatch);
  if(frame){const old=frame;frame=null;old.remove();}
  entered=false;stage.classList.remove('visible');
}
function leave(){
  release();wait.hidden=true;arena.inert=false;arena.hidden=false;
  opener?.focus({preventScroll:true});
}
function fail(message){
  release();wait.hidden=false;wait.classList.add('failed');
  q('#progress').textContent=message||'无法打开战场。请检查图形加速设置后重试。';
  q('#retry').hidden=false;q('#retry').focus({preventScroll:true});
}
function renew(){
  clearTimeout(stopwatch);
  stopwatch=setTimeout(()=>fail('加载长时间没有进展。请重试或返回大厅。'),50000);
}
function launch(start){
  if(frame||!guide.hidden)return;
  attach();
  if(location.protocol==='file:'){toast('请从作品播放器或本地启动器进入。');return;}
  requested=start;opener=q(start?'#play':'#setup');
  const query=new URLSearchParams({engine:'1',textures:'compact',drill:'siege',sector:map[0],
    rule:rule[0],role:role.value,strain:strain.value,side:side.value,start:start?'1':'0'});
  arena.inert=true;wait.classList.remove('failed');wait.hidden=false;
  q('#retry').hidden=true;q('#wait h2').textContent=map[1];
  q('#progress').textContent='正在进入战场';
  q('#back').focus({preventScroll:true});
  frame=document.createElement('iframe');
  frame.title=map[1]+' · 变异模式';
  frame.allow='autoplay; fullscreen; gamepad';
  frame.src='./private.html?'+query;
  stage.append(frame);renew();
}
q('#play').onclick=()=>launch(true);
q('#setup').onclick=()=>launch(false);
q('#back').onclick=leave;q('#retry').onclick=()=>launch(requested);
window.addEventListener('message',e=>{
  const msg=e.data;
  if(!frame||e.origin!==location.origin||e.source!==frame.contentWindow||msg?.channel!=='duskrain.portal')return;
  if(msg.type==='return'){leave();return;}
  if(msg.type==='drill-options'){
    const picked=fields.find(r=>r[0]===msg.sector),type=rules.find(r=>r[0]===msg.rule);
    if(!picked||!type)return;
    rule=type;map=picked;
    if(rule[0]!=='roam'&&Array.from(role.options).some(o=>o.value===msg.role)){
      role.value=msg.role;
    }
    if(Array.from(strain.options).some(o=>o.value===msg.strain))strain.value=msg.strain;
    refresh();return;
  }
  if(msg.type==='failure'){fail(msg.message);return;}
  if(msg.type==='toy-transfer'&&!entered){q('#progress').textContent=msg.message;renew();return;}
  if(msg.type!=='shown')return;
  if(msg.sector){
    map=fields.find(r=>r[0]===msg.sector)||map;refresh();
  }
  if(entered)return;
  clearTimeout(stopwatch);
  wait.hidden=true;arena.hidden=true;stage.classList.add('visible');
  const f=frame;
  f.contentWindow.focus();
  // A recoverable load error also reveals the frame, with no sector.
  // Keep the initial start intent until a verified room is actually ready.
  if(!msg.sector)return;
  entered=true;
  if(requested)requestAnimationFrame(()=>{
    if(f===frame)f.contentWindow.postMessage({channel:'duskrain.portal',type:'start-drill'},location.origin);
  });
});
refresh();q('#boot').hidden=true;
window.dispatchEvent(new Event('toy-started'));
