import * as T from 'three';
import {cs2FovToVertical} from '../../../shared/cs2-settings.js';
import {DEFAULT_GLOVE} from '../../../shared/gloves.js';
import {loadGlove} from '../../../client/glove-assets.js';
import {loadSkin} from '../../../client/skin-assets.js';
import {preferences} from '../../../client/persistence.js';
import {sceneResolution,savedResolution,recommendedQuality} from '../../../shared/render-quality.js';
import {wardrobe} from '../arena-state.mjs';
import {ViewWeapon,loadViewModels} from '../../../client/viewmodel.js';
import {factory} from '../reward-catalog.mjs';
import {configureMatchAssets,prepareGloves} from '../match-assets.mjs';
import {preparePaint} from '../finish-runtime.mjs';
import {prepareWeapons,prepareLoadout} from '../weapon-runtime.mjs';
import {makeYard} from './yard.mjs';
import {makePort} from './port.mjs';
import {nursery} from './creatures.mjs';
import {cabinet} from './cabinet.mjs';
import {classicHands} from './classic-hands.mjs';
import {heroArms} from './hero-arms.mjs';
import {heroEffects} from './hero-effects.mjs';
import {claws} from './claws.mjs';
import {actors,preparePeople} from './actors.mjs';
import {releaseScene} from './shapes.mjs';

