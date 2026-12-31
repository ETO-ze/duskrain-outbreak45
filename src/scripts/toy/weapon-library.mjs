// A resident source is deliberately *not* a wardrobe item. It never gets
// the selected skin's SHA-256, an inventory entry or an installation flag.
import {transformIndices} from './mesh-indices.mjs';
import {weaponClips} from './weapon-motion.mjs';
import {finishKey} from './finish-library.mjs';

export const stockKey=id=>'toy-stock/'+id;
export function displayedSkin(weapon,selected,factory,loaded,stock){
  if(loaded(selected))return selected;
  const quick='toy-coat/'+selected;
  if(loaded(quick))return quick;
  const painted=finishKey(selected);
  if(loaded(painted))return painted;
  const base=factory[weapon];
  if(base&&base!==selected&&loaded(base))return base;
  const fallback=stockKey(weapon);
  return stock.has(fallback)?fallback:selected;
}
export function canReplaceWeapon(view){
  return !view.reloadActive&&!view.planting&&!view.utilityPrimed&&!view.utilityReleased&&
    !(view.flashTime>0)&&['idle','aimIdle'].includes(view.active?.actionName);
}

export async function decodeWeaponLibrary(bytes,parse,concurrency=2){
  let offset=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0,true);
  const directory=JSON.parse(new TextDecoder().decode(bytes.subarray(4,offset)));
  const keys=new Set(),queue=[];
  for(const [id,size,ranges,clipBytes] of directory){
    if(!/^[a-z0-9_]+$/.test(id)||keys.has(id)||!Number.isSafeInteger(size)||size<28||
       !Number.isSafeInteger(clipBytes)||clipBytes<0||offset+size+clipBytes>bytes.length)
      throw Error('内置武器索引错误');
    keys.add(id);
    queue.push({key:stockKey(id),offset,size,ranges,clipBytes});
    offset+=size+clipBytes;
  }
  if(offset!==bytes.length||!keys.size)throw Error('内置武器数据不完整');
  const sources=new Map();
  async function worker(){
    while(queue.length){
      const {key,offset,size,ranges,clipBytes}=queue.shift();
      const glb=new Uint8Array(size);
      glb.set(bytes.subarray(offset,offset+size));
      transformIndices(glb,ranges);
      const {scene}=await parse(glb.buffer);
      if(!scene?.children.length)throw Error('内置武器模型为空');
      const model={scene,animations:[],resident:glb.buffer};
      if(clipBytes){
        // Decode extra actions on first use, never for distant world models.
        const data=bytes.slice(offset+size,offset+size+clipBytes);
        let clips;
        Object.defineProperty(model,'animations',{get:()=>clips??=weaponClips(data)});
      }
      sources.set(key,model);
    }
  }
  await Promise.all(Array.from({length:concurrency},worker));
  return sources;
}
