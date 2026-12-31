import pack from 'virtual:toy-pack';
import {displayModel,includedMapFile} from './packed-client.mjs';
import {media} from './assets.mjs';
import {texturePolicy,devicePolicy,textureMode} from './device-policy.mjs';
import {verifiedGearFile} from '../../client/loading.js';
import {preloadRoomSkins} from '../../client/room-skin-preload.js';
import {boundedRead} from '../../client/io-timeout.js';
import {outfitPlan,selectOutfit} from './opening-outfit.mjs';
import {DEFAULT_GLOVE,getGlove} from '../../shared/gloves.js';
import {baseGloves} from './collection.mjs';
import {materialModel} from './detail-runtime.mjs';
import {factory} from './reward-catalog.mjs';
import {confirmedOutfit,onConfirmedOutfit,restoreDefaults} from './late-outfit.mjs';

// A choice is made once per private match frame, after the first
// navigation files. Changing networks never swaps a live actor's mesh.
let enabled=false,localOriginals=false,deferred=0,detailMode,practice=false;
const used=new Set(),missing=new Set(),mapMips=new Set();
export function configureMatchAssets(mode,slowHeaders,training=false){
  practice=training;
  detailMode=textureMode(mode);
  ({enabled,localOriginals}=texturePolicy(mode,slowHeaders,undefined,!!pack.tiles?.bootstrap));
}
export function matchAssetStats(){
  return {enabled,used:used.size,misses:missing.size,mapMips:mapMips.size,localOriginals,deferred};
}
export function useBundledAssets(){return enabled;}
// A long RTT is not a request to disable the equipped finish. Keep the
// explicit data-saver switch and offline setting separate from bandwidth.
export function acceptsDetails(){
  return detailMode&&detailMode!=='compact'&&globalThis.navigator?.onLine!==false&&!devicePolicy().saving;
}
// The compact, full and manual installation paths stay independent. Do
// not auto-fetch default starter guns already carried in the opening kit.
// Built-in drill weapons use the bundled stock meshes and finish library.
// Equipping a custom finish, or choosing full downloads, still opts into HD.
function localPracticeGun(file){
  return practice&&detailMode==='auto'&&file?.weapon&&file.id?.endsWith('-vanilla');
}
export function useMaterials(file){
  if(localPracticeGun(file))return false;
  return !!(pack.details&&detailMode==='auto'&&file?.id&&
    (file.weapon&&!(factory[file.weapon]===file.id&&pack.matchModels[file.sha256])||
     // The HD index predates the new collection. Its full hand models
     // use the collection store, not the old material-only index.
     file.id!==DEFAULT_GLOVE&&baseGloves.includes(file.id)&&getGlove(file.id)));
}
export function allowWeaponDownload(skin){
  if(localPracticeGun(skin))return false;
  return !!(skin.weapon&&!hasPackedModel(skin)&&(acceptsDetails()||useMaterials(skin)));
}
export async function matchTexture(file,signal){
  if(!enabled||!pack.tiles?.variants?.[file.sha256])return null;
  signal?.throwIfAborted();
  if(localOriginals){
    const saved=await media.getLocal(file.sha256,file.bytes)??await media.getPackedMap(file.sha256,file.bytes,signal);
    signal?.throwIfAborted();
    if(saved)return saved;
  }
  try{
    const bytes=await includedMapFile.variant(file,signal);
    if(bytes)mapMips.add(file.sha256);
    return bytes;
  }catch{
    signal?.throwIfAborted();
    return null; // The ordinary, hash-checked original can still be loaded.
  }
}
export function hasPackedModel(file){
  if(!file||!Object.hasOwn(pack.matchModels,file.sha256)||missing.has(file.sha256))return false;
  // Full mode keeps the original base kit. Only a custom pair has an
  // independent upgrade path and can be excluded from its blocking queue.
  if(file.weapon&&useMaterials(file))return false;
  return enabled||!!(detailMode==='full'&&file.id!==DEFAULT_GLOVE&&getGlove(file.id));
}

