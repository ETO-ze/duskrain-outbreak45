// Match-only state. The lobby preview and the offline installer always
// read real skin data and can never mistake these models for downloads.
import pack from 'virtual:toy-pack';
import {packagePart} from './packed-data.mjs';
import {decodeWeaponLibrary,displayedSkin,stockKey} from './weapon-library.mjs';
import {devicePolicy} from './device-policy.mjs';
import {factory} from './reward-catalog.mjs';
import {hasPackedModel,allowWeaponDownload,useMaterials,acceptsDetails} from './match-assets.mjs';
import {materialModel} from './detail-runtime.mjs';
import {disposeRig} from '../../client/rig-cache.js';
import {gameGLTFLoader} from '../../client/gltf-loader.js';
import {verifiedGearFile} from '../../client/loading.js';
import {getSkin} from '../../shared/skins.js';
import {UTILITY_ASSETS} from '../../shared/utility-assets.js';
import {UTILITY_IDS} from '../../shared/equipment.js';
import {sessionAssets} from './session-assets.mjs';
import {boundedRead} from '../../client/io-timeout.js';
import {viewClips,weaponClips} from './weapon-motion.mjs';
import {primePaints,startingPaint,materialSource,intermediatePaint} from './finish-runtime.mjs';

export async function viewMotion(){
  const read=()=>boundedRead(null,30000,signal=>packagePart(pack.viewMotion,signal));
  return viewClips(await read().catch(read));
}

export let stock=new Map();
let preparing;
export function prepareWeapons(){
  if(!preparing)preparing=(async()=>{
    const loader=gameGLTFLoader();
    const read=()=>boundedRead(null,30000,signal=>packagePart(pack.weapons,signal));
    const data=await read().catch(read);
    const sources=await decodeWeaponLibrary(data,buffer=>loader.parseAsync(buffer,''),devicePolicy().decoders);
    for(const id of [...Object.keys(factory),...UTILITY_IDS,'c4']){
      if(!sources.has(stockKey(id)))throw Error('缺少内置武器 '+id);
    }
    stock=sources;
    return sources;
  })().catch(error=>{preparing=null;throw error;});
  return preparing;
}
export const showWeapon=(weapon,skin,loaded)=>displayedSkin(weapon,skin,factory,loaded,stock);
const baseWeapon=id=>stockKey(getSkin(id)?.weapon||id);
const cached=(file,signal)=>sessionAssets.items.has(file.sha256)||verifiedGearFile(file.sha256,file.bytes,signal);
let roomSignal;
export function prepareLoadout(skins,loadout,sides,opening,signal,load){
  roomSignal=signal;
  primePaints(skins,loadout,sides,opening,signal);
  // Start the current weapon and knife early. Other slots get their
  // matching lightweight paint now, then the original only when held.
  for(const weapon of new Set(opening)){
    const id=skins[weapon],skin=getSkin(id);
    if(skin&&allowWeaponDownload(skin))requestWeapon(id,true,load);
  }
}
async function available(skin,signal){
  if(!hasPackedModel(skin)&&!await cached(skin,signal))return false;
  const clip=skin.animation;
  return !clip||!!pack.tiles?.bootstrap?.[clip.sha256]||await cached(clip,signal);
}

// Every appearance gets the exact same local rig and actions used at
// spawn. The network is responsible only for new material images.
export async function loadMaterialWeapon(skin,signal){
  if(!roomSignal||roomSignal.aborted||!useMaterials(skin)||await available(skin,signal))return null;
  signal=signal||roomSignal;
  const source=async()=>{
    const library=await prepareWeapons();
    signal.throwIfAborted();
    return materialSource(skin,library.get(baseWeapon(skin.id)),signal);
  };
  let task;
  const local=()=>task??=source();
  const bytes=await materialModel(skin,async()=>{
    const {bytes}=await local();
    if(!bytes)throw Error('内置外观缺少骨架');
    return bytes;
  },signal,acceptsDetails(),async pictures=>{
    const {entry}=await local();
    return intermediatePaint(skin,entry,pictures,signal);
  });
  const {entry}=await local();
  const clips=entry?.motion?weaponClips(entry.motion):
    skin.animation?stock.get(baseWeapon(skin.id))?.animations:null;
  signal.throwIfAborted();
  const model=await gameGLTFLoader(undefined,{signal}).parseAsync(bytes,'');
  if(signal.aborted){disposeRig(model);signal.throwIfAborted();}
  if(clips?.length)model.animations=clips;
  return model;
}

// No network wait on spawn. Only warm a skin when the complete bundle
// (including the independent first-person clip) is already here.
export async function warmWeapon(id,signal,load){
  const skin=getSkin(id)||UTILITY_ASSETS[id],base=stock.get(baseWeapon(id));
  if(!base)return load(id,{signal});
  const fallback=()=>startingPaint(id,base,signal);
  if(pending.has(id))return fallback();
  try{
    // Give the already-installed finish a short head start, never a
    // second network timeout. The original can still arrive during play.
    return await boundedRead(signal,1400,async attempt=>{
      if(!await available(skin,attempt))return fallback();
      return load(id,{signal:attempt});
    });
  }catch{signal.throwIfAborted();}
  return fallback();
}

const pending=new Set(),localPending=new Set(),retryAt=new Map(),absent=new Set();
export function requestWeapon(id,priority,load){
  const signal=roomSignal;
  if(!signal||signal.aborted)return;
  if(!priority&&absent.has(id)||pending.has(id)||localPending.has(id))return;
  if(retryAt.has(id)&&retryAt.get(id)>performance.now())return;
  const skin=getSkin(id)||UTILITY_ASSETS[id];
  if(!skin)return;
  // A stalled rifle and knife may occupy both download slots. A purchase
  // can still use its packaged skin or a verified local original immediately.
  // World models and shop hovers cannot start an optional download.
  const online=priority&&pending.size<2&&allowWeaponDownload(skin);
  if(!online&&absent.has(id))return;
  const jobs=online?pending:localPending;
  if(jobs.size>=(priority?2:1))return;
  jobs.add(id);
  // ToyMedia already watches idle time on the wire. A slow, progressing
  // response must not be discarded at 45 seconds or when the scene opens.
  (async()=>{
    if(!online&&!await available(skin,signal)){absent.add(id);return;}
    await load(id,{signal});
    retryAt.delete(id);absent.delete(id);
  })().catch(()=>{if(!signal.aborted)retryAt.set(id,performance.now()+10000);}).finally(()=>{
    jobs.delete(id);
  });
}