export async function display(canvas,game){
  const query=new URL(location.href).searchParams;
  const side=query.get('side')==='CT'?'CT':'T';
  const offline=location.hostname==='127.0.0.1'||location.hostname==='localhost';
  const textureMode=query.get('textures')||'auto';
  configureMatchAssets(offline&&textureMode==='auto'?'compact':textureMode,false,true);
  const small=matchMedia('(pointer:coarse)').matches||innerWidth<800;
  const settings=preferences.readJSON('dust2.cs-settings.v1');
  const pref=preferences.getItem('dust2.quality.v2');
  let quality=['high','low'].includes(pref)?pref:recommendedQuality({mobile:small,cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory});
  const renderer=new T.WebGLRenderer({canvas,antialias:!small&&quality==='high',powerPreference:'high-performance'});
  renderer.autoClear=false;
  renderer.shadowMap.enabled=quality==='high';
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(),arms=new T.Scene();
  const camera=new T.PerspectiveCamera(cs2FovToVertical(90),1,.045,190);
  const hand=new T.PerspectiveCamera(58,1,.025,10);
  arms.add(hand);
  const key=new T.DirectionalLight(0xfff6ed,2.15);
  key.position.set(-2,6,2);
  arms.add(key,new T.HemisphereLight(0xf9fdff,0xc9d4df,1.73));
  // Only the map, its lights and impact pool are replaced when changing
  // sectors. The browser context, view models, actors and input stay live.
  let stage=game.zone?.createHud?new T.Group():scene;
  if(stage!==scene)scene.add(stage);
  let station=game.zone?.mount?.(stage,small);
  const classic=typeof __TOY_MAP34__!=='undefined'&&__TOY_MAP34__;
  if(!classic&&game.siege&&!station)makePort(scene,small);
  const board=game.siege?null:makeYard(scene,false,small);
  const gear=wardrobe();
  const outfit=game.siege?{team:side,agentId:gear.agents[side],skins:gear.skins,
    female:/^(ct-ava|ct-farlow(-tree)?|t-sally|ct-jamison|ct-aspirant)$/.test(gear.agents[side]),
    gloveId:gear.gloves[side]||DEFAULT_GLOVE}:null;
  if(outfit){
    game.setUniform(outfit);
    game.equippedBlade=gear.skins.knife!==factory.knife?gear.skins.knife:null;
  }
  const hive=game.siege?(classic?game.zone.hive:nursery(game.zone?.template)):null;
  const talons=hive?(classic?classicHands(hand,hive):claws(hand,hive.tile,hive.template)):null;
  const heroic=classic&&hive?.library?heroArms(hand,hive,outfit.female):null;
  const fx=heroic?heroEffects(game,scene,camera,hand,heroic):null;
  const people=actors(scene,hive,outfit);
  const inspect=hive?cabinet(renderer,hive):null;
  const paints=new AbortController();
  let model;
  function warm(){
    const active=game.siege?[...game.bag.guns,'knife']:[game.p.weapon,'knife'];
    prepareLoadout(gear.skins,gear.loadout,[side],active,paints.signal,loadSkin);
    prepareGloves(gear,[side],paints.signal,loadGlove);
    const id=gear.gloves[side];
    if(id&&id!==DEFAULT_GLOVE)void loadGlove(id,{signal:paints.signal}).catch(()=>{});
  }
  try{
    await Promise.all([station?.setQuality?.(quality),prepareWeapons(),loadViewModels({}),preparePeople(outfit,paints.signal)]);
    model=new ViewWeapon(hand);
    // Never wait for optional cosmetics before entering an offline arena.
    warm();
  }catch(e){
    inspect?.dispose();people.dispose();talons?.dispose();heroic?.dispose();fx?.dispose();hive?.dispose();station?.dispose();renderer.dispose();releaseScene(scene,arms);throw e;
  }
  function resize(){
    const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
    const target=sceneResolution({width,height},{dpr:devicePixelRatio||1,mobile:small,quality,flat:true,
      resolution:savedResolution(settings),scale:settings.flatRenderScale,clarity:settings.mobileClarity,
      maxDimension:renderer.capabilities.maxTextureSize});
    renderer.setSize(target.width,target.height,false);
    for(const c of [camera,hand]){c.aspect=width/height;c.updateProjectionMatrix();}
  }
  function event(type,data){
    fx?.event(type,data);
    if((type==='heroShot'||type==='heroBeam'||type==='deathRay')&&data.actor===game.p)station?.kick();
    if(type==='ultimate'&&heroic){
      heroic.prepare('blade');heroic.prepare('cannon');
    }
    if(type==='strikeSurface')station?.hit(data);
    if(type==='shot'){model.shoot();station?.kick();}
    if(type==='blade'||type==='toss')model.shoot(data);
    if(type==='pulse')people.wave(game.p,data);
    if(type==='reset'){
      station?.reset();
      if(game.siege){
        void preparePaint(game.bag.items.blade);
        prepareLoadout(gear.skins,gear.loadout,[side],[...game.bag.guns,'knife'],paints.signal,loadSkin);
      }
      board?.toggle(game.wall);talons?.prepare(game.options.strain);
    }
    if(type==='mark')board.mark(data);
  }
  function draw(dt,observer=null,previous=null,alpha=1){
    const p=game.p,w=game.weapon,v=observer||game.view(),scoped=!observer&&p.zoomLevel>0;
    const fov=cs2FovToVertical(w.zoomFovs[p.zoomLevel]||90);
    camera.position.set(v.x,v.y,v.z);
    if(!observer&&previous&&Math.hypot(v.x-previous.x,v.y-previous.y,v.z-previous.z)<.65)camera.position.lerp(previous,1-alpha);
    camera.rotation.set(v.pitch,v.yaw,0,'YXZ');
    if(camera.fov!==fov){
      camera.fov=Math.abs(fov-camera.fov)<.12?fov:T.MathUtils.lerp(camera.fov,fov,Math.min(1,dt*20));
      camera.updateProjectionMatrix();
    }
    if(!outfit)p.gloveId=gear.gloves[side];
    // The infection class still controls its claws and damage. Equipping a
    // cosmetic changes only the visible item on the human rig.
    const chosen=gear.skins[p.weapon];
    p.skinId=p.weapon==='knife'&&game.bag?(game.equippedBlade||game.bag.items.blade):chosen||factory[p.weapon];
    station?.draw(p,dt);people.draw(game,dt,!!observer);
    if(!p.infected&&!p.fighter)model.update(dt,p,scoped);else model.group.visible=false;
    talons?.render(p,game.elapsed,game.bio?.strikes||0);
    heroic?.render(p,game.elapsed);fx?.draw(!!observer);
    renderer.clear();
    renderer.render(scene,camera);
    if(!observer&&!scoped&&p.alive){
      renderer.clearDepth();renderer.render(arms,hand);
    }
  }
  const dispose=()=>{
    paints.abort();
    people.dispose();model.dispose();talons?.dispose();heroic?.dispose();fx?.dispose();inspect?.dispose();hive?.dispose();station?.dispose();
    releaseScene(scene,arms);renderer.dispose();
  };
  async function changeSector(zone,signal){
    if(stage===scene||!zone?.mount||zone.hive!==hive)throw Error('地图不兼容');
    const next=new T.Group();
    let level;
    try{
      level=zone.mount(next,small);
      signal.throwIfAborted();
      await level.setQuality?.(quality);
      signal.throwIfAborted();
      if(paints.signal.aborted)throw Error('场景已关闭');
    }catch(err){
      level?.dispose();releaseScene(next);throw err;
    }
    scene.remove(stage);station.dispose();releaseScene(stage);
    stage=next;station=level;
    scene.add(stage);
    game.zone=zone;
    // Drop the reference to the old sector, including its navigation graph.
    renderer.renderLists.dispose();
  }
  resize();board?.toggle(game.wall);talons?.prepare(game.options.strain);
  // Menus have a shadow-casting key, while the world and the first-person
  // arms use different light sets. Compile both gameplay programs with
  // their real target scenes before the first infection, even when the
  // selected strain changes during the eight-second countdown.
  if(hive?.template){
    const sample=people.preview();
    renderer.initTexture(hive.template.atlas);
    await Promise.all([renderer.compileAsync(sample,camera,scene),
      renderer.compileAsync(talons.sample(),hand,arms)]);
  }
  function memory(){
    return {...people.stats(),hands:heroic?.current()||talons?.current?.(),viewAgent:model.agentId,...renderer.info.memory,width:canvas.width,height:canvas.height,quality,redrawn:!!station?.redrawn};
  }
  function setQuality(value){
    quality=value==='high'?'high':'low';
    preferences.setItem('dust2.quality.v2',quality);
    renderer.shadowMap.enabled=quality==='high';
    resize();
    const loading=station?.setQuality?.(quality);
    if(loading)loading.then(()=>{if(!paints.signal.aborted)draw(0);});
    else draw(0);
  }
  return {event,draw,resize,dispose,camera,model,renderer,memory,inspect,setQuality,changeSector,female:!!outfit?.female,get quality(){return quality;}};
}
