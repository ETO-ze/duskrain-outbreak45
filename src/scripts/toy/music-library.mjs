import {catalogRows} from './music-definitions.mjs';
import {MUSIC_KITS} from '../../shared/music-kits.js';
import {extraNames} from './supplemental-music.mjs';

// The first 24 entries are bundled through the original equipment manifest.
// All other IDs are reserved in the save even before the corresponding kit ships.
export const musicSlots=catalogRows.map(row=>row[1]);
export const originalKits=musicSlots.slice(0,24);
export const musicNames=Object.fromEntries(catalogRows.map(([,id,label])=>[id,label||MUSIC_KITS[id]]));
export const musicRefs=Object.fromEntries(catalogRows.map(([def,id,,en])=>[id,{def,en}]));
export const availableMusic=musicSlots.filter(id=>originalKits.includes(id)||Object.hasOwn(extraNames,id));
const ready=new Set(availableMusic);
export const isPlayable=id=>ready.has(id);
export function findMusic(query,owned=null,scope='catalog'){
  const q=query.toLowerCase().trim();
  const pool=scope==='ready'?availableMusic:musicSlots;
  return pool.filter(id=>{
    if(owned&&!owned.has(id))return false;
    const {def,en}=musicRefs[id];
    return !q||(q.startsWith('#')?String(def)===q.slice(1):
      (musicNames[id]+' '+en+' '+id).toLowerCase().includes(q));
  });
}
