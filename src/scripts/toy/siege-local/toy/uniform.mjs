// Keep CS inventories and downloads out of the standalone edition.
import {DEFAULT_AGENT_IDS} from '../../../../shared/agents.js';
import {DEFAULT_GLOVE} from '../../../../shared/gloves.js';
import {normalizeWeaponLoadout} from '../../../../shared/weapon-loadout.js';
import {factory} from '../../reward-catalog.mjs';
export function wardrobe(){
  return {agents:DEFAULT_AGENT_IDS,gloves:{CT:DEFAULT_GLOVE,T:DEFAULT_GLOVE},
    skins:{...factory},loadout:normalizeWeaponLoadout({}),music:'none'};
}
