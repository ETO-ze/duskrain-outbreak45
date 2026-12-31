import {sites} from './sector-info.mjs';
import {map34Hull,position34} from './map34-brushes.mjs';
import {map34Graph} from './map34-routes.mjs';
import {mapRoutes} from './station-routes.mjs';
import {siegeMotion} from './siege-motion.mjs';

export function playgroundZone(brushes,world){
  if(world.spawns?.length!==69||world.supplies?.length!==10)throw Error('游乐场出生点或补给数据不完整');
  const zone=map34Hull(brushes);
  function at(pos){
    const [x,z,ref]=position34(pos),y=zone.ground(x,z,siegeMotion.radius,ref);
    if(y<0||!zone.allows(x,z,y))throw Error('游乐场落点有遮挡 '+pos.join(','));
    return [x,z,y];
  }
  const starts=world.spawns.map(s=>at(s.pos)),boxes=world.supplies.map(at);
  function pose(title,[x,z,y],yaw,pitch=0){return {title,x,y,z,yaw,pitch};}
  zone.sites={
    plaza:pose(sites.map34.plaza,starts[29],.63,.16),
    bridge:pose(sites.map34.bridge,at([5252,1178,690]),.018,-.21),
    station:pose(sites.map34.station,starts[14],.16,.13),
    parasols:pose(sites.map34.parasols,starts[31],.4,.1),
    gallery:pose(sites.map34.gallery,starts[54],-2.86,-.18),
    terrace:pose(sites.map34.terrace,starts[64],1.17,-.31),
    east:pose(sites.map34.east,starts[38],1.53,-.1)
  };
  zone.places=[
    ['圣诞广场',29],['树旁站台',17],['圣诞树',0],['西侧小径',5],['西北广场',11],
    ['南侧雪道',25],['东侧广场',22],['东侧高台',38],['北侧长廊',54],['北侧通道',51],
    ['主楼大厅',58],['主楼天台',64],['东北高台',46],['西南雪道',2],
    ['断桥南端',[2.52,29.22,6.833]],['断桥北端',boxes[5]],['双环伞',[-8.4,3.15,1.448]]
  ].map(([id,v])=>{
    const [x,z,h]=typeof v==='number'?starts[v]:v;
    return {id,x,z,y:h+1.5};
  });
  // Keep the original starts and give each flank overlapping lines of
  // fire. A pair guards the bridge, groups of three cover the terrace,
  // plaza and station, and a lookout can take the east ramp.
  const spawn=[29,13,14,17,16,28,31,24,27,59,15,25].map(i=>starts[i]);
  const layout={
    base:spawn[0][2],yaw:zone.sites.plaza.yaw,pitch:zone.sites.plaza.pitch,
    starts:spawn,holds:[[-5.75,30.75,5.585],[zone.sites.bridge.x,zone.sites.bridge.z,zone.sites.bridge.y],
      ...[64,65,66,28,29,30,13,14,17,38].map(i=>starts[i])],supplies:boxes
  };
  mapRoutes(zone,map34Graph(zone),layout);
  // Keep the authored positions, including their exact floor, instead of
  // snapping an upper deck onto the ground underneath its navigation cell.
  zone.starts=spawn;zone.boxes=boxes;
  return zone;
}
