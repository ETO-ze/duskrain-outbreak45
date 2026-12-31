import {sightHeight} from './siege-motion.mjs';
import {unmask} from './mutations.mjs';

// Seconds, metres, and multiplier against HP. A heavy strike commits to a
// bearing, not a victim. Dodging or moving behind cover during the tell works.
export const claw=Object.freeze({light:.49,wind:.275,botWind:.45,recover:.72,reach:2.52,multiplier:1.72,swing:.39});
export function clearStrike(a){
  a.heavyWind=a.heavySwing=a.heavyYaw=0;
}
export function startHeavy(bio,a,target){
  if(bio.prep||bio.g.done||!a.infected||a.hp<=0||a.respawning||a.cool>0||a.heavyWind||
     a.curing||a.ray||a.charge||a.guard||a.immune>.6||a.blind>0)return false;
  unmask(a);
  if(a.ranged){
    a.ranged=false;
    if(!a.i)bio.g.emit('apexSwitch',false);
  }
  a.heavyWind=target?claw.botWind:claw.wind;
  a.heavyYaw=target?Math.atan2(a.x-target.x,a.z-target.z):a.yaw;
  a.cool=a.heavyWind+claw.recover;
  if(!a.i)bio.g.emit('heavyWind');
  else if(target===bio.g.p)bio.g.emit('windup',a);
  return true;
}
export function strikeTarget(bio,a,heavy){
  const yaw=heavy?a.heavyYaw:a.yaw,zone=bio.zone;
  let candidate=null,near=heavy?claw.reach:2.12;
  for(const b of bio.players){
    if(b.infected||b.hp<=0||b.respawning||b.immune)continue;
    const x=b.x-a.x,z=b.z-a.z,d=Math.hypot(x,z);
    if(d>=near||Math.abs(b.y-a.y)>=1.68||-Math.sin(yaw)*x-Math.cos(yaw)*z<d*(heavy?.72:.43))continue;
    if(!zone.sight(a,b))continue;
    if(heavy){
      const y=a.y+sightHeight(a,1.28);
      const dy=b.y+sightHeight(b,1.12)-y;
      if(zone.barrier(a.x,y,a.z,x,dy,z,1)<.9999)continue;
    }
    candidate=b;near=d;
  }
  return candidate;
}
export function advanceHeavy(bio,a,dt){
  if(!a.heavyWind)return;
  if(a.curing||a.ray||a.stun||a.blind||a.guard){a.heavyWind=0;return;}
  a.heavyWind=a.heavyWind>dt+1e-7?a.heavyWind-dt:0;
  if(a.heavyWind)return;
  const victim=strikeTarget(bio,a,true);
  a.heavySwing=claw.swing;
  if(a.i)a.lash=.32;
  else{bio.strikes++;bio.g.emit('heavyStrike',!!victim);}
  if(victim)bio.attack(a,victim,claw.multiplier);
}
