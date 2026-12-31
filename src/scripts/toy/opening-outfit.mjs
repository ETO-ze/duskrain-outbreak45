import {getSkin} from '../../shared/skins.js';
import {DEFAULT_GLOVE,getGlove} from '../../shared/gloves.js';
import {DEFAULT_AGENT_IDS} from '../../shared/agents.js';
import {AGENT_ASSETS} from '../../shared/agent-assets.js';
import {AGENT_ARM_ASSETS} from '../../shared/agent-arm-assets.js';
import {factory} from './reward-catalog.mjs';

const model=id=>{
  const item=getSkin(id);
  return item?[item,...(item.animation?[item.animation]:[])]:[];
};
const body=id=>[AGENT_ASSETS[id],AGENT_ARM_ASSETS[id]];
// Only optional visual substitutions are eligible. A different weapon
// (e.g. a different CT starting pistol) must never be selected to save data.
export function outfitPlan({skins,agents,gloves},weapons,sides,included){
  const choices=[],files=new Map();
  function add(group,key,id,base,resources){
    if(!id||!base||id===base)return;
    const backup=resources(base);
    if(!backup.length||!backup.every(f=>f&&included(f)))return;
    const bundle=resources(id);
    if(!bundle.length||!bundle.every(Boolean))return;
    const missing=bundle.filter(f=>!included(f));
    if(!missing.length)return;
    choices.push({group,key,base,missing});
    for(const file of missing)files.set(file.sha256,file);
  }
  for(const weapon of new Set(weapons))add('skins',weapon,skins[weapon],factory[weapon],model);
  for(const side of sides){
    add('gloves',side,gloves[side],DEFAULT_GLOVE,id=>[getGlove(id)]);
    add('agents',side,agents[side],DEFAULT_AGENT_IDS[side],body);
  }
  return {files:[...files.values()],choices};
}

// Overlap cosmetic reads with scene construction. A single immutable
// decision covers the warm-up list, local join packet and player snapshot.
export async function selectOutfit(original,plan,{scene,signal,read}){
  const selection={skins:{...original.skins},agents:{...original.agents},gloves:{...original.gloves},deferred:0};
  if(!plan.files.length)return selection;
  const scope=new AbortController(),ready=new Set();
  const completed=item=>{if(!scope.signal.aborted)ready.add(item.sha256);};
  let cancel;
  const interrupted=new Promise(resolve=>{cancel=resolve;});
  signal.throwIfAborted();
  signal.addEventListener('abort',cancel,{once:true});
  try{
    // A slow/corrupt optional file cannot extend scene loading. Only a
    // complete verified bundle (including animations or arms) is eligible.
    const optional=Promise.resolve().then(()=>read(plan.files,scope.signal,completed)).catch(()=>{});
    await Promise.race([optional,scene,interrupted]);
    signal.throwIfAborted();
    for(const {group,key,base,missing} of plan.choices){
      if(missing.every(item=>ready.has(item.sha256)))continue;
      selection[group][key]=base;
      selection.deferred++;
    }
    return selection;
  }finally{
    signal.removeEventListener('abort',cancel);
    scope.abort();
  }
}
