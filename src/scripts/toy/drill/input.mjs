import '../../../client/style.css';
import '../../../client/controls.css';
import '../../../client/interface.css';
import '../../../client/mobile-layout.css';
import '../../../client/portal-controls.css';
import {GameControls,formatBinding} from '../../../client/controls.js';
import {Crosshair} from '../../../client/crosshair.js';
import {TouchControls,mountTouchSettings} from '../../../client/touch-controls.js';
import {labelButton} from '../../../client/touch-deck.js';
import {mountSettings} from '../../../client/settings-ui.js';
import {preferences} from '../../../client/persistence.js';
import {matchMouseDelta,clampLookPitch,normalizeViewmodel,savedCrosshair} from '../../../shared/cs2-settings.js';
import {formOf} from './mutations.mjs';
import {cancelHeroInput,evolutionAction} from './ultimate.mjs';

const settingsKey='dust2.cs-settings.v1';
export function connectInput({app,ui,game:g,video,on,active,action,locked,freeAim=()=>false}){
  const {canvas}=ui;
  const saved=preferences.readJSON(settingsKey);
  const settings={sensitivity:1,zoomSensitivity:1,flatRenderScale:1,mobileClarity:'clear',quality:'low',
    resolution:'auto',aspect:'4:3',display:'stretch',brightness:100,...saved,...saved.privateVideo,
    viewmodel:normalizeViewmodel(saved.viewmodel),crosshair:savedCrosshair(saved.crosshair)};
  video.model.placement=settings.viewmodel;
  const fov=()=>g.weapon.zoomFovs[g.p.zoomLevel]||90;
  const choosing=()=>g.bio?.ultimate?.choosing;
  function turn({yaw,pitch}){
    if(!active()||g.p.respawning||choosing())return;
    g.p.yaw+=yaw;g.p.pitch=clampLookPitch(g.p.pitch+pitch);
  }
  const controls=new GameControls({target:window,storage:preferences,
    enabled:(name,event)=>active()&&(!choosing()||['primary','secondary','interact','menu'].includes(name))&&
      (!['mousedown','wheel'].includes(event.type)||locked()||event.target===canvas),
    onAction:(name,{pressed})=>{
      if(!pressed||!active())return;
      if(name==='altFire'){
        if(!g.p.fighter&&!g.p.infected&&g.weapon.slot<3)g.zoom();
      }else if(name==='inspect'){
        if(!g.p.fighter&&!g.p.infected&&!g.p.respawning&&!g.p.grenadeState)video.model.inspect();
      }else if(name==='drop')action(g.siege?'pulse':'reset');
      else if(name==='interact')action(g.siege?'returnSite':'feel');
      else if(name==='buy')action(g.siege?'bag':'arsenal');
      else if(name==='menu')action('pause');
      else if(!['jump','fire'].includes(name))action(name);
    }});
  function key(name){return formatBinding(controls.bindings[name]?.[0]);}
  const keys=()=>ui.keys(key);
  controls.subscribe(keys);keys();
  const cancel=()=>{controls.clear();g.ordnance?.cancel();cancelHeroInput(g.p);g.latched=false;g.press=0;};
  const touch=new TouchControls({controls,storage:preferences,getFov:fov,onLook:turn,onCancel:cancel,
    onMode:enabled=>{app.classList.toggle('touch',enabled);keys();},
    onRoom:()=>action('pause'),onFullscreen:()=>action('full'),
    onSelectUtility:id=>g.select('utility',id)});
  const crosshair=new Crosshair(ui.find('.cross'),{settings:settings.crosshair,aimSurface:canvas});
  let mounted=false;
  const modal=mountSettings({controls,crosshair,getSettings:()=>settings,
    getBuffer:()=>canvas,usesFlatMap:()=>true,
    onSettings:values=>{
      Object.assign(settings,values);
      if(values.viewmodel)video.model.placement=settings.viewmodel;
      if(mounted)preferences.setItem(settingsKey,JSON.stringify({...preferences.readJSON(settingsKey),...values}));
    }});
  mounted=true;
  mountTouchSettings(modal,touch);
  // Clicking empty space or dismissing a virtual keyboard can move focus to
  // the document. The settings sheet normally handles Escape on its own.
  on(window,'keydown',e=>{
    if(e.code!=='Escape'||e.defaultPrevented||e.repeat||modal.element.hidden||
       document.querySelector('#touch-layout-editor:not([hidden])'))return;
    e.preventDefault();modal.close();
  });
  const find=s=>modal.element.querySelector(s);
  // The levels use their own cameras. Keep the shared input, crosshair
  // and hand placement controls without offering unrelated map options.
  find('[data-tab=video]').hidden=true;
  find('[data-panel=mouse]').append(find('.viewmodel-fields'));
  const note=document.createElement('p');
  note.className='mode-keys';
  note.textContent=g.siege?'「拾取 / 使用」进化、注射血清或跑图复位。「丢弃当前装备」施放技能，「购买菜单」打开背包。变身时用主、副武器键选择近战或远程英雄，本回合锁定。副攻击可重击、突刺或蓄力。':'靶场使用「丢弃当前装备」重置训练，「拾取 / 使用」切换手感，「购买菜单」选枪。';
  find('[data-panel=keys]').prepend(note);
  const tips=find('[data-panel=touch] p:last-of-type');
  if(tips)tips.textContent='按钮位置和大小与普通对战共用。'+note.textContent;
  const get=name=>touch.element.querySelector('[data-action='+name+']');
  const drop=get('drop'),buy=get('buy');
  labelButton(buy,g.siege?'背包':'选枪');
  labelButton(drop,g.siege?'技能':'重置');
  touch.element.classList.add(g.siege?'for-siege':'for-range');
  let previous='';
  const timeLabel=value=>value>0?Math.ceil(value)+'s':'';
  function update(){
    if(choosing())return;
    const p=g.p,w=g.weapon,z=p.infected,alive=p.alive&&!p.respawning;
    crosshair.update({alive,scoped:!!p.zoomLevel});
    if(!touch.enabled)return;
    const f=p.fighter,blade=f?.mode==='blade',apex=!!(p.apex&&g.bio?.ultimate);
    const slot=f?blade?1:2:z?p.ranged?2:3:w.slot,use=evolutionAction(g.bio,p);
    const canInspect=!z&&!f&&!p.grenadeState&&video.model.canInspect();
    const cool=f?(blade?f.slashCD:f.cannonCD):p.rayCD;
    const stamp=[p.weapon,p.ammo,z,alive,!!g.bio?.prep,!!p.guard,!!p.castFx,canInspect,Math.ceil(p.skill),!!(z&&p.cool),!!p.heavyWind,!!p.charge,!!p.bind,
      use,slot,apex,f?.mode,f?.ammo,!!f?.reload,!!f?.charge,timeLabel(cool),!!p.ray,
      ...Object.values(g.bag?.stock||{})].join('/');
    if(stamp===previous)return;
    previous=stamp;
    touch.element.classList.toggle('infected-mode',!!z);
    touch.element.classList.toggle('hero-kit',!!f);
    touch.element.classList.toggle('hero-blade',!!blade);
    touch.element.classList.toggle('apex-kit',apex);
    touch.element.classList.toggle('can-evolve',!!use);
    touch.element.classList.toggle('free-roam',!!g.bio?.survey);
    touch.element.classList.toggle('evolvable',!!g.bio?.ultimate);
    touch.update({alive,spectator:false,slot,combat:alive,equipment:alive&&(!z||apex),moving:alive,
      zoomWeapon:!!f||!!z||w.zoomFovs.length>1,slots:f?[]:apex?[2,3]:g.bag?.slots||[1,2],utilityCounts:f||z?{}:g.bag?.stock,utilityId:p.weapon,
      canInspect,doorAction:!g.siege?'手感':g.bio.survey?'复位':use||null});
    if(g.siege)touch.use.disabled=!alive||!(g.bio.survey||use);
    labelButton(get('primary'),'主武器');
    labelButton(get('secondary'),apex?'射线':'副武器');
    const skill=z?formOf(p).skill:'震荡';
    drop.disabled=!alive||!!p.curing||!!p.ray||(g.siege&&(g.bio.prep>0||(p.skill>0&&(!p.guard||p.castFx>0))));
    labelButton(drop,p.guard?'收盾':g.siege?timeLabel(p.skill)||skill:'重置');
    drop.querySelector('path')?.setAttribute('d',g.siege?'M14 2L4 14H11L10 22L20 10H13Z':'M4 10a8 8 0 1 1 2 7M4 4v6h6');
    if(f){
      labelButton(touch.fire,blade?'挥砍':'发射',blade?'heavy':'fire');
      labelButton(touch.alt,timeLabel(cool)||(blade?'英雄斩':p.bind?'受缚':f.charge?'松开发射':'蓄力炮'),blade?'heavy':'altFire');
      touch.alt.disabled=!alive||!!cool||(!blade&&!!(f.reload||p.bind));
      get('reload').disabled=!alive||blade||!!f.reload||!!f.charge;
    }else if(z){
      if(apex)labelButton(get('knife'),'利爪');
      labelButton(touch.fire,p.ranged?timeLabel(p.rayCD)||'射线':'轻击');
      labelButton(touch.alt,p.heavyWind?'挥击中':'重击','heavy');
      touch.alt.disabled=!alive||!!p.curing||!!p.ray||!!p.charge||!!p.guard||p.cool>0;
    }else if(slot===3)labelButton(touch.fire,'轻刀');
  }
  function open(){
    touch.element.classList.toggle('free-roam',ui.fields.rule?.value==='roam');
    touch.element.classList.toggle('evolvable',!!g.zone?.createHud&&['hero','evolution'].includes(ui.fields.rule?.value));
    // Keep stable layout labels when opened mid-recovery.
    labelButton(drop,g.siege?'技能':'重置');
    labelButton(touch.fire,'开火');labelButton(touch.alt,'副攻击');
    labelButton(touch.use,g.siege?g.bio.survey?'复位':'拾取':'手感');
    find('#cs-sensitivity').value=settings.sensitivity;
    modal.open();
    find(touch.enabled?'[data-tab=touch]':'[data-tab=keys]').click();
  }
  function setSensitivity(value){
    if(!Number.isFinite(value)||value<.05||value>20)return;
    settings.sensitivity=value;
    preferences.setItem(settingsKey,JSON.stringify({...preferences.readJSON(settingsKey),sensitivity:value}));
  }
  function start(){
    cancel();previous='';touch.setActive(true);update();crosshair.refreshLayout();
  }
  function stop(){dragging=false;touch.setActive(false);cancel();}
  const held=name=>Number(controls.down(name));
  function sample(){
    return {forward:held('forward')-held('back')+touch.axes.forward,
      right:held('right')-held('left')+touch.axes.right,duck:controls.down('crouch'),walk:controls.down('walk'),
      jump:controls.consume('jump')||controls.down('jump'),tap:controls.consume('fire'),fire:controls.down('fire'),
      altTap:controls.consume('altFire'),alt:controls.down('altFire')};
  }
  let dragging=false;
  on(canvas,'mousedown',()=>{if(active())dragging=true;});
  on(window,'mouseup',e=>{if(!e.buttons)dragging=false;});
  on(canvas,'contextmenu',e=>e.preventDefault());
  on(document,'mousemove',e=>{
    if(active()&&!touch.enabled&&(locked()||(freeAim()?!e.altKey&&e.target===canvas:dragging&&e.buttons)))
      turn(matchMouseDelta(e.movementX,e.movementY,settings.sensitivity,fov(),settings.zoomSensitivity));
  });
  function destroy(){stop();controls.destroy();crosshair.dispose();}
  return {start,stop,open,update,sample,destroy,setSensitivity,get sensitivity(){return Number(settings.sensitivity)||1;},
    get mobile(){return touch.enabled;},
    get configuring(){return !modal.element.hidden||!!document.querySelector('#touch-layout-editor:not([hidden])');}};
}
