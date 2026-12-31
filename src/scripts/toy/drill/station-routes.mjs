// Navigator for the research station. No global map selection: each Drill
// owns its collision surface, routes, marks and radar data.
const labels={'Mixer Hall':'混合反应厅','Mixer Hall Entrance':'反应厅入口','Metal Stairs':'钢梯','Hatch':'检修舱',
  Pump:'泵房',Drain:'排水区',Cabinet:'配电柜','Main Computer':'主控机房','High Voltage':'高压区',
  Storage:'仓储区','Corridor 1':'一号连廊','Corridor 2':'二号连廊',Workshop:'装配车间','Office Entrance':'办公区入口',
  'Gate 1':'一号闸门','Gate 2':'二号闸门','Vehicle Bay':'车库',Lounge:'休息区',Observatory:'观测站',
  Junction:'联络口',Hydroculture:'水培实验室',Office:'办公室'};
export function routesFor(zone,graph){
  const {ver,nx,nz,scale,nav}=graph;
  if(ver!==1||nx!==344||nz!==384||scale!==2.25||!nav.length||nav.length>=65535)throw Error('研究站路线版本不匹配');
  return mapRoutes(zone,graph);
}
export function mapRoutes(zone,{nx,nz,scale,nav},layout=null){
  if(!nav.length||nav.length>=65535)throw Error('无效路线图');
  const first=new Int32Array(nx*nz).fill(-1),n=nav.length;
  const nodes=nav.map(([i,j,h,...links],id)=>{
    if(links.length>(zone.motion&&zone.vents?13:zone.vents?9:8)||links.some(t=>!(t>=0&&t<n)))throw Error('无效路线');
    const k=j*nx+i,other=first[k];first[k]=id;
    return {id,x:(i+.5-nx/2)/scale,y:h/zone.sy,z:(j+.5-nz/2)/scale,other,links};
  });
  const cell=(x,z)=>Math.floor(z*scale+nz/2)*nx+Math.floor(x*scale+nx/2);
  function nearest(p){
    const mid=cell(p.x,p.z),py=p.y??layout?.base??5.33;
    let closest=null,best=1e7;
    for(let r=0;r<=18;r++){
      for(let dz=-r;dz<=r;dz++)for(let dx=-r;dx<=r;dx++){
        if(r&&Math.abs(dz)!==r&&Math.abs(dx)!==r)continue;
        let j=first[mid+dz*nx+dx];
        while(j>=0){
          const a=nodes[j];j=a.other;
          const y=Math.abs(a.y-py);
          const d=(a.x-p.x)**2+(a.z-p.z)**2+y*y*1.35;
          if(d<best){closest=a;best=d;}
        }
      }
      if(best<((r+.5)/scale)**2)break;
    }
    return closest||nodes[0];
  }
  const queue=new Uint16Array(n),cache=new Map();
  // One-way drops allow pursuit from a gantry without promising a return
  // route up its vertical face. Reverse BFS follows incoming edges.
  // Compressed incoming edges fit in one typed array. A distance field
  // touches every reachable node, so avoid 46k array indirections per goal.
  const offsets=new Uint32Array(n+1);
  for(const node of nodes)for(const j of node.links)offsets[j+1]++;
  for(let i=1;i<=n;i++)offsets[i]+=offsets[i-1];
  const incoming=new Uint16Array(offsets[n]),cursor=offsets.slice();
  for(const node of nodes)for(const j of node.links)incoming[cursor[j]++]=node.id;
  function distances(id){
    let cost=cache.get(id);
    if(cost){
      cache.delete(id);cache.set(id,cost);
      return cost;
    }
    if(cache.size>=24){
      const oldest=cache.keys().next().value;cost=cache.get(oldest);cache.delete(oldest);
    }else cost=new Uint16Array(n);
    cost.fill(65535);cost[id]=0;queue[0]=id;
    let tail=1;
    for(let h=0;h<tail;h++){
      const j=queue[h],nextCost=cost[j]+1;
      for(let i=offsets[j],end=offsets[j+1];i<end;i++){
        const next=incoming[i];
        if(cost[next]!==65535)continue;
        cost[next]=nextCost;queue[tail++]=next;
      }
    }
    cache.set(id,cost);
    return cost;
  }
  const check={},stride=zone.motion?.step??.47,body=zone.motion?.stand??1.8,footprint=zone.motion?.radius??.24;
  function straight(a,b){
    const dx=b.x-a.x,dz=b.z-a.z,steps=Math.ceil(Math.hypot(dx,dz)*14);
    let y=a.y;
    for(let s=1;s<=steps;s++){
      if(!zone.surface(a.x+dx*(s/steps),a.z+dz*(s/steps),footprint,y+stride,check)||
          check.floor<y-.5||check.ceiling-check.floor<body)return false;
      y=check.floor;
    }
    return Math.abs(y-b.y)<.5;
  }
  function route(a,b,clock=0,lanes){
    if(a.plan?.goal===b&&clock<a.plan.time&&clock>0&&
        (a.plan.point.x-a.x)**2+(a.plan.point.z-a.z)**2>.012)return a.plan.point;
    const start=nearest(a);
    if(zone.squad&&a.i){
      const exit=zone.squad.rejoin(zone,a,start,clock);
      if(exit)return exit;
    }
    // Refresh moving goals at human reaction cadence, not every physics step.
    if(!a.trail||a.trail.goal!==b||clock>=a.trail.at||clock===0){
      a.trail={goal:b,at:clock+.21,target:destination(b,clock)};
    }
    const target=a.trail.target,dist=distances(target.id);
    const spread=lanes&&dist[start.id]>6;
    let focus=start;
    for(let depth=0;depth<5&&focus.id!==target.id;depth++){
      let best=Infinity,chosen;
      for(const j of focus.links){
        const p=nodes[j];if(dist[j]>=dist[focus.id])continue;
        // The strict distance descent above is invariant. Danger can
        // choose between useful approaches but never steer into a dead end.
        let d=(p.x-target.x)**2+(p.z-target.z)**2;
        if(spread)d=Math.sqrt(d)+lanes.cost(a,p,clock);
        if(d<best){best=d;chosen=p;}
      }
      if(!chosen)break;
      if(zone.vents&&chosen.y>focus.y+.47&&(!zone.extra||zone.vents.some(v=>v.landings.some(a=>a.id===chosen.id)))){
        // Remain on the launch marker until the physics step imparts lift.
        if(focus===start&&zone.vents.some(v=>Math.hypot(a.x-v.x,a.z-v.z)<(zone.motion ? .55 : 1.2)))focus=chosen;
        break;
      }
      if(focus===start&&chosen.y<focus.y-.47){focus=chosen;break;}
      if(!straight(a,chosen))break;
      focus=chosen;
    }
    if(focus===start&&dist[start.id]>0&&Math.hypot(a.x-start.x,a.z-start.z)<.16){
      const id=start.links.find(j=>dist[j]<dist[start.id]);if(id!=null)focus=nodes[id];
    }
    if(spread)lanes.claim(a,focus,clock);
    a.plan={point:focus,goal:b,time:clock+.196+Math.hypot(a.x-focus.x,a.z-focus.z)*.13};
    return focus;
  }
  // Follow the same directed graph as the pursuers. Expose only the
  // immediate section of the route on radar, never a silhouette behind
  // a wall. Using separate path state avoids steering a human-controlled
  // player or polluting the bot's short-term plan.
  function breadcrumb(a,b,limit=42){
    const goal=nearest(b),d=distances(goal.id);
    let current=nearest(a);
    if(d[current.id]===65535)return [];
    const path=[];
    while(path.length<limit&&current!==goal){
      let best,rank=Infinity;
      for(const j of current.links){
        if(d[j]>=d[current.id])continue;
        const node=nodes[j],r=(goal.x-node.x)**2+(goal.z-node.z)**2;
        if(r<rank){rank=r;best=node;}
      }
      if(!best)break;
      current=best;path.push(best);
    }
    return path;
  }
  const at=(x,z,y=layout?.base??5.33)=>{
    const a=nearest({x,y,z});return [a.x,a.z,a.y];
  };
  // Defend the control room, garden and reactor gallery. Concentrate initial
  // contact within the centre, but keep the entire research outpost open.
  const starts=layout?layout.starts.map(v=>at(...v)):[at(38,-8,10.7),at(46,-6,10.7),at(40,-3,10.7),
    at(53,-14,10.7),at(55,-22,10.7),at(57,3,10.7),at(46,8,10.7),
    at(38,-22),at(54,-24),at(32,-7),at(17,5,10.7),at(7,-2,10.7)];
  const holds=layout?layout.holds.map(v=>at(...v)):[at(43,-7,10.7),at(51,-5.6,10.7),at(54,-11.8,10.7),at(55,-18,10.7),
    at(53,-27,10.7),at(49,5,10.7),at(36,7,10.7),at(50,-18),at(29,-10),
    at(20,4,10.7),at(-6,-3,10.3),at(28,15)];
  const boxes=layout?layout.supplies.map(v=>at(...v)):[at(43,-6,10.7),at(54,-17,10.7),at(50,6,10.7),at(38,-20),at(28,-10),at(15,5,10.7),at(-6,-3,10.3),at(14,24)];
  // Share the last reachable node for a moving target between pursuers.
  // New route fields are bounded to the target's reaction cadence.
  const marks=new WeakMap();
  function destination(b,t){
    const prev=marks.get(b);
    if(prev&&prev.until>t&&Math.abs(b.y-prev.node.y)<1.25&&
        Math.abs(b.x-prev.node.x)+Math.abs(b.z-prev.node.z)<2.8)return prev.node;
    const node=nearest(b);
    marks.set(b,{node,until:t+.34+.031*((b.i||0)%7)});return node;
  }
  function travel(a,b,t){
    const to=destination(b,t);
    return distances(to.id)[nearest(a).id]/scale;
  }
  // Start one outbreak in the reactor gallery, within the player's
  // initial field of view when possible. The second has a different lane.
  function outbreak(people,player,t){
    const dy=player.yaw,fx=-Math.sin(dy),fz=-Math.cos(dy);
    let choice,best=Infinity;
    for(const b of people){
      const x=b.x-player.x,z=b.z-player.z,r=Math.hypot(x,z);
      const facing=(x*fx+z*fz)/Math.max(.1,r);
      const cost=travel(b,player,t);
      const score=Math.abs(r-16)+Math.min(110,cost)*.15+
        (zone.sight(player,b)?0:19)+(facing>.66?0:12)+(r<7?25:0);
      if(score<best){best=score;choice=b;}
    }
    return choice;
  }
  const label=p=>{
    let best=Infinity,place='';
    for(const a of zone.places){
      const d=(a.x-p.x)**2+(a.z-p.z)**2+6*(a.y-p.y-1.5)**2;
      if(d<best){best=d;place=labels[a.id]||a.id;}
    }
    return place;
  };
  return Object.assign(zone,{nodes,scale,nx,nz,nearest,route,breadcrumb,travel,outbreak,starts,holds,boxes,label,straight,distances,
    yaw:layout?.yaw??-.96,pitch:layout?.pitch??-.225,reachable:(a,b)=>distances(nearest(a).id)[nearest(b).id]<65535});
}
