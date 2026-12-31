// Shared by simulation, URL entry and the menu. The poses are surveyed
// staging points, not teleport targets in competitive rounds.
export const surveySites = {
  crates:{title:'反应厅 · 连跳箱',x:64,y:16/3,z:-24.6,yaw:2.99,pitch:-.16},
  lounge:{title:'休息区 · 货架',x:13.6,y:20/3,z:54,yaw:-2.92,pitch:-.13},
  lift:{title:'钢梯 · 双层箱',x:53.6,y:16/3,z:-51,yaw:0,pitch:-.07},
  bridge:{title:'反应厅 · 高架',x:46,y:32/3,z:-5,yaw:.3,pitch:-.28}
};
export function survey(bio){
  const {g,zone}=bio,{p,options}=g;
  const point=(zone.sites||surveySites)[options.site];
  if(!point||!zone.allows(point.x,point.z,point.y))throw Error('跑图起点不可用');
  const {x,y,z,yaw,pitch}=point;
  Object.assign(p,{x,y,z,yaw,pitch});
  bio.phase='roam';bio.prep=bio.clock=bio.airdrop=0;
  if(options.role==='mother'){
    bio.convert(p,true);
    p.immune=p.cool=0;
  }
  bio.count();
  // Only count jumps. A walk off a catwalk must not earn a jump record.
  let launch=null,prevGround=true;
  const info={title:point.title,jumps:0,rise:0,span:0,peak:0};
  bio.survey=info;
  return ()=>{
    if(prevGround&&!p.grounded&&p.vy>0){
      launch={x:p.x,y:p.safe?.y??p.y,z:p.z};
      info.peak=0;
    }
    if(launch){
      info.peak=Math.max(info.peak,p.y-launch.y);
      if(p.grounded){
        info.jumps++;
        info.rise=p.y-launch.y;
        info.span=Math.hypot(p.x-launch.x,p.z-launch.z);
        launch=null;
      }
    }
    prevGround=p.grounded;
  };
}
