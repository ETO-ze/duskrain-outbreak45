import {sites} from './sector-info.mjs';
import {map34Hull,position34} from './map34-brushes.mjs';
import {map34Graph} from './map34-routes.mjs';
import {mapRoutes} from './station-routes.mjs';

// Surface coordinates measured on the five supplied wind columns. Landings
// are approach targets, never teleports. Players retain their own steering.
const flights=[
  ['北侧一号风口',10,[[9,-39.3,17.81]]],
  ['北侧二号风口',9.4,[[16.8,-36.6,22.12]]],
  ['东侧风口',10.3,[[21.4,3.6,17.42]]],
  ['西侧风口',11.25,[[-13.4,6.6,25.73]]],
  ['中央大风洞',22.3,[[10.5,-13.75,26.16],[-.2,-23.75,27.13],[13.45,-13.8,23.7],[-.45,-2.15,23.7],[1.1,-25.25,23.62]]]
];
export function windTrainingZone(brushes,world){
  const zone=map34Hull(brushes,true),{radius,gravity}=zone.motion;
  if(world.spawns?.length!==20||world.supplies?.length!==10||world.pads?.length!==flights.length)
    throw Error('风洞训练室场景点不完整');
  function at(pos){
    const [x,z,h]=position34(pos),y=zone.ground(x,z,radius,h);
    if(y<8||!zone.allows(x,z,y))throw Error('风洞训练室落点有遮挡');
    return [x,z,y];
  }
  const all=world.spawns.map(s=>at(s.pos)),boxes=world.supplies.map(at);
  const vents=zone.vents=world.pads.map(({pos,scale},i)=>{
    const [x,z,y]=at(pos),[label,rise,targets]=flights[i];
    return {x,z,y,label,rise,targets,s:x<0?-1:1,r:scale===4?3.65:1.28,vy:Math.sqrt(2*gravity*rise)};
  });
  const starts=[13,15,17,19,8,7,1,2,4,0,5,10].map(i=>all[i]);
  const find=(components,x,z,y)=>{
    let best=4,node;
    for(const part of components)for(const a of part){
      const cost=(a.x-x)**2+(a.z-z)**2+10*(a.y-y)**2;
      if(cost<best){best=cost;node=a;}
    }
    if(!node)throw Error('缺少风洞落点 '+[x,z,y]);
    return node;
  };
  function links(parts){
    const active=new Set([parts[0]]);
    for(const vent of vents){
      const src=find(parts,vent.x,vent.z,vent.y);
      active.add(src.part);vent.source=src;
      vent.landings=vent.targets.map(v=>find(parts,...v));
      for(const dst of vent.landings){
        active.add(dst.part);src.links.push(dst);
      }
    }
    return [...active].flat();
  }
  const graph=map34Graph(zone,links);
  for(const v of vents){
    v.landings=v.landings.map(n=>({x:n.x,z:n.z,y:n.y,id:n.index}));
    delete v.source;
  }
  const elevated=vents.flatMap(v=>v.landings.map(n=>[n.x,n.z,n.y]));
  const holds=[all[6],all[9],all[11],all[18],all[4],all[0],all[10],elevated[0],elevated[1],elevated[2],elevated[3],elevated[4]];
  const target=vents[4];
  function pose(title,[x,z,y],pitch=0){
    return {title,x,y,z,yaw:Math.atan2(x-target.x,z-target.z),pitch};
  }
  zone.sites={
    plaza:pose(sites.wind.plaza,starts[0],.16),
    south:pose(sites.wind.south,all[8],.05),
    north:pose(sites.wind.north,all[1],.13),
    east:pose(sites.wind.east,boxes[2],-.12),
    bridge:pose(sites.wind.bridge,elevated[1],-.18),
    terrace:pose(sites.wind.terrace,elevated[5],-.4),
    gallery:pose(sites.wind.gallery,elevated[3],-.23)
  };
  zone.places=[...Object.values(zone.sites).map(({title:id,x,y,z})=>({id,x,y:y+1.5,z})),
    ...vents.map(({label:id,x,y,z})=>({id,x,y:y+1.5,z}))];
  mapRoutes(zone,graph,{base:9.1,yaw:zone.sites.plaza.yaw,pitch:.17,starts,holds,supplies:boxes});
  zone.starts=starts;zone.boxes=boxes;
  const walk=zone.walk;
  zone.walk=(a,x,z)=>{
    walk(a,x,z);
    if(!a.grounded)return;
    a.jet=a.landing=null;
    if(a.crouch)return;
    const v=vents.find(b=>Math.abs(b.y-a.y)<.42&&Math.hypot(b.x-a.x,b.z-a.z)<=b.r);
    if(!v)return;
    if(a.i){
      const dest=v.landings.find(t=>t.id===a.plan?.point?.id);
      if(!dest||Math.hypot(v.x-a.x,v.z-a.z)>.58)return;
      const time=(v.vy+Math.sqrt(Math.max(0,v.vy*v.vy-2*gravity*(dest.y-a.y))))/gravity;
      a.landing=dest;
      a.vx=(dest.x-a.x)/time;a.vz=(dest.z-a.z)/time;
    }else{
      // A standing player is lifted vertically. Preserve the approach angle
      // without flinging a runner into the side of the shaft on takeoff.
      a.vx*=.56;a.vz*=.56;
    }
    a.vy=v.vy;a.grounded=false;a.jet=v;a.plan=a.trail=null;
  };
  return zone;
}
