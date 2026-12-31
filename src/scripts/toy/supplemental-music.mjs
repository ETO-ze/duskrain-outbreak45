import {mediaPins} from './collection-index.mjs';
import {catalogRows} from './music-definitions.mjs';
import {completeKit} from './music-schema.mjs';

// Keep supplemental titles out of the networked client's allowed loadout IDs.
export const extraNames=Object.fromEntries(catalogRows.slice(24)
  .filter(([,id])=>completeKit(mediaPins.kits?.[id],mediaPins.music?.[id])).map(([,id,name])=>[id,name]));

export function extraKit(id,kits=mediaPins.kits){
  if(!Object.hasOwn(extraNames,id)||!kits||!Object.hasOwn(kits,id))return null;
  const [artist,name]=extraNames[id]?.split(' · ')||[];
  const cues={};
  for(const [key,[sha256,bytes]] of Object.entries(kits[id].cues)){
    cues[key]={sha256,bytes,file:id+'/'+key.toLowerCase()+'-'+sha256.slice(0,12)+'.mp3'};
  }
  return {id,name,artist,cues,downloadRequired:true};
}
