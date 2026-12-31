// Terminal Nine is a separate infection level. Rendering, navigation, hits,
// and player movement all use this layout. Coordinates are local metres.
export const WIDTH=27,DEPTH=23;
const platform=(x1,z1,x2,z2,h,kind='deck',label='')=>({x1,z1,x2,z2,h,kind,label});
const ramp=(x1,z1,x2,z2,h,axis)=>({...platform(x1,z1,x2,z2,h,'ramp'),axis});
export const structures=[
  platform(-23,-19,-8,-12,3.6,'deck','A'),
  ramp(-23,-12,-19,-2,3.6,'-z'),
  platform(-8,-16,3,-14,3.6,'bridge'),
  platform(3,-19,9,-11,3.6,'deck','A2'),
  ramp(5,-11,9,-1,3.6,'-z'),
  platform(13,5,24,18,3.2,'deck','B'),
  ramp(16,-4,20,5,3.2,'+z'),
  ramp(3,11,13,15,3.2,'+x'),
  platform(-23,8,-13,19,2.45,'deck','C'),
  ramp(-18,1,-14,8,2.45,'+z'),
  platform(-13,12,-10,15,2.45,'bridge'),
  platform(-10,12,-6,15,1.22,'cargo'),
  platform(-7,-5,1,-2,2.55,'cargo'),
  platform(-4,-2,-1,1,1.25,'supply'),
  platform(2,3,5,9,2.55,'cargo'),
  platform(5,4,8,7,1.25,'supply'),
  platform(-10,3,-6,6,1.3,'supply'),
  platform(-17,-9,-13,-6,2.45,'cargo'),
  platform(13,-17,16,-9,2.5,'cargo'),
  platform(20,-12,24,-9,1.28,'supply'),
  platform(10,-2,13,1,1.3,'supply'),
  platform(-2,14,1,17,1.22,'supply')
];
export const holds=[[-16,-17],[-21,-15],[-10,-17],[6,-16],[4.5,-13],
  [21,15],[14.5,8],[19,11],[22,7],[-21,13],[-16,16],[-19,10]];
export const starts=[[0,10],[-10,-10],[3,-7],[20,0],[1,13],[-12,8],[-20,3],[8,-20],
  [-20,-20],[17,20],[23,-6],[-2,3]];
export const boxes=[[0,7],[-12,-1],[10,-8],[13,20],[-18,-20],[-2,-9],[10,3],[-5,19]];
const clip=(x,l,h)=>Math.max(l,Math.min(h,x));
export const inside=(x,z)=>Math.abs(x)<=WIDTH-.36&&Math.abs(z)<=DEPTH-.36;
export function elevation(s,x,z){
  if(!s.axis)return s.h;
  const v=s.axis[1]==='x'?(x-s.x1)/(s.x2-s.x1):(z-s.z1)/(s.z2-s.z1);
  return s.h*clip(s.axis[0]==='+'?v:1-v,0,1);
}
export function ground(x,z,r=0){
  let h=0;
  for(const s of structures){
    if(x<s.x1-r||x>s.x2+r||z<s.z1-r||z>s.z2+r)continue;
    h=Math.max(h,elevation(s,x,z));
  }
  return h;
}
export function walk(body,x,z){
  const canStep=(x,z)=>inside(x,z)&&ground(x,z,.255)<=body.y+(body.grounded?.35:.08);
  if(canStep(x,body.z))body.x=x;else body.vx=0;
  if(canStep(body.x,z))body.z=z;else body.vz=0;
  const y=ground(body.x,body.z,.255);
  if(body.y<=y||body.grounded&&body.y-y<=.38){
    body.y=y;body.grounded=true;body.vy=0;
  }else if(body.y>y)body.grounded=false;
}
// Intersect a horizontal ray interval with each footprint and both endpoint
// heights. The surface is linear within a footprint, including every ramp.
export function barrier(x,y,z,dx,dy,dz,range){
  let limit=range;
  const ix=1/(Math.abs(dx)<1e-9?1e-9:dx),iz=1/(Math.abs(dz)<1e-9?1e-9:dz);
  for(const s of structures){
    const a=(s.x1-x)*ix,b=(s.x2-x)*ix,c=(s.z1-z)*iz,d=(s.z2-z)*iz;
    const enter=Math.max(0,Math.min(a,b),Math.min(c,d)),exit=Math.min(limit,Math.max(a,b),Math.max(c,d));
    if(enter>=exit)continue;
    const left=y+enter*dy-elevation(s,x+enter*dx,z+enter*dz);
    if(left<0){limit=enter;continue;}
    const right=y+exit*dy-elevation(s,x+exit*dx,z+exit*dz);
    if(right<0)limit=enter+(exit-enter)*left/(left-right);
  }
  return limit;
}
export function sight(a,b){
  const x=b.x-a.x,z=b.z-a.z,y=a.y+1.39,dy=b.y+1.12-y;
  return barrier(a.x,y,a.z,x,dy,z,1)>.999;
}

// Reverse shortest paths. An infected bot can jump down to follow prey,
// but cannot run up a container wall. Ramp lanes are wider than the hull.
const cols=WIDTH*2,rows=DEPTH*2,n=cols*rows;
export const tile=(x,z)=>clip(Math.floor(z+DEPTH),0,rows-1)*cols+clip(Math.floor(x+WIDTH),0,cols-1);
const center=id=>({x:id%cols-WIDTH+.5,z:Math.floor(id/cols)-DEPTH+.5});
const nodes=Array.from({length:n},(_,i)=>{
  const p=center(i);p.y=ground(p.x,p.z);p.neighbors=[];p.enter=[];return p;
});
function connect(){
  for(let i=0;i<n;i++){
    const a=nodes[i];
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
      const x=a.x+dx,z=a.z+dz;
      if(!inside(x,z)||!dx&&!dz)continue;
      const j=tile(x,z),b=nodes[j];
      const climb=b.y-a.y;
      if(climb>.49||dx&&dz&&(ground(x,a.z)>a.y+.49||ground(a.x,z)>a.y+.49))continue;
      // A half-metre change between centres is walkable along a slope,
      // but not up its side. Check the leading edge of the actual hull.
      if(climb>.25&&ground(a.x+dx*.28,a.z+dz*.28,.255)>a.y+.32)continue;
      a.neighbors.push(j);b.enter.push(i);
    }
  }
}
connect();
const queue=new Uint16Array(n),cache=new Map();
function distanceField(goal){
  if(cache.has(goal))return cache.get(goal);
  const costs=new Int16Array(n).fill(32767);
  let tail=0;queue[tail++]=goal;costs[goal]=0;
  for(let i=0;i<tail;i++){
    const id=queue[i];
    for(const j of nodes[id].enter){
      if(costs[j]!==32767)continue;
      costs[j]=costs[id]+1;queue[tail++]=j;
    }
  }
  if(cache.size>=24)cache.delete(cache.keys().next().value);
  cache.set(goal,costs);return costs;
}
export function route(a,b){
  const start=tile(a.x,a.z),goal=tile(b.x,b.z);
  if(start===goal)return b;
  const costs=distanceField(goal);
  let picked=start,best=Infinity;
  for(const j of nodes[start].neighbors){
    if(costs[j]>=costs[start])continue;
    const p=nodes[j],dist=(b.x-p.x)**2+(b.z-p.z)**2;
    if(dist<best){best=dist;picked=j;}
  }
  return nodes[picked];
}
export function reachable(a,b){return distanceField(tile(b.x,b.z))[tile(a.x,a.z)]<32767;}