// Real glove files are optional even in full mode. Keep one job per
// chosen glove for the entire match, including the time after spawn.
const details=new Map();
export const originalGlove=id=>typeof id==='string'&&id.startsWith('toy-detail/')?id.slice(11):id;
function refineGlove(id,job){
  const file=getGlove(id);
  if(!file||job.running||job.done||job.signal.aborted||performance.now()<job.retry||
     !(acceptsDetails()||useMaterials(file)))return;
  job.running=true;
  const signal=job.signal;
  void (async()=>{
    if(useMaterials(file)&&!await verifiedGearFile(file.sha256,file.bytes,signal).catch(()=>false)){
      // The packaged pair keeps the original hands, joints and UVs. Its
      // detail key must never masquerade as the original wearable file.
      job.model=await materialModel(file,()=>displayModel(pack.matchModels[file.sha256],signal),
        signal,acceptsDetails());
      job.done=true;
      return;
    }
    await preloadRoomSkins([],{resources:[file],signal,concurrency:1,
      completed:()=>{job.done=true;}
    });
  })().catch(()=>{job.retry=performance.now()+10000;}).finally(()=>{job.running=false;});
}
export function gloveMaterial(id){
  const data=details.get(originalGlove(id))?.model;
  return data&&originalGlove(id)!==id?new Response(data):null;
}
export function gloveDetail(id){
  const job=details.get(id);
  if(!job||job.signal.aborted)return null;
  if(!job.done){refineGlove(id,job);return null;}
  return used.has(getGlove(id).sha256)?'toy-detail/'+id:null;
}
export function prepareGloves(gear,sides,signal,load){
  details.clear();
  for(const side of sides){
    const id=gear.gloves[side];
    if(!id||id===DEFAULT_GLOVE||details.has(id)||!hasPackedModel(getGlove(id)))continue;
    const job={signal,retry:0,done:false,running:false};
    details.set(id,job);refineGlove(id,job);
    // Start the packaged pair alongside the map. Keep a slow local read
    // alive past the warm-up budget, without delaying unrelated players.
    if(load){
      job.warm=load(id,{signal});
      job.warm.catch(()=>{});
    }
  }
}
export async function warmGlove(id,signal,load){
  const task=details.get(id)?.warm;
  if(!task)return load(id,{signal});
  let timer;
  try{
    await Promise.race([task,new Promise(resolve=>{timer=setTimeout(resolve,500);})]);
    signal.throwIfAborted();
  }finally{clearTimeout(timer);}
}
export function openingLook(menu){
  const look=confirmedOutfit(window);
  if(look){
    Object.assign(menu.loadout,look.skins);
    Object.assign(menu.gloves.loadout,look.gloves);
  }
  return look;
}
export function followOutfit(socket,menu,sides,signal){
  onConfirmedOutfit(window,signal,look=>{
    const player=socket?.room?.players.get(socket.playerId);
    if(!player||socket.readyState!==1||socket.room.match.status==='ended')return;
    restoreDefaults(player,look);
    Object.assign(menu.loadout,player.skins);
    Object.assign(menu.gloves.loadout,player.gloves);
    prepareGloves(player,sides,signal);
    // The regular held-weapon path will load this finish. Keep the current
    // shot, throw or reload running, and don't start unrelated downloads.
  });
}
export async function openingOutfit(gear,sides,scene,signal,loadGlove){
  prepareGloves(gear,sides,signal,loadGlove);
  // Weapons and gloves have independent resident copies. Only optional
  // agent sets still need an all-or-nothing choice before joining.
  const plan=enabled?outfitPlan(gear,[],sides,file=>hasPackedModel(file)||!!pack.tiles?.bootstrap?.[file.sha256]):
    {choices:[],files:[]};
  const policy=devicePolicy();
  const read=async(resources,signal,completed)=>{
    if(enabled&&!localOriginals||policy.slow||media.headers.slow){
      for(const {sha256,bytes} of resources){
        signal.throwIfAborted();
        if(await verifiedGearFile(sha256,bytes,signal))completed({sha256});
      }
    }else{
      await preloadRoomSkins([],{resources,signal,completed,concurrency:1,recover:()=>{}});
    }
  };
  const choice=await selectOutfit(gear,plan,{scene,signal,read});
  deferred=choice.deferred;
  return choice;
}
// Called at the GLTF parser boundary only. This response is never passed
// to the original file's hash checker, download cache, or export facility.
export async function matchModel(file,signal){
  if(!hasPackedModel(file))return null;
  const {sha256,bytes}=file;
  signal?.throwIfAborted();
  const saved=(localOriginals||detailMode==='full')&&await verifiedGearFile(sha256,bytes,signal).catch(()=>false);
  signal?.throwIfAborted();
  if(saved)return null;
  const pair=details.has(file.id);
  try{
    const read=s=>displayModel(pack.matchModels[sha256],s);
    const data=pair?await boundedRead(signal,15000,read).catch(()=>{
      signal?.throwIfAborted();
      return boundedRead(signal,15000,read);
    }):await read(signal);
    signal?.throwIfAborted();
    if(!data)throw Error('缺少内置模型');
    used.add(sha256);
    return new Response(data,{headers:{'Content-Type':'model/gltf-binary'}});
  }catch(error){
    signal?.throwIfAborted();
    if(pair&&!acceptsDetails())throw error;
    missing.add(sha256);
    // A missing optional gun part must not cause a remote request during
    // warm-up. The resident source is valid and the match can start.
    if(file.weapon)throw error;
    return null;
  }
}
