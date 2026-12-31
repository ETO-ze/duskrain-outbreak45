import {usePower,advancePower,tickSpores,resetEffects} from './mutations.mjs';

// One actor in an isolated space. The same cast, telegraph, projectile and
// concealment timers as combat run without touching a live round or save.
export function demonstration(){
  const actor={x:0,y:0,z:0,i:0,pitch:0,hp:1,infected:true,grounded:true};
  const space={inside:()=>true,barrier:(_x,_y,_z,_dx,_dy,_dz,limit)=>limit};
  const bio={g:{p:actor,emit(){}},players:[actor],spores:[],zone:space};
  let active='',start=0,last=0;
  return function sample(id,time,look,enabled){
    if(!enabled){
      active='';bio.spores.length=0;
      return null;
    }
    const length=id==='guard'?5.4:id==='mist'?5.1:id==='rush'?3.75:2.85;
    if(active!==id||time-start>length||time<last){
      active=id;last=start=time;
      resetEffects(actor);bio.spores.length=0;
      Object.assign(actor,{skill:0,strain:id,speed:0});
    }
    actor.look=look;
    // Rotate with the inspection turntable until the projectile detaches.
    actor.yaw=look;
    if(!actor.skill&&time-start>=.35)usePower(bio,actor);
    if(actor.chargeAim)Object.assign(actor.chargeAim,{x:-Math.sin(look),z:-Math.cos(look)});
    const elapsed=Math.min(.16,time-last);
    const steps=Math.max(1,Math.ceil(elapsed*120));
    for(let i=0;i<steps;i++){
      const dt=elapsed/steps;
      tickSpores(bio,dt);
      advancePower(bio,actor,dt);
    }
    actor.speed=actor.boost?6.1:actor.veil?3.4:0;
    last=time;
    return bio;
  };
}
