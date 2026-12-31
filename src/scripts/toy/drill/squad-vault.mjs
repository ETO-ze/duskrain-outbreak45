// A player can stand on a crate, canopy or quarry ledge outside the walking
// graph. Only leave the graph if the same hull can make the trip unaided.
import {launch,jumpVelocity} from './defense.mjs';
import {tuck} from './siege-motion.mjs';

const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const step=1/120;
const lowGravity=[3.85,5.15,2.1,6,1.35],regular=[2.92,4.24,1.65,3.5,1.08];
const point=a=>({x:a.x,y:a.y,z:a.z});
const reachable=(z,a,p)=>Math.abs(a.y-p.y)<.5&&flat(a,p)<7.1&&z.straight(a,p);

function outside(z,t){
  const p=z.nearest(t);
  return Math.abs(t.y-p.y)>=.43||flat(t,p)>=.87;
}

export function crossDeck(z,b,now){
  const mark=b.bridge;
  if(!mark||mark.until<=now||mark.target!==b.aimAt||!b.grounded||
      Math.abs(b.y-mark.target.y)>.62)return;
  if(reachable(z,b,mark.target))return mark.target;
}

function start(a,z,p,fold){
  launch(a,z,p,true);
  if(fold&&!a.crouch){
    a.eyeLevel??=1.48;
    tuck(a,true,z);
  }
}

// Fixed-step lookahead. The shadow never enters the player list or modifies
// a real safe point. It uses the regular launch, air braking and BSP hull.
function arc(z,b,goal,target,fold){
  const a={...point(b),vx:b.vx,vz:b.vz,vy:0,apex:b.apex,haste:b.haste,crouch:b.crouch,tucked:b.tucked,
    grounded:true,eyeLevel:b.eyeLevel,safe:point(b)};
  const gravity=z.motion.gravity;
  let inRange=0;
  start(a,z,goal,fold);
  for(let i=0;i<245;i++){
    jumpVelocity(a,z,step);
    a.vy-=gravity*step;
    a.y+=(a.vy+gravity*step*.5)*step;
    z.walk(a,a.x+a.vx*step,a.z+a.vz*step);
    // A narrow rail may offer no landing for two bodies. Require a full
    // windup in clear reach before committing to an airborne attack.
    const dy=a.y-target.y;
    if(i*step>=(b.cool||0)&&Math.abs(dy)<1.63&&
      Math.hypot(a.x-target.x,a.z-target.z,dy*.79)<1.76&&z.sight(a,target)){
      if(++inRange>=49)return true;
    }else inRange=0;
    if(a.grounded)return (Math.abs(a.y-target.y)<.72&&flat(a,target)<1.25&&z.sight(a,target))||
      reachable(z,a,target);
  }
  return false;
}

// A ceiling can be the underside of the very platform we want to reach.
// A pursuer probes one takeoff per decision, staggered by its squad number.
export function approach(z,b,t,now){
  const run=b.runUp;
  if(!run){
    // Newly turned carriers cannot attack during the conversion animation.
    // Save the takeoff for when the claws can actually close on the ledge.
    if(b.infected&&b.grounded&&t?.grounded&&b.cool>.045&&!b.jumpWait&&t.y>b.y+.48&&
       flat(t,b)<4.95&&t.y-b.y<4.1&&outside(z,t)){
      b.vaultTarget=t;return b;
    }
    return;
  }
  if(!t||run.target!==t||flat(t,run.mark)>1.1||Math.abs(t.y-run.mark.y)>.36||
      !t.grounded||now>run.until||b.leap||b.jet||!b.infected||b.attack){
    b.runUp=null;return;
  }
  return run.point;
}

function takeoff(z,b,t,now,peak){
  if(b.runUp)return;
  // Spiral around the target in golden-angle increments. Sample the
  // floor below the target even when the pursuer is on another storey.
  const i=b.lookForEdge||0;
  const dir=i?i*2.399963+(.071*b.i):Math.atan2(b.z-t.z,b.x-t.x);
  const reach=(z.motion.gravity<16?lowGravity:regular)[i%5];
  b.lookForEdge=(i+1)%63;
  const p=z.nearest({x:t.x+reach*Math.cos(dir),z:t.z+reach*Math.sin(dir),y:t.y-(i%3===2?2.18:1.23)});
  const rise=t.y-p.y;
  if(rise<-.8||rise>peak+.595||flat(p,b)<.65||flat(p,t)<.31||
    !z.allows(p.x,p.z,p.y+.4,z.motion.radius,z.motion.stand,0))return;
  const source={x:p.x,y:p.y,z:p.z,vx:0,vz:0,apex:b.apex,haste:b.haste};
  if(!arc(z,source,t,t,false)&&!arc(z,source,t,t,true))return;
  const cost=z.travel(b,p,now);
  // Try short detours first. A switchback to another level can be much
  // longer on foot than the straight-line distance would suggest.
  if(cost<(i<4?20:91)){
    b.runUp={point:p,target:t,mark:point(t),until:now+1.7+cost/4};
    b.plan=b.order=b.exitDeck=b.probe=null;
    b.nextVault=now+.08;
  }
}

export function vault(z,b,dest,now){
  const t=b.aimAt;
  if(t!==b.vaultTarget||!t?.grounded||Math.abs(t.y-b.y)>4.9)b.vaultTarget=null;
  if(!b.infected||!t||!t.grounded||!b.grounded||b.jumpWait||b.jet||b.leap||b.attack||b.hunt||
     b.blind||b.bind||b.ray||b.heavyWind||b.nextVault>now||t.infected||!dest||
     !(dest===t||b.order?.enemy===t&&b.order.to===dest||b.runUp?.point===dest))return false;
  const dy=t.y-b.y,range=flat(t,b);
  if(range>(z.motion.gravity<16?9:6.6)||Math.abs(dy)>7||Math.abs(dy)<.46&&range<1.5)return false;
  b.nextVault=now+.19+.012*(b.i%5);
  if(!outside(z,t)){b.vaultTarget=null;return false;}
  b.vaultTarget=t;
  const remember=()=>{
    b.runUp=null;b.lookForEdge=0;
    b.bridge={target:t,until:now+3.6};
    b.plan=b.order=b.probe=b.exitDeck=null;
  };
  if(reachable(z,b,t)){remember();return true;}
  const up=(b.apex?10.36:9.2)*(b.haste||1),peak=up*up/(2*z.motion.gravity);
  if(dy>peak+z.motion.stand-z.motion.duck+.02||dy< -3.5){takeoff(z,b,t,now,peak);return false;}
  const goal=point(t);
  let fold=false;
  if(!arc(z,b,goal,t,false)){
    if(dy>peak-.12||!arc(z,b,goal,t,true)){
      takeoff(z,b,t,now,peak);
      return false;
    }
    fold=true;
  }
  remember();
  start(b,z,t,fold);
  return true;
}
