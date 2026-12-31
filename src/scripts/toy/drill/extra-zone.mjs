// Optional local scenes use the same player shape, path planner and combat
// model as the two hand-authored rooms. Their layout is chosen at build time.
import {map34Hull} from './map34-brushes.mjs';
import {map34Graph} from './map34-routes.mjs';
import {mapRoutes} from './station-routes.mjs';
import {extraSites} from './sector-info.mjs';
import * as squad from './squad-play.mjs';
import {sendToPost} from './defense.mjs';

// Match by walking distance, not distance through walls. Assign the defender
// with the fewest good alternatives first. Leave one position free for the player.
function assignPosts(bio){
  const {g:{bots},zone}=bio;
  // Set the chance before the outbreak, independent of the human player's
  // role, performance and loadout. The lab and base have shorter blind
  // approaches. The two open yards benefit from wider patrols.
  const support=({map7:.21,map23:.56,map35:.56,map37:.32,map38:.25})[zone.id]??.4;
  bio.posts=zone.reserve&&bio.random()<support?zone.reserve:zone.holds;
  const posts=bio.posts.map(([x,z,y])=>({x,y,z}));
  const rows=bots.map(bot=>({bot,options:posts.map(p=>({p,d:zone.travel(bot,p,0)})).sort((a,b)=>a.d-b.d)}));
  while(rows.length){
    const penalty=r=>r.options[1].d-r.options[0].d;
    rows.sort((a,b)=>penalty(b)-penalty(a));
    const {bot,options:[{p}]}=rows.shift();
    const aim=posts.find(t=>Math.hypot(t.x-p.x,t.z-p.z)>6&&zone.sight(p,t))||zone.sites.plaza;
    bot.hold=p;
    sendToPost(bot,{name:zone.label(p),steps:[p],approach:'patrol',yaw:Math.atan2(p.x-aim.x,p.z-aim.z),pitch:.06});
    for(const row of rows)row.options=row.options.filter(o=>o.p!==p);
  }
}

export function extraHull(raw,id,name,geometry){
  const {width,depth,base,clip,skip}=geometry;
  if(![width,depth].every(n=>Number.isInteger(n)&&n>=4&&n<=128)||
     !Number.isFinite(base)||!Array.isArray(clip)||!Array.isArray(skip)||
     ![...clip,...skip].every(n=>Number.isInteger(n)&&n>=0))throw Error('地图碰撞范围无效');
  const zone=map34Hull(raw,false,{id,name,width,depth,base,clip,skip});
  // A slanted wall in the ruins rises nearly ten metres per metre. At low
  // horizontal velocity every individual rise is smaller than a stair.
  // Check the midpoint to distinguish a continuous wall from a real riser.
  const move=zone.walk;
  zone.walk=(a,x,z)=>{
    const oldX=a.x,oldY=a.y,oldZ=a.z,onFloor=a.grounded;
    move(a,x,z);
    if(!onFloor||!a.grounded||a.y<=oldY+.001)return;
    const dy=a.y-oldY,dx=a.x-oldX,dz=a.z-oldZ;
    if(dy*dy<=9*(dx*dx+dz*dz))return;
    const mid=(oldY+a.y)*.5;
    const y=zone.ground((a.x+oldX)*.5,(a.z+oldZ)*.5,zone.motion.radius,mid);
    if(Math.abs(mid-y)>dy*.08)return;
    a.x=oldX;a.y=oldY;a.z=oldZ;
    a.vx=a.vz=0;
    if(a.safe)Object.assign(a.safe,{x:oldX,y:oldY,z:oldZ});
  };
  return zone;
}

