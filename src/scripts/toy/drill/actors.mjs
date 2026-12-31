import * as T from 'three';
import {PlayerModel} from '../../../client/models.js';
import {gameGLTFLoader} from '../../../client/gltf-loader.js';
import {loadAgent,loadedPlayerAsset,loadPlayerAssets} from '../../../client/player-assets.js';
import {fetchAssetDownload} from '../assets.mjs';
import {factory} from '../reward-catalog.mjs';
import {DEFAULT_AGENT_IDS} from '../../../shared/agents.js';
import {loadedGlove} from '../../../client/glove-assets.js';
import {DEFAULT_GLOVE} from '../../../shared/gloves.js';
import {grenades} from './grenade-effects.mjs';
import {builder,texture} from './shapes.mjs';
import {powerEffects} from './power-effects.mjs';
import {maxBots} from './sim.mjs';
import {hiddenFrom} from './mutations.mjs';

export function preparePeople(outfit,signal){
  // Keep one base skeleton in memory. A custom agent may arrive after
  // spawn, so a missing optional download never hides a human.
  const team=outfit?.team||'CT';
  return loadPlayerAssets({async loadAsync(url){
    const response=await fetchAssetDownload(url);
    return gameGLTFLoader().parseAsync(await response.arrayBuffer(),'');
  }},[team]).then(()=>{
    if(outfit&&outfit.agentId!==DEFAULT_AGENT_IDS[team])
      void loadAgent(outfit.agentId,{signal}).catch(()=>{});
  });
}

const pos=new T.Vector3(),headPos=new T.Vector3();
const world=new T.Matrix4(),matrix=new T.Matrix4(),tint=new T.Color();
const axis=new T.Vector3(0,1,0),turn=new T.Quaternion(),size=new T.Vector3();

