// Distances are metres in the Toy runtime. See SSJJ-Source, KZ_MAP_SCALE_SPEC
// and SceneMapInfoData. Keep this profile out of the range and normal matches.
export const siegeMotion=Object.freeze({
  radius:.45,stand:1.70,duck:1.10,step:.4572,jump:8.32,gravity:20.32,
  run:6.60,walk:3.05,crawl:2.03,airAccel:10,airCap:4.8,airMax:8.25
});

// Stance is measured from the soles. On stairs the hull must snap to the
// solid tread, but the eye and every weapon origin should follow one path.
export const sightHeight=(p,fallback=1.48)=>(p.eyeLevel??fallback)+(p.stepOffset||0);

export function followGround(p,zone,wasGrounded,oldY,dt){
  const rise=p.y-oldY;
  if(p.respawning||wasGrounded&&p.grounded&&Math.abs(rise)>zone.motion.step+.002){
    p.stepOffset=p.stepVelocity=0;
    return;
  }
  // Subtract only support motion. A jump, vent, fall, leg tuck or crouch
  // keeps its own timing. An unfinished step settles even after takeoff.
  let d=p.stepOffset||0;
  if(wasGrounded&&p.grounded)d-=rise;
  if(!d&&!p.stepVelocity)return;
  // Exact critically damped decay per physics tick. Preserve velocity on a
  // staircase, but do not carry it through a reversal at the edge of a lip.
  const w=34,decay=Math.exp(-w*dt);
  const speed=d*p.stepVelocity<0?p.stepVelocity:0;
  const j=speed+w*d;
  let offset=(d+j*dt)*decay,v=(speed-j*w*dt)*decay;
  if(offset*d<=0||Math.abs(offset)<.0001){offset=v=0;}
  // Descending under a beam cannot leave the eye above the new ceiling.
  if(offset>0&&zone.surface){
    const span={};
    const space=zone.surface(p.x,p.z,zone.motion.radius,p.y+.002,span)?
      Math.max(0,span.ceiling-p.y-p.eyeLevel-.055):0;
    if(offset>space){offset=space;v=0;}
  }
  p.stepOffset=offset;p.stepVelocity=v;
}

// Keep the head in place when tucking legs in flight. On the ground the
// feet stay planted. Repeated input in flight cannot add height or energy.
export function tuck(p,wants,zone){
  const {stand,duck,radius}=zone.motion;
  const lift=stand-duck;
  if(p.grounded)p.tucked=false;
  if(wants===p.crouch)return;
  if(wants){
    if(!p.grounded&&!p.tucked){
      p.y+=lift;p.eyeLevel-=lift;p.tucked=true;
    }
    p.crouch=true;
  }else{
    const delta=p.tucked?lift:0;
    // Never extend through a platform. Reattempt automatically on landing.
    if(!zone.allows(p.x,p.z,p.y-delta,radius,stand,.001))return;
    p.y-=delta;p.eyeLevel+=delta;p.tucked=false;p.crouch=false;
  }
}

export function airControl(p,x,z,speed,dt,profile){
  const k=Math.hypot(x,z);
  if(!k)return;
  const projection=(p.vx*x+p.vz*z)/k;
  // A vent gives control over where the player lands, even when launched
  // straight up. Its horizontal acceleration ends with the flight.
  const target=p.jet?profile.run:Math.min(profile.airCap,speed*k);
  const step=Math.min(target-projection,(p.jet?2.4:profile.airAccel)*speed*k*dt);
  if(step>0){p.vx+=step*x/k;p.vz+=step*z/k;}
  const v=Math.hypot(p.vx,p.vz);
  if(v>profile.airMax){p.vx*=profile.airMax/v;p.vz*=profile.airMax/v;}
}