export function extraZone(raw,data,id,name){
  if(data.sector!==id)throw Error('地图资源与选择的场景不匹配');
  const {geometry,layout}=data,zone=extraHull(raw,id,name,geometry);
  if(id==='map22')zone.motion={...zone.motion,gravity:12.4};
  const {starts,holds,supplies,points,scale,component,nodes,reserve}=layout;
  const valid=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&
    zone.allows(p[0],p[1],p[2])&&Math.abs(zone.ground(p[0],p[1],zone.motion.radius,p[2])-p[2])<.06;
  if(reserve&&(!Array.isArray(reserve)||reserve.length!==12||!reserve.every(valid)))throw Error('备用守点无效');
  zone.reserve=reserve;
  if(![1,1.5,2].includes(scale)||!Number.isInteger(component)||component<0||
     starts.length!==12||holds.length!==12||supplies.length<1||supplies.length>32||
     points.length!==Object.keys(extraSites).length||![...starts,...holds,...supplies,...points].every(valid))
    throw Error('地图起点或防守位置无效');
  const graph=map34Graph(zone,parts=>parts[component],{scale,width:geometry.width,depth:geometry.depth});
  if(graph.nav.length!==nodes)throw Error('地图导航版本不匹配');
  if(id==='map26')installLift(zone,graph,geometry,data.pads[0]);
  const focus=points[0],look=([x,z],p)=>Math.atan2(x-p[0],z-p[1]);
  function heading(p,goal){
    const base=look(p,goal);
    let best=-Infinity,yaw=base;
    for(let j=0;j<32;j++){
      const theta=base+j*Math.PI/16;
      let score=5*Math.cos(theta-base);
      for(const offset of [-.46,-.2,0,.2,.46]){
        const a=theta+offset;
        score+=Math.sqrt(zone.barrier(p[0],p[2]+1.52,p[1],-Math.sin(a),-.028,-Math.cos(a),30))*(offset===0?2:1);
      }
      if(score>best){yaw=theta;best=score;}
    }
    return yaw;
  }
  zone.sites=Object.fromEntries(Object.entries(extraSites).map(([key,title],i)=>{
    const [x,z,y]=points[i];
    return [key,{x,y,z,title,yaw:heading(points[i],i?focus:points[1]),pitch:.08}];
  }));
  zone.places=Object.values(zone.sites).map(({x,y,z,title:id})=>({x,z,y:y+1.5,id}));
  zone.upperFloor=points.at(-1)[2]-.25;
  zone.extra=true;zone.assignPosts=assignPosts;zone.squad=squad;
  return mapRoutes(zone,graph,{starts,holds,supplies,base:geometry.base,yaw:zone.sites.plaza.yaw,pitch:.08});
}

// The construction site's column has a different scale and launch height
// from the five shafts in wind training. Every landing must be walkable.
function installLift(zone,graph,geometry,pad){
  const x=pad.pos[0]*.01-geometry.width,z=geometry.depth-pad.pos[1]*.01;
  const y=zone.ground(x,z,zone.motion.radius,pad.pos[2]*.01);
  // At 6.60 m/s the deck is ~16.4 m away. Allow for the initial
  // acceleration and the height of the deck at the descending crossing.
  const rise=19.3,{gravity}=zone.motion,vy=Math.sqrt(2*gravity*rise);
  const vent={x,y,z,vy,rise,r:1.62,label:'工地升降台',landings:[]};
  const {nx,nz,nav,scale}=graph;
  const nearest=(X,Z,Y)=>{
    let r=Infinity,node;
    for(let id=0;id<nav.length;id++){
      const [i,j,h]=nav[id],x=(i+.5-nx/2)/scale,z=(j+.5-nz/2)/scale,y=h/zone.sy;
      const d=(x-X)**2+(z-Z)**2+5*(y-Y)**2;
      if(d<r){r=d;node={x,y,z,id};}
    }
    if(r>1.2)throw Error('升降台缺少可达落点');
    return node;
  };
  const source=nearest(x,z,y);
  for(const target of [[-15.75,-2.25,4.716]]){
    const dest=nearest(...target);
    nav[source.id].push(dest.id);vent.landings.push(dest);
  }
  zone.vents=[vent];
  const walk=zone.walk;
  zone.walk=(a,X,Z)=>{
    walk(a,X,Z);
    if(!a.grounded)return;
    a.jet=a.landing=null;
    if(a.crouch||Math.abs(a.y-y)>.28||Math.hypot(a.x-x,a.z-z)>vent.r)return;
    if(a.i){
      const dest=vent.landings.find(n=>n.id===a.plan?.point?.id);
      if(!dest||Math.hypot(a.x-x,a.z-z)>.58)return;
      const flight=(vy+Math.sqrt(vy*vy-2*gravity*(dest.y-a.y)))/gravity;
      a.vx=(dest.x-a.x)/flight;a.vz=(dest.z-a.z)/flight;a.landing=dest;
    }else{a.vx*=.65;a.vz*=.65;}
    a.vy=vy;a.grounded=false;a.jet=vent;a.plan=a.trail=null;
  };
}