// One pose evaluates a single skeleton and a small number of meshes, even
// with twelve simultaneous targets. Three applies skinning in model space
// before the per-instance matrix. Share the source bind transforms too.
function characters(scene,style,team,agentId,weapon,skinId,gloveId){
  const mount=new T.Group();
  const rig=new PlayerModel(team,mount,agentId,{weaponId:weapon,skinId});
  const p={x:0,y:0,z:0,grounded:true,yaw:0,pitch:-.04,alive:true,team,agentId,
    weapon,skinId,gloveId,vx:style==='left'?-3:style==='right'?3:0,
    vz:style==='run'?-4:0,vy:0};
  if(!rig.nativeAgent)throw Error('缺少训练用人物模型');
  const head=rig.model.getObjectByName('head_0'),chest=rig.model.getObjectByName('spine_3');
  const chestPos=new T.Vector3();
  let elapsed=0,count=0;
  const parts=[],materials=new Map();
  function material(m){
    if(materials.has(m))return materials.get(m);
    const copy=m.clone();
    if(copy.color)copy.color.multiplyScalar(1.32);
    if(copy.emissive)copy.emissive.set(0x10141b);
    materials.set(m,copy);
    return copy;
  }
  function animate(dt){
    rig.update(p,dt,{exactPosition:true,animationRate:30});
    rig.ring.visible=false;
    rig.gun.visible=true;
    mount.updateMatrixWorld(true);
    if(head)head.getWorldPosition(headPos);else headPos.set(0,1.64,0);
  }
  let currentSkin,gloved;
  const rebuild=()=>{
    for(const {obj} of parts){scene.remove(obj);obj.dispose();}
    for(const item of materials.values())item.dispose();
    parts.length=0;materials.clear();
    currentSkin=rig.skinId;gloved=loadedGlove(gloveId);
    rig.group.traverseVisible(src=>{
      if(!src.isMesh)return;
      const materials=Array.isArray(src.material)?src.material.map(material):material(src.material);
      const obj=new T.InstancedMesh(src.geometry,materials,maxBots);
      if(src.isSkinnedMesh){
        obj.isSkinnedMesh=true;
        obj.skeleton=src.skeleton;obj.bindMatrix=src.bindMatrix;obj.bindMatrixInverse=src.bindMatrixInverse;
      }
      obj.count=0;obj.frustumCulled=false;obj.castShadow=true;obj.receiveShadow=true;
      obj.instanceMatrix.setUsage(T.DynamicDrawUsage);
      obj.setColorAt(0,new T.Color(0xffffff));
      scene.add(obj);parts.push({src,obj});
    });
    if(!parts.length)throw Error('训练人物装载失败');
  };
  animate(.016);rebuild();
  const anchor=headPos.clone();
  function begin(dt){
    count=0;elapsed+=dt;
    if(elapsed>1/30){
      animate(Math.min(.1,elapsed));anchor.copy(headPos);elapsed=0;
      if(rig.skinId!==currentSkin||loadedGlove(gloveId)!==gloved)rebuild();
    }
  }
  function add(a){
    const k=a.mother?1.115:1;
    const yaw=a.look??(a.yaw+Math.PI);
    pos.set(a.x,a.y||0,a.z);size.setScalar(k);turn.setFromAxisAngle(axis,yaw);
    world.compose(pos,turn,size);
    headPos.copy(anchor).applyMatrix4(world);
    a.head={x:headPos.x-a.x,y:headPos.y-(a.y||0)+.04,z:headPos.z-a.z};
    tint.set(a.flash>0?0xff8c54:a.hero?0x95e1ff:a.mother?0xffbc72:0xffffff);
    for(const {src,obj} of parts){
      obj.setMatrixAt(count,matrix.multiplyMatrices(world,src.matrixWorld));
      obj.setColorAt(count,tint);
    }
    count++;
  }
  function end(){
    for(const {obj} of parts){
      obj.count=count;obj.visible=count>0;
      if(count){obj.instanceMatrix.needsUpdate=true;obj.instanceColor.needsUpdate=true;}
    }
  }
  function dispose(){
    for(const {obj} of parts){scene.remove(obj);obj.dispose();}
    for(const item of materials.values())item.dispose();
    rig.dispose();
  }
  // Use the same world transform as the most recently submitted instance.
  function breast(){
    if(chest)chest.getWorldPosition(chestPos);
    else chestPos.set(0,1.34,0);
    return chestPos.applyMatrix4(world);
  }
  return {begin,add,breast,end,dispose,parts};
}
export function actors(scene,hive,outfit){
  const team=outfit?.team||'CT',gloveId=outfit?.gloveId||DEFAULT_GLOVE;
  let agentId,weapon,skinId;
  function refresh(d){
    const id=outfit&&loadedPlayerAsset(outfit.agentId)?outfit.agentId:DEFAULT_AGENT_IDS[team];
    const gun=outfit?d.bag.items.primary:'ak47';
    if(id===agentId&&gun===weapon)return;
    for(const p of poses.values())p.dispose();
    poses.clear();agentId=id;weapon=gun;skinId=outfit?.skins[gun]||factory[gun];
  }
  const mutants=new Map(),effects=hive?powerEffects(scene):null;
  const b=builder(scene,true),poses=new Map();
  const shade=texture(64,64,c=>{
    const g=c.createRadialGradient(32,32,0,32,32,31);
    g.addColorStop(0,'#030916c9');g.addColorStop(1,'#03132100');
    c.fillStyle=g;c.fillRect(0,0,64,64);
  });
  const feet=new T.InstancedMesh(new T.PlaneGeometry(1.3,.94).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}),maxBots);
  feet.frustumCulled=false;scene.add(feet);
  const pulse=new T.Mesh(new T.RingGeometry(.93,1,72),new T.MeshBasicMaterial({color:0xbfff83,transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide}));
  pulse.rotation.x=-Math.PI/2;pulse.visible=false;scene.add(pulse);
  const utilities=hive?grenades(scene,b):null;
  let burst=0,radius=7,standby,hero;
  function preview(){
    if(!standby){
      standby=hive.make(scene,'rush');
      if(hive.template?.classic)standby.update({x:0,y:0,z:0,grounded:true},0,0,true);
    }
    standby.mesh.visible=false;
    return standby.mesh;
  }
  function wave(p,range){radius=range;pulse.position.set(p.x,p.y+.027,p.z);burst=.44;}
  function draw(d,dt,external=false){
    let j=0;
    refresh(d);
    hero?.hide();
    for(const item of mutants.values())item.mesh.visible=false;
    for(const pose of poses.values())pose.begin(dt);
    const spectated=d.p.respawning===Infinity?d.bots.find(b=>b.infected&&b.hp>0):null;
    const cast=external?d.bio.players:d.bots;
    for(const a of cast){
      if(a===spectated)continue;
      if(a===d.p){
        a.look=a.yaw;a.speed=Math.hypot(a.vx,a.vz);a.lash=a.swing;
      }
      if(a.hp<=0||a.respawning){
        const fall=a.downedAt==null?Infinity:d.elapsed-a.downedAt;
        const actor=mutants.get(a.i);
        if(hive?.template&&actor&&a.infected&&fall>=0&&fall<1.36){
          actor.mesh.visible=true;actor.update(a,d.elapsed,dt,false,fall);
        }
        continue;
      }
      if(!a.infected&&hiddenFrom(a,spectated||d.p))continue;
      if(!a.veil)feet.setMatrixAt(j++,matrix.makeTranslation(a.x,(a.y||0)+.012,a.z));
      if(a.infected||a.hero&&hive?.template?.classic){
        const id=a.strain||'rush';
        if(a.hero)a.female=a===d.p?outfit?.female:!!(a.i%2);
        let actor=mutants.get(a.i);
        if(actor?.id!==id){
          actor?.dispose();
          if(standby?.id===id){actor=standby;standby=null;}
          else actor=hive.make(scene,id);
          mutants.set(a.i,actor);
        }
        actor.mesh.visible=true;actor.update(a,d.elapsed,dt);
        if(a.hero&&a.flashShot>0){
          b.at(a.x,a.y||0,a.z,a.look??a.yaw);b.glow(0xffd579,0,1.42,-.78,.12,.09,.26);
        }
        continue;
      }
      const style=d.siege?(a.speed>.24?'run':'idle'):
        Math.abs(a.speed)>.18?(a.speed<0?'left':'right'):'idle';
      const own=outfit&&a===d.p&&a.weapon!==weapon;
      const key=own?'own-'+style:style;
      if(own&&poses.get(key)?.held!==a.weapon){
        poses.get(key)?.dispose();poses.delete(key);
      }
      if(!poses.has(key)){
        const pose=characters(scene,style,team,agentId,own?a.weapon:weapon,own?a.skinId:skinId,gloveId);
        pose.held=own?a.weapon:weapon;poses.set(key,pose);
      }
      const pose=poses.get(key);
      pose.add(a);
      if(a.hero&&hive?.template?.park?.heroKit){
        hero??=hive.template.park.heroKit(scene);
        hero.show(a,pose.breast(),d.elapsed);
      }
      if(d.siege){
        b.at(a.x,a.y||0,a.z,a.look??a.yaw);
        const dot=Math.min(.165,.029*Math.hypot(d.p.x-a.x,d.p.z-a.z));
        if(!d.p.infected&&a!==d.p)b.glow(a.hero?0xffdb65:0x88dafa,0,2.04,0,dot,dot,.045,0,0,Math.PI/4);
        if(a.flashShot>0)b.glow(0xffd579,0,1.42,-.78,.12,.09,.26);
      }
    }
    for(const pose of poses.values())pose.end();
    effects?.draw(d);
    utilities?.(d);
    feet.count=j;feet.instanceMatrix.needsUpdate=true;
    for(const drop of d.drops){
      b.at(drop.x,drop.y||0,drop.z,d.elapsed*.88);
      b.box(0x264047,0,.34,0,.96,.65,.73);
      for(const u of [-1,1]){
        b.glow(0x91edcc,0,.38,u*.375,.49,.096,.023);
        b.glow(0x91edcc,0,.38,u*.375,.094,.48,.023);
      }
      b.glow(0x6effb5,0,.66,0,1,.04,.76);
      b.glow(0x82ffaf,0,1.19+Math.sin(d.elapsed*5)*.18,0,.32,.32,.32,0,0,Math.PI/4);
    }
    burst=Math.max(0,burst-dt);pulse.visible=!!burst;pulse.scale.setScalar(radius*(1-burst/.44));
    pulse.material.opacity=Math.min(1,burst*4);
    b.commit();
  }
  function stats(){
    const parts=[...poses.values()].flatMap(p=>p.parts);
    return {team,agentId,weapon,skinId,gloveId,cast:[...mutants.values()].filter(a=>a.mesh.visible).map(a=>a.mesh.name),mutants:[...mutants.values()].filter(item=>item.mesh.visible).length,forms:hive?.count||0,poses:poses.size,meshes:parts.length,bodyBuffers:new Set(parts.map(p=>p.obj.geometry)).size,
      skeletons:new Set(parts.map(p=>p.obj.skeleton).filter(Boolean)).size};
  }
  return {draw,wave,preview,stats,dispose(){
    standby?.dispose();hero?.dispose();
    for(const p of poses.values())p.dispose();
    for(const actor of mutants.values())actor.dispose();
    effects?.dispose();
  }};
}
