const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>{const t=clamp(n);return t*t*(3-2*t);};

export function flashOpacity(exposure,remaining,duration){
  if(!(duration>0&&remaining>0))return 0;
  const peak=clamp(exposure/.56),strength=peak*peak*(3-2*peak);
  const decay=duration*(.88-.27*peak);
  return strength*ease(remaining/decay);
}
export function smokeRadius(maxRadius,age,remaining){
  return maxRadius*(.34+.66*ease(age/.85))*ease(remaining/1.45);
}
// Observed starts at 27/64 s, then pulses every 12–13 ticks. Damage is
// a property of the patch's age, including when somebody re-enters it.
export const FIRE_START_MS=1000*27/64,FIRE_PERIOD_MS=200;
const DAMAGE_RAMP=[1,2,3,4,4,5,6,7,8];
export function firePulse(ageMs,maximum=8){
  if(ageMs<FIRE_START_MS)return 0;
  const i=Math.round((ageMs-FIRE_START_MS)/FIRE_PERIOD_MS);
  return Math.min(maximum,DAMAGE_RAMP[Math.min(i,DAMAGE_RAMP.length-1)]);
}
export function blastDamage(weapon,config,distance){
  if(!(distance>=0&&distance<config.radius))return 0;
  // Fitted to centre-of-body range. Walls still veto the entire impact.
  return weapon==='hegrenade'?config.damage*Math.exp(-((distance/4.12)**2))
    :config.damage*(1-distance/config.radius);
}

// The rendering tiers share the footprint. At the end of a patch the
// vertical tongues recede, but the hot ground remains visible until expiry.
export const FIRE_CELL_RADIUS=.75;
export function fireCoverage(elapsed){
  return elapsed<0?0:clamp(.12+elapsed*5);
}
export function ignitionDelay(fire,cell){
  if(!Number.isFinite(fire.x)||!Number.isFinite(fire.z))return 0;
  return Math.max(0,(Math.hypot(cell.x-fire.x,cell.z-fire.z)-.65)*.24);
}
