// Stored order is stable. Only the two legacy releases lacked a menu song.
export const cueKeys=['mvp','menu','roundStart','startAction','roundWon','roundLost',
  'matchEnd','bombPlanted','bombWarning','roundWarning','death'];
export const requiredCues=id=>id==='neckdeep_02'||id==='blitzkids_01'?cueKeys.filter(k=>k!=='menu'):cueKeys;
export const validMedia=pin=>Array.isArray(pin)&&pin.length===2&&typeof pin[0]==='string'&&
  /^[a-f0-9]{64}$/.test(pin[0])&&Number.isSafeInteger(pin[1])&&pin[1]>0&&pin[1]<=16*1024*1024;
export function completeKit(kit,cover){
  return validMedia(cover)&&cover[1]<=1048576&&!!kit?.cues&&Object.keys(kit.cues).length===cueKeys.length&&
    cueKeys.every(k=>validMedia(kit.cues[k]));
}
