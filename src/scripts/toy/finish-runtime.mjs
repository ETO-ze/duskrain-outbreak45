// Match-only lighter GLBs. They have separate keys and a small, reference
// counted lifetime. None of them can satisfy the original's cache checks.
import pack from 'virtual:toy-pack';
import {getSkin} from '../../shared/skins.js';
import {teamWeaponLoadout} from '../../shared/weapon-loadout.js';
import {RigCache,disposeRig} from '../../client/rig-cache.js';
import {gameGLTFLoader} from '../../client/gltf-loader.js';
import {boundedRead} from '../../client/io-timeout.js';
import {tuneFinish} from '../../client/finish-materials.js';
import {factory} from './reward-catalog.mjs';
import {devicePolicy} from './device-policy.mjs';
import {finishGLB,finishFamily,finishKey,readFinishes} from './finish-library.mjs';
import {weaponClips} from './weapon-motion.mjs';
import {packagePart} from './packed-data.mjs';
import {displayModel} from './packed-client.mjs';
import {hasPackedModel} from './match-assets.mjs';

const policy=devicePolicy();
export const painted=new RigCache([],policy.lean?5:10);
const pending=new Map(),retry=new Map(),families=new Map();
let activeRoom;
export const isPainted=id=>typeof id==='string'&&(id.startsWith('toy-finish/')||id.startsWith('toy-coat/'));
export const actualSkin=id=>isPainted(id)?id.slice(id.indexOf('/')+1):id;

function partFor(skin){
  if(!skin||factory[skin.weapon]===skin.id)return null;
  // Full mode must keep the selected starter finish visible while its
  // original is downloading. Reuse the studio copy under the display key.
  if(Object.hasOwn(pack.matchModels,skin.sha256))return hasPackedModel(skin)?null:pack.matchModels[skin.sha256];
  return pack.finishes.parts[finishFamily(skin)];
}
function familyPart(part,signal){
  const hash=part[0];
  let task=families.get(hash);
  if(task)families.delete(hash);
  else task=boundedRead(signal,15000,s=>packagePart(part,s)).then(readFinishes).catch(e=>{
    if(families.get(hash)===task)families.delete(hash);
    throw e;
  });
  families.set(hash,task);
  if(families.size>6)families.delete(families.keys().next().value);
  return task;
}

export async function materialSource(skin,stock,signal){
  const studio=pack.matchModels[skin.sha256];
  if(studio)return {bytes:await displayModel(studio,signal)};
  if(factory[skin.weapon]===skin.id)return {bytes:stock?.resident};
  const entry=(await familyPart(partFor(skin),signal)).get(skin.id);
  signal.throwIfAborted();
  return {bytes:finishGLB(entry,skin),entry};
}
export async function intermediatePaint(skin,entry,pictures,signal){
  const key='toy-coat/'+skin.id;
  if(!entry||!pictures||pictures.length!==entry.pictures.length||painted.has(key)||signal.aborted)return;
  const buffer=finishGLB({...entry,pictures},skin);
  const model=await gameGLTFLoader(undefined,{signal}).parseAsync(buffer,'');
  if(signal.aborted||signal!==activeRoom){disposeRig(model);return;}
  if(entry.motion)model.animations=weaponClips(entry.motion);
  painted.set(key,model);
}

export function preparePaint(id){
  const key=finishKey(id);
  if(painted.has(key))return painted.get(key);
  if(pending.has(key))return pending.get(key);
  const signal=activeRoom;
  if(!signal||signal.aborted||(retry.get(key)||0)>performance.now())return null;
  const skin=getSkin(id),part=partFor(skin);
  if(!part)return null;
  const task=(async()=>{
    const studio=typeof part==='string';
    const entry=studio?null:(await familyPart(part,signal)).get(id);
    signal.throwIfAborted();
    const bytes=studio?await boundedRead(signal,15000,s=>displayModel(part,s)):entry&&finishGLB(entry,skin);
    if(!bytes)throw Error('内置外观与武器不匹配');
    const model=await gameGLTFLoader(undefined,{signal}).parseAsync(bytes,'');
    if(signal.aborted||signal!==activeRoom){disposeRig(model);return null;}
    if(entry?.motion)model.animations=weaponClips(entry.motion);
    if(studio)tuneFinish(model.scene,skin);
    retry.delete(key);
    return painted.set(key,model);
  })().catch(()=>{
    if(!signal.aborted)retry.set(key,performance.now()+3500);
    return null;
  }).finally(()=>{if(pending.get(key)===task)pending.delete(key);});
  pending.set(key,task);
  return task;
}

export function primePaints(skins,loadout,sides,opening,signal){
  activeRoom=signal;
  const slots=new Set(opening);
  for(const side of sides)for(const group of Object.values(teamWeaponLoadout(loadout,side)))
    for(const weapon of group)slots.add(weapon);
  const order=[...slots].filter(w=>{
    const part=partFor(getSkin(skins[w]));
    return part&&(typeof part!=='string'||opening.includes(w));
  }).map(w=>skins[w]);
  // Only prewarm this player's actual loadout. The current hand wins if
  // the local display cache is smaller than a fully customised inventory.
  const jobs=order.slice(0,painted.limit);
  async function worker(){
    while(jobs.length&&!signal.aborted)await preparePaint(jobs.shift());
  }
  for(let n=0;n<Math.min(2,policy.decoders);n++)void worker();
  signal.addEventListener('abort',()=>{
    if(activeRoom!==signal)return;
    activeRoom=null;pending.clear();retry.clear();families.clear();
  },{once:true});
}

// A delay serving the optional Toy part must not delay the player. Keep
// the read alive for this match so the right finish can appear later.
export async function startingPaint(id,base,signal){
  const job=preparePaint(id);
  if(!job)return base;
  let timer;
  try{
    const result=await Promise.race([job,new Promise(resolve=>{timer=setTimeout(resolve,350);})]);
    signal.throwIfAborted();
    return result||base;
  }finally{clearTimeout(timer);}
}
