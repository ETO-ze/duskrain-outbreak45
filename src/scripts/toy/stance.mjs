// History lives on the movement state. An acknowledgement and a replay of
// unacknowledged commands must produce exactly the same eye as the local room.
export const STAND=1.62, DUCK=.95;
export function eyeLevel(p){
  return Number.isFinite(p?.eyeLevel)?p.eyeLevel:p?.crouch?DUCK:STAND;
}
export function posture(p){
  return Math.max(0,Math.min(1,(STAND-eyeLevel(p))/(STAND-DUCK)));
}
export function blendEyes(before,current,alpha){
  const a=eyeLevel(before);
  return a+(eyeLevel(current)-a)*Math.min(1,Math.max(0,alpha));
}
export function advanceEyes(p,dt,clearance){
  const goal=p.crouch?DUCK:STAND,level=eyeLevel(p),speed=p.eyeVelocity||0;
  const delta=level-goal;
  if(delta===0&&!speed){p.eyeLevel=goal;p.eyeVelocity=0;return goal;}
  // Closed-form critically damped motion. Reversing while half way uses
  // the current velocity. This also works with a short mobile tap.
  // At w*t = 6.64 the eye has covered 99% of its travel. The reference
  // is the median complete grounded pose transition in the local demos.
  const w=6.64/(p.crouch ? .2188 : .1875),elapsed=Math.max(0,dt),e=Math.exp(-w*elapsed);
  const j=speed+w*delta;
  let next=goal+(delta+j*elapsed)*e,v=(speed-w*j*elapsed)*e;
  if(next<=DUCK||next>=STAND||Math.abs(next-goal)<.0007&&Math.abs(v)<.025){
    next=Math.abs(next-goal)<.0007?goal:Math.max(DUCK,Math.min(STAND,next));v=0;
  }
  // Collision remains authoritative. Never look/shoot through a low lintel
  // after the smaller hull has already walked under it.
  if(p.crouch&&clearance&&next>1.025&&!clearance(p,next+.075)){
    // Use the room left under the obstacle rather than snapping straight
    // to the lowest eye height when crossing a sloped lintel.
    let low=DUCK,high=next;
    for(let i=0;i<5;i++){
      const h=(low+high)/2;
      if(clearance(p,h+.075))low=h;else high=h;
    }
    next=low;v=Math.min(0,v);
  }
  p.eyeLevel=next;p.eyeVelocity=v;
  return next;
}
