import {soloStore,watchSolo} from 'virtual:outbreak-storage';
import {notifyPortal} from '../../../client/portal-bridge.js';
import {readPractice} from '../practice-options.mjs';
import {requestGameFullscreen} from '../fullscreen.mjs';
import {stageLoad,loadSector,returnToLobby} from './stage-load.mjs';
import {sectorName,activeSector} from './sector-info.mjs';
import {roundBreak} from './rounds.mjs';
import {Drill,STEP,guns,metrics} from './sim.mjs';
import {inspection} from './selection.mjs';
import {createUI} from './ui.mjs';
import {display} from './display.mjs';
import {soundscape} from './audio.mjs';
import {GameAudio} from '../../../client/audio.js';
import {downloadAssets} from '../../../client/loading.js';
import {embeddedAudio} from '../audio-output.mjs';
import {connectInput} from './input.mjs';
import {drillPause} from './pause.mjs';
import {bagPanel} from './bag-panel.mjs';
import {profile,awardRound} from './bio-kit.mjs';
import {preferences} from '../../../client/persistence.js';
import {getWeapon} from '../../../shared/weapons.js';
import './drill.css';
import './bag.css';

const profileKey='duskrain.drill.bio.v1';
const prefsKey='duskrain.drill.options.v1';
function stored(key){
  try{return JSON.parse(soloStore.getItem(key))||{};}catch{return {};}
}
function save(key,value){
  try{soloStore.setItem(key,JSON.stringify(value));}catch{/* private WebView */}
}
function personalBest(g){
  if(!g.done||g.siege)return '';
  const o=g.options;
  const key='duskrain.drill.best.v1.'+[o.task,o.count,o.arc,+o.headOnly,+o.precise,+o.classic].join('.');
  const previous=stored(key);
  const value=g.options.task==='time'?g.stats.kills:g.elapsed;
  const better=!Number.isFinite(previous.best)||(o.task==='time'?value>previous.best:value<previous.best);
  if(better){save(key,{best:value});return '个人新纪录';}
  return '本机最佳 '+(o.task==='time'?previous.best+' 杀':previous.best.toFixed(1)+' 秒');
}
export async function startDrill(mode){
  const sheet=document.getElementById('pause-menu');
  const park=mode==='siege'&&typeof __TOY_MAP34__!=='undefined'&&__TOY_MAP34__;
  const sector=park?activeSector(new URL(location.href).searchParams.get('sector')):null;
  const loader=stageLoad(sector);
  document.body.replaceChildren(loader.screen);
  try{
    await loader.wait(mountDrill(mode,sheet,sector,loader));
    if(!loader.failed)loader.close();
  }catch(error){
    loader.fail(error);
  }
}
async function mountDrill(mode,sheet,sectorId,loader){
  const app=document.createElement('main');
  const params=new URL(location.href).searchParams;
  const prefs=stored(prefsKey);
  const saved=mode==='siege'?preferences.readJSON(profileKey):null;
  let record=profile(saved);
  if(mode==='siege'&&!saved?.pack&&!saved?.kits&&params.get('side')!=='CT')
    record.pack.blade='default-t-vanilla';
  let zone=sectorId?await loadSector(sectorId,loader):null;
  loader.signal.throwIfAborted();
  loader.tell('正在准备装备和画面');
  const game=new Drill(mode,{...(mode==='range'?readPractice(params):{}),classic:params.get('feel')==='1',strain:zone?.createHud&&params.get('strain')||prefs.strain,profile:record,zone,
    task:params.get('task'),site:params.get('site'),rule:params.get('rule'),role:params.get('role'),weapon:params.get('gun')});
  const ui=createUI(app,game),{canvas,fields,find}=ui;
  zone=null;
  document.body.prepend(app,sheet);
  app.inert=true;
  document.body.className='drill-host portal-match';
  document.title=(game.zone?.createHud?game.zone.name+' · 变异模式':game.siege?'生化围城':'折光靶场')+' · DUSKRAIN';
  const abort=new AbortController(),on=(el,event,fn,opts={})=>el.addEventListener(event,fn,{...opts,signal:abort.signal});
  const Mixer=embeddedAudio(GameAudio);
  const sound=soundscape(game,new Mixer(),downloadAssets,abort.signal,Number(preferences.getItem('dust2.volume')??.6));
  if(prefs.sound!==false)void sound.prime();
  const video=await display(canvas,game).catch(error=>{abort.abort();sound.close();throw error;});
  if(loader.signal.aborted){video.dispose();sound.close();abort.abort();return;}
  ui.choice?.prepare(video.female);
  const showcase=game.siege?inspection(app,ui,video.inspect,on):null;
  let intermission=0,previousView=null;
  let running=false,began=false,disposed=false,acc=0,last=0,raf=0,skipUnlock=false,volatile=false;
  let transfer=null;
  const locked=()=>document.pointerLockElement===canvas;
  fields.sound.checked=prefs.sound!==false;
  const bag=game.siege?bagPanel(app,on,{
    map:game.zone?.name,sector:game.zone?.createHud?()=>sectorName(find('[data-sector]').value):null,read:()=>record,restart:()=>began&&!game.done,
    save:(value,changed,restart)=>{
      if(changed){persist(value);sound.warmKit(record.pack);}
      ui.summary(record);ui.guide();
      if(restart&&began&&!game.done)go(true);
    }
  }):null;
  function persist(value){
    record=value;
    volatile=!preferences.setItem(profileKey,JSON.stringify(value));
    if(volatile)find('.kit-summary b').title='本机存储不可用，仅当前页面生效';
  }
  const sector=find('[data-sector]');
  const localPark=!!sector&&__TOY_SIEGE_LOCAL__&&['127.0.0.1','localhost'].includes(location.hostname);
  const local=localPark?(await Promise.all([import('./park-demo.mjs'),import('./park-demo.css')]))[0]:null;
  let rehearsing=false,demo=null;
  function address(view){
    if(!sector||window.parent!==window)return;
    const url=new URL(location.href),q=url.searchParams;
    for(const key of ['enter','watch','final','heroTrial','start'])q.delete(key);
    q.set('sector',game.zone.id);
    for(const k of ['rule','role','strain','site'])q.set(k,game.options[k]);
    q.set('feel',game.options.classic?'1':'0');
    if(view!=='setup')q.set('enter','1');
    if(view==='watch'||view==='final')q.set('watch','1');
    if(view==='final')q.set('final','1');
    if(view!=='watch')q.delete('posts');
    if(view==='trial')q.set('heroTrial','1');
    try{history.replaceState(history.state,'',url);}catch{/* A sandboxed player may not allow URL updates. */}
  }
  function leaveDemo(view='setup'){
    if(!demo)return;
    suspend();demo.dispose();demo=null;
    // Demo rounds and scores are isolated from the next interactive match.
    began=false;intermission=acc=0;previousView=null;
    if(view==='trial')fields.role.value='human';
    if(view!=='setup'){go(true,view);return;}
    game.configure({role:fields.role.value,rule:fields.rule.value,profile:record});
    panel();address(view);
  }
  if(local){
    const button=document.createElement('button');
    button.className='park-watch';button.type='button';button.textContent='观看演示';
    const practice=document.createElement('button');
    practice.type='button';practice.className='room-trial';practice.dataset.action='trial';practice.textContent='试英雄';
    find('.panel-nav').prepend(button,practice);
    on(button,'click',()=>go(true,'watch'));
  }
  let freeAim=false,lockWait=false,blocked=false;
  const input=connectInput({app,ui,game,video,on,active:()=>running&&!demo,action,locked,freeAim:()=>freeAim});
  const pause=drillPause(sheet,{game,input,video,sound,fields,on,action});
  function closeChoice(acquire=false){
    if(game.bio?.ultimate)game.bio.ultimate.choosing=false;
    if(!ui.choice?.visible)return;
    ui.choice.update(false);
    if(running&&!demo&&!game.done){
      input.start();canvas.focus({preventScroll:true});
      if(acquire)lock();
    }
  }
  function openChoice(){
    input.stop();
    if(locked()){skipUnlock=true;document.exitPointerLock?.();}
    ui.choice.update(true);
  }
  function suspend(){
    running=false;input.stop();sound.pause();
    closeChoice();
    if(locked()){skipUnlock=true;document.exitPointerLock?.();}
  }
  function pauseGame(){
    if(!running||disposed||demo)return;
    suspend();
    app.inert=true;
    pause.open();
  }
  function panel(){
    suspend();
    app.inert=false;
    pause.hide();
    ui.open(began,input.mobile,personalBest(game));
    ui.summary(record);
    if(volatile)find('.summary').textContent='本机存储不可用，当前变异进度仅在本页生效。';
    ui.update(input.mobile,false);
    if(showcase){showcase.size();showcase.draw(performance.now());}
    find('.start').focus({preventScroll:true});
  }
  // Embedded players can decline pointer lock. Keep ordinary mouse aiming
  // usable inside the canvas and let Alt reposition the cursor without fire.
  function localAim(error){
    lockWait=false;
    if(!sector||input.mobile||disposed||locked())return;
    if(error?.name==='SecurityError'||!canvas.requestPointerLock)blocked=true;
    if(!freeAim&&running&&!ui.choice?.visible)ui.toast('移动鼠标转向，按住 Alt 可将鼠标移回中央');
    freeAim=true;
  }
  function lock(){
    if(input.mobile||ui.choice?.visible||locked()||lockWait||blocked)return;
    if(!sector){try{canvas.requestPointerLock?.()?.catch(()=>{});}catch{}return;}
    if(!canvas.requestPointerLock){localAim();return;}
    if(navigator.userActivation?.isActive===false){localAim();return;}
    lockWait=true;
    try{canvas.requestPointerLock()?.catch(localAim);}catch(error){localAim(error);}
  }
  on(document,'pointerlockerror',()=>localAim());
  async function switchMap(id,reset,view){
    function restore(){
      if(transfer!==pending)return;
      transfer=null;app.inert=false;find('.start').focus({preventScroll:true});
    }
    const pending=stageLoad(id,restore);
    transfer=pending;app.inert=true;
    try{
      const scene=await pending.wait(loadSector(id,pending,game.zone.hive));
      pending.tell('正在准备场景和光照');
      await pending.wait(video.changeSector(scene,pending.signal));
    }catch(error){
      if(!pending.closed)pending.fail(error,()=>{restore();go(reset,view);});
      return;
    }
    if(disposed||pending.closed)return;
    pending.close();restore();
    began=false;rehearsing=false;
    notifyPortal('shown',{sector:game.zone.id});
    document.title=game.zone.name+' · 变异模式 · DUSKRAIN';
    go(true,view);
  }
  function go(reset,view='play'){
    if(running||disposed||transfer)return;
    if(!began&&input.mobile&&navigator.userActivation?.isActive&&
        preferences.readJSON('dust2.fullscreen.v1').automatic!==false)void requestGameFullscreen();
    if(sector&&sector.value!==game.zone.id){
      void switchMap(sector.value,reset,view);return;
    }
    const watch=local&&(view==='watch'||view==='final');
    const finale=watch&&view==='final';
    const next={};
    for(const [k,f] of Object.entries(fields)){
      if(k==='sound')continue;
      next[k]=f.type==='checkbox'?f.checked:['count','arc'].includes(k)?Number(f.value):f.value;
    }
    if(watch&&next.rule==='roam')next.rule='hero';
    if(finale||view==='trial'){
      if(next.rule!=='evolution')next.rule='hero';
      if(finale||next.role!=='mother')next.role='human';
    }
    const changed=Object.entries(next).some(([k,v])=>k!=='weapon'&&game.options[k]!==v);
    intermission=0;acc=0;previousView=null;
    if(watch||view==='trial')game.configure({...next,profile:record});
    else if(began&&game.done&&!reset&&!changed&&game.match&&!game.match.result&&!rehearsing)game.advance(record);
    else if(!began||game.done||reset||changed)game.configure({...next,profile:record},began&&!rehearsing);
    else if(!game.siege)game.switchGun(next.weapon);
    if(!game.siege)remember(next.weapon);
    if(watch)demo=local.exhibition(game,app,leaveDemo,finale,params.get('posts')==='1');
    if(!game.elapsed)rehearsing=!!game.bio?.trial||!!(view==='trial'&&local?.heroTrial(game));
    if(sector&&!watch&&!rehearsing){
      const {rule,role,strain}=game.options;
      notifyPortal('drill-options',{sector:game.zone.id,rule,role,strain});
    }
    address(rehearsing?'trial':view);play();
  }
  // Resuming a paused match must not re-read setup fields, change weapons,
  // reset the accumulator or advance a round during its result countdown.
  function play(){
    pause.hide();app.inert=false;
    if(!demo)save(prefsKey,{strain:game.options.strain,sound:fields.sound.checked});
    sound.on(fields.sound.checked);
    began=running=true;if(!demo)input.start();
    last=performance.now();
    ui.hide();canvas.focus();if(!demo)lock();
    if(game.siege&&game.elapsed<.02)ui.toast(rehearsing?'终局练习 · 不结算经验':
      game.bio.survey?game.bio.survey.title+' · 自由跑图':
      game.bio.evolution?'变异进化 · 血量归零才会感染':
      game.options.role==='mother'?'母体 · 变异后追击人类':
      game.options.rule==='hero'?(game.bio.ultimate?'终极变异 · 最后 45 秒可进化':'终极变异 · 最后一人变身英雄'):
      '经典感染 · 消灭所有感染者');
  }
  function release(){
    if(disposed)return;
    disposed=true;running=false;abort.abort();cancelAnimationFrame(raf);
    if(locked())document.exitPointerLock?.();
    demo?.dispose();transfer?.close();pause.dispose();input.destroy();sound.close();video.dispose();
  }
  function leave(){
    release();
    returnToLobby();
  }
  const range={1:'ak47',2:'usp',last:'usp'};
  function remember(id){
    if(!guns.includes(id))return;
    range[getWeapon(id).slot]=id;
  }
  function rangePick(name){
    const prev=game.p.weapon,i=guns.indexOf(prev);
    const id=name==='lastWeapon'?range.last:name==='primary'?range[1]:name==='secondary'?range[2]:
      ['previousWeapon','nextWeapon'].includes(name)?guns[(i+(name==='nextWeapon'?1:-1)+guns.length)%guns.length]:null;
    if(!id||id===prev)return;
    range.last=prev;remember(id);game.switchGun(id);
  }
  function changeFeel(){
    if(game.siege)return;
    if(game.timed&&game.started){ui.toast('挑战进行中 · 重置后可切换手感');return;}
    game.options.classic=!game.options.classic;
    game.chain=null;game.recoil=0;
    if(game.wall){game.series++;game.number=0;game.p.pitch=game.p.yaw=0;game.p.ammo=game.weapon.magazine;game.reloadEnd=game.p.reloadRemaining=0;}
    ui.toast(game.options.classic?'加强手感 · 橙色':'标准手感 · 蓝色');
  }
  function action(id){
    if(disposed||transfer)return;
    if(ui.choice?.visible){
      if(id==='pause'||id==='returnSite'||id==='cancelHero')closeChoice(true);
      else if((id==='primary'||id==='secondary')&&game.select(id))closeChoice(true);
      return;
    }
    if(id==='leave'){leave();return;}
    if(id==='full'){void requestGameFullscreen({toggle:true});return;}
    if(id==='resume'){if(pause.visible)play();return;}
    if(id==='start'||id==='restart'){
      go(id==='restart',rehearsing&&game.done&&['hero','evolution'].includes(fields.rule.value)?'trial':'play');
      return;
    }
    if(id==='trial'&&local){go(true,'trial');return;}
    if(id==='settings'){input.open();return;}
    if(id==='bag'&&bag){if(running)pauseGame();bag.open();return;}
    if(id==='configure'){panel();return;}
    if(id==='arsenal'){panel();fields.weapon?.focus();return;}
    if(!running)return;
    if(id==='pause'){if(demo)leaveDemo();else pauseGame();return;}
    if(id==='reload')game.reload();
    if(['primary','secondary','knife','utility','lastWeapon','previousWeapon','nextWeapon'].includes(id)){
      if(game.siege)game.select(id);else rangePick(id);
    }
    if(id==='returnSite'&&game.bio?.survey){
      game.reset();sound.on(fields.sound.checked);ui.toast('已回到 '+game.bio.survey.title);
    }else if(id==='returnSite'&&game.bio?.ultimate?.use()){
      if(game.bio.ultimate.choosing)openChoice();
      else if(!input.mobile)lock();
      sound.unlock();
    }
    if(id==='pulse')game.pulse();
    if(id==='reset'&&!game.siege){game.reset();sound.on(fields.sound.checked);ui.toast('训练已重置');}
    if(id==='feel')changeFeel();
  }
  game.emit=(type,data)=>{
    if(type==='reset'||type==='returned')previousView=null;
    if(!demo&&!rehearsing&&type==='done'&&game.siege&&!game.bio.survey){
      const reward=awardRound(record,game);
      if(reward){
        persist(reward.record);
        if(game.match)game.match.xp+=reward.earned;
      }
      if(game.match?.last&&!game.match.result)intermission=roundBreak;
    }
    ui.event(type,data);video.event(type,data);sound.event(type,data);
    if(!demo&&type==='done'&&!intermission)queueMicrotask(()=>{if(!disposed&&game.done)panel();});
  };
  on(window,'keydown',e=>{
    if(e.code==='Escape'&&transfer){e.preventDefault();transfer.screen.querySelector('.go-back').click();return;}
    if(demo&&e.code==='Escape'){leaveDemo();return;}
    if(e.defaultPrevented||e.repeat||running||input.configuring||bag?.visible)return;
    if(e.code==='Escape')e.preventDefault();
  });
  on(document,'pointerlockchange',()=>{
    lockWait=false;
    if(locked()){
      freeAim=false;
      if(ui.choice?.visible||!running){skipUnlock=true;document.exitPointerLock?.();}
      else skipUnlock=false;
      return;
    }
    if(skipUnlock){skipUnlock=false;return;}
    if(running&&!ui.choice?.visible)pauseGame();
  });
  // A direct local URL has no user activation. Acquire the mouse on the first real click.
  const directMap=game.zone?.id==='winter'||!!game.zone?.createHud;
  if(directMap)on(canvas,'pointerdown',e=>{
    if(!demo&&running&&!input.mobile&&!locked()&&e.pointerType==='mouse')lock();
  });
  on(app,'click',e=>{
    const actionName=e.target.closest('[data-action]')?.dataset.action;
    if(actionName)action(actionName);
  });
  on(ui.panel,'change',()=>{
    ui.guide();
    if(fields.sound.checked){void sound.prime();sound.warm(fields.weapon?.value);}
    const changed=sector&&game.zone.id!==sector.value||Object.entries(fields).some(([k,f])=>Object.hasOwn(game.options,k)&&k!=='weapon'&&
      String(game.options[k])!==String(f.type==='checkbox'?f.checked:f.value));
    if(sector&&(!began||game.zone.id!==sector.value)){find('.start span').textContent='进入'+sectorName(sector.value);return;}
    if(began)find('.start span').textContent=changed?
      (game.match&&fields.rule.value===game.options.rule&&!game.done?'应用并重开本局':'应用并重新开始'):ui.startLabel(true);
  });
  on(document,'visibilitychange',()=>{
    if(demo){last=performance.now();if(document.hidden)sound.pause();else sound.on(fields.sound.checked);}
    else if(document.hidden&&running)pauseGame();
  });
  on(window,'blur',pauseGame);
  on(window,'resize',()=>{
    video.resize();
    if(!running){
      if(pause.visible)video.draw(0,null,game.done?null:previousView,acc/STEP);
      else if(showcase)showcase.size();
      else video.draw(0);
    }
  });
  on(window,'pagehide',e=>{
    if(!e.persisted)release();
    else if(transfer)transfer.screen.querySelector('.go-back').click();
    else pauseGame();
  },{once:false});
  on(canvas,'webglcontextlost',e=>{
    e.preventDefault();release();app.inert=true;
    stageLoad(game.zone?.createHud?game.zone.id:null).fail(new Error('WebGL 图形上下文丢失'));
  });
  function loop(t){
    if(disposed)return;
    const dt=Math.min(.15,Math.max(0,(t-last)/1000));last=Math.max(last,t);
    if(running){
      if(intermission>0){
        intermission=Math.max(0,intermission-dt);
        if(!intermission&&game.advance(record)){
          acc=0;input.stop();input.start();ui.summary(record);
        }
      }
      demo?.update(dt);
      acc=game.done?0:acc+dt;
      while(acc>=STEP&&!game.done){
        previousView=game.siege&&!demo?game.view():null;
        game.tick(demo?demo.drive(STEP):input.sample());acc-=STEP;
      }
      const observer=demo?.camera();
      if(ui.choice?.visible){
        if(!game.bio.ultimate?.choosing||game.done)closeChoice();
        else ui.choice.update(true);
      }
      if(demo)app.classList.toggle('following',!!observer);
      sound.update(dt);video.draw(dt,observer,game.done?null:previousView,Math.min(1,acc/STEP));if(!demo)input.update();ui.update(input.mobile,locked(),intermission);
    }else if(showcase&&!pause.visible&&!document.hidden)showcase.draw(t);
    raf=requestAnimationFrame(loop);
  }
  // A read-only snapshot keeps local browser tests independent of bundler names.
  window.__duskDrill={status:()=>({running,mode,audio:sound.stats(),task:game.options.task,bio:game.bio&&{area:game.zone.label?.(game.p),zone:game.zone.id||'port',site:game.options.site,survey:game.bio.survey,phase:game.bio.phase,prep:game.bio.prep,clock:game.bio.clock,
      humans:game.bio.humans,infected:game.bio.infected,role:game.options.role,rule:game.options.rule,strain:game.options.strain,
      ultimate:!!game.bio.ultimate?.open,choosing:!!game.bio.ultimate?.choosing,trial:rehearsing,
      demo:!!demo,heroes:game.bots.filter(a=>a.fighter).length,
      shells:game.bio.ultimate?.shells.length||0,
      spores:game.bio.spores.length,forms:game.bots.filter(a=>a.infected&&a.hp>0).map(a=>a.strain),
      strikes:game.bio.strikes,mutations:game.bio.mutations,
      stats:game.bag.stats,pack:game.bag.items,stock:game.bag.stock,profile:record,bonus:game.bonus,slot:game.weapon.slot,
      missiles:game.ordnance.missiles.length,zones:game.ordnance.zones.map(z=>z.kind)},
    done:game.done,elapsed:game.elapsed,match:game.match&&{...game.match,intermission},
    ...game.stats,...metrics(game.stats),classic:game.options.classic,marks:game.marks.length,
    player:{...game.p},view:game.view(),model:video.model.id,finish:video.model.skinId,visible:!!video.model.group.visible,
    memory:video.memory(),targets:game.bots.filter(b=>b.hp>0).length})};
  if(loader.signal.aborted){release();return;}
  panel();
  if(params.get('start')==='1'){
    // The parent reveals and focuses the iframe after "shown". Starting
    // before that focus change causes an immediate pause on some browsers.
    on(window,'message',e=>{
      if(!began&&e.source===window.parent&&e.origin===location.origin&&
          e.data?.channel==='duskrain.portal'&&e.data.type==='start-drill')go(false);
    });
  }
  const entry=localPark&&params.get('watch')==='1'?(params.get('final')==='1'?'final':'watch'):
    localPark&&params.get('heroTrial')==='1'?'trial':'play';
  if(entry==='watch'||entry==='final'||(directMap&&window.parent===window&&params.get('enter')==='1'&&
     ['127.0.0.1','localhost'].includes(location.hostname)))go(false,entry);
  if(running||!showcase)video.draw(1/60);
  app.classList.remove('initializing');
  if(!running)find('.start').focus({preventScroll:true});
  notifyPortal('shown',game.siege?{sector:game.zone?.id}:{});raf=requestAnimationFrame(loop);
}
