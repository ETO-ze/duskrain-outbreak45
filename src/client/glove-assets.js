import {gloveDetail,originalGlove,gloveMaterial} from '../scripts/toy/match-assets.mjs';
import {matchModel} from '../scripts/toy/match-assets.mjs';
import {Skeleton,SkinnedMesh} from 'three';
import {getGlove,DEFAULT_GLOVE} from '../shared/gloves.js';
import {fetchCachedAsset} from './loading.js';
import {gameGLTFLoader} from './gltf-loader.js';
import {takePreloadedSkin} from './room-skin-preload.js';

import {gloveModels as models} from './rig-cache.js';
const pending=new Map(),retry=new Map();
export function loadedGlove(id){return models.get(id);}
const applied=new WeakMap();

// The asset contains two independent pairs of primitives sharing textures.
// Do not parent its rest skeleton into the actor or replace the agent's arms.
export function gloveMeshes(scene){
  const groups={};
  for(const mode of ['view','world']){
    const group=scene.getObjectByName('glove_'+mode);
    const hands=[];
    group?.traverse(o=>{if(o.isSkinnedMesh)hands.push(o);});
    if(hands.length!==2||hands.some(h=>!h.material.map||!h.material.normalMap||!h.material.roughnessMap))
      throw Error('手套模型或贴图不完整');
    groups[mode]=hands;
  }
  return groups;
}

export function registerDisplayGlove(id,model){if(!models.has(id))models.set(id,gloveMeshes(model.scene));return models.get(id);}
export async function loadGlove(id,{signal,onProgress,studio=false}={}){
  const item=getGlove(originalGlove(id));
  if(!item)throw Error('手套不在本机目录中');
  signal?.throwIfAborted();
  if(models.has(id))return models.get(id);
  if(pending.has(id))return pending.get(id);
  const task=(async()=>{
    const url=new URL(item.model,document.baseURI);
    const response=takePreloadedSkin(item)||(gloveMaterial(id)||originalGlove(id)===id&&await matchModel(item,signal))||await fetchCachedAsset(url.href,{signal,onProgress,bytes:item.bytes,sha256:item.sha256});
    if(!response.ok)throw Error('手套文件读取失败');
    const asset=await gameGLTFLoader(undefined,{signal:studio?undefined:signal}).parseAsync(await response.arrayBuffer(),new URL('.',url).href);
    const groups=gloveMeshes(asset.scene);
    models.set(id,groups);
    retry.delete(id);
    return groups;
  })();
  pending.set(id,task);
  try{return await task;}
  catch(error){if(!signal?.aborted)retry.set(id,performance.now()+30000);throw error;}
  finally{pending.delete(id);}
}

function request(id){
  if(!pending.has(id)&&performance.now()>=(retry.get(id)||0)&&typeof document!=='undefined')
    void loadGlove(id).catch(()=>{});
}

function targets(root,mode){
  const original=[];
  root.traverse(o=>{
    if(!o.isSkinnedMesh)return;
    const m=o.material;
    if(mode==='world'?m.name==='covered_fingertips'||/^glove_(fullfinger|hardknuckle|fingerless)/.test(m.name):m.userData?.paintkit===10038||/^Hedge Maze /.test(m.name))
      original.push(o);
  });
  return original;
}

// Combine by joint name, never by numeric index. A missing joint leaves both
// original gloves visible. The same new skeleton serves both sides of a pair.
// The lower atlas band contains the supplied fingertips. The agent's own
// uncovered-arm material shares those UVs. Reuse the actor's already loaded
// map and tint, keeping the cached glove material independent of the wearer.
function matchFingers(material,arm){
  if(!material.userData?.exposedTips||!arm?.map||!arm.color)return material;
  const copy=material.clone();
  copy.onBeforeCompile=shader=>{
    shader.uniforms.armSkin={value:arm.map};
    shader.uniforms.armTint={value:arm.color};
    shader.fragmentShader='uniform sampler2D armSkin; uniform vec3 armTint;\n'+
      shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        if(vMapUv.y<.18){
          vec3 skin=texture2D(armSkin,vec2(vMapUv.x,vMapUv.y*1.25)).rgb;
          diffuseColor.rgb=skin*armTint;
        }`);
  };
  copy.customProgramCacheKey=()=>'fingerless-arm-1';
  return copy;
}
export function bindGlovePair(original,hands,arm){
  const base=original[0];
  if(!base||!hands||hands.length!==2)return null;
  const native=base.skeleton;
  const index=new Map(native.bones.map((bone,i)=>[bone.name,i]));
  const order=hands[0].skeleton.bones.map(bone=>index.get(bone.name));
  if(!order.length||order.some(i=>i===undefined)||hands[1].skeleton.bones.length!==order.length||
    hands[1].skeleton.bones.some((b,i)=>b.name!==native.bones[order[i]].name))return null;
  const shared=order.length===native.bones.length&&order.every((v,i)=>i===v);
  const rig=shared?native:new Skeleton(order.map(i=>native.bones[i]),order.map(i=>native.boneInverses[i]));
  const meshes=hands.map(hand=>{
    const child=new SkinnedMesh(hand.geometry,matchFingers(hand.material,arm));
    child.name=hand.material.name;
    child.castShadow=base.castShadow;child.receiveShadow=base.receiveShadow;child.frustumCulled=false;
    child.position.copy(base.position);child.quaternion.copy(base.quaternion);child.scale.copy(base.scale);
    child.bind(rig,base.bindMatrix);
    base.parent.add(child);
    return child;
  });
  const visibility=original.map(o=>o.visible);
  for(const mesh of original)mesh.visible=false;
  return ()=>{
    for(const [i,mesh] of meshes.entries()){
      mesh.removeFromParent();
      if(mesh.material!==hands[i].material)mesh.material.dispose();
    }
    if(!shared)rig.dispose();
    original.forEach((o,i)=>{o.visible=visibility[i];});
  };
}

export function detachGloves(root){
  const state=applied.get(root);
  if(!state)return;
  state.release?.();
  applied.delete(root);
}

export function displayedGlove(root){const state=applied.get(root);return state?.release||state?.active===DEFAULT_GLOVE?state.active:null;}
export function syncGloves(root,mode,selection,atRest=true){
  if(!root?.traverse)return;
  const selected=getGlove(selection)?.id||DEFAULT_GLOVE;
  let state=applied.get(root);
  if(!state){
    state={base:targets(root,mode),active:null,release:null,arm:null};
    root.traverse(o=>{
      if(o.isSkinnedMesh&&/^bare_arm_/.test(o.material?.name))state.arm=o.material;
    });
    applied.set(root,state);
  }
  if(!state.base.length)return;
  const hd=gloveDetail(selected);if(hd&&!models.has(hd))request(hd);
  const id=hd&&models.has(hd)&&(atRest||state.active!==selected)?hd:selected;
  if(state.active===id)return;
  state.release?.();state.release=null;state.active=null;
  // Every local first-person arm rig already includes the default finish.
  if(mode==='view'&&id===DEFAULT_GLOVE){state.active=id;return;}
  const pair=models.get(id);
  if(!pair){request(id);return;}
  const remove=bindGlovePair(state.base,pair[mode],state.arm);
  if(remove){
    models.retain(id);
    state.release=()=>{remove();models.release(id);};
  }
  state.active=id;
}
