// One short memory per round. Only actual hits and the squad's next
// footsteps contribute. No enemy coordinates, ray tests or global replans.
export function laneMemory(){
  const hits=[],steps=[];
  const nearby=(p,q)=>Math.abs(p.y-q.y)<1.5&&(p.x-q.x)**2+(p.z-q.z)**2<1.25;
  function hit(point,amount,now){
    let patch;
    for(const h of hits)if(h.until>now&&nearby(point,h)){patch=h;break;}
    if(!patch){
      if(hits.length<12)hits.push(patch={});
      else patch=hits.reduce((old,h)=>h.until<old.until?h:old);
      patch.x=point.x;patch.y=point.y;patch.z=point.z;patch.weight=0;
    }else patch.weight*=Math.max(0,(patch.until-now)/3.4);
    patch.weight=Math.min(2,patch.weight+.34+Math.min(1,amount/115));
    patch.until=now+3.4;
  }
  function claim(actor,p,now){
    if(!(actor.i>0&&actor.i<=16))return;
    const spot=steps[actor.i]??(steps[actor.i]={});
    spot.x=p.x;spot.y=p.y;spot.z=p.z;spot.until=now+.49;
    spot.infected=actor.infected;
  }
  function cost(actor,p,now){
    let danger=0,traffic=0;
    if(actor.infected&&!actor.guard&&!actor.veil){
      for(const h of hits){
        if(h.until<=now||Math.abs(h.y-p.y)>1.55)continue;
        const d2=(h.x-p.x)**2+(h.z-p.z)**2;
        if(d2<14)danger=Math.max(danger,h.weight*(h.until-now)*(1-d2/14));
      }
    }
    for(let i=1;i<steps.length;i++){
      const q=steps[i];
      if(!q||i===actor.i||q.until<=now||q.infected!==actor.infected||Math.abs(q.y-p.y)>1.45)continue;
      const d2=(q.x-p.x)**2+(q.z-p.z)**2;
      if(d2<1.8)traffic+=(1-d2/1.8)*.72;
    }
    return Math.min(1.6,traffic)+danger*(actor.strain==='guard'?.22:actor.strain==='mist'?.96:.72);
  }
  return {hit,claim,cost};
}
