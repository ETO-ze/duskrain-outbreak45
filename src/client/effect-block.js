import {effectIndex,packInfo} from '../shared/effect-pack.js';

export function describeEffectPack(manifest,meta){
 const info=packInfo(meta?.content);
 if(!info)return null;
 const plan=effectIndex(manifest.files);
 if(!plan)return null;
 return {...info,...plan,installed:meta.hasAttribute('data-installed')};
}

// Only called by the gameplay reader. The small file transport stays valid for
// old clients, standalone offline saves and hosts with different asset versions.
export {openToyBlock as openEffectBlock} from '../scripts/toy/packed-block.mjs';