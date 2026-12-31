import {siegeMotion} from './siege-motion.mjs';
const {radius:hullRadius,step:stepHeight,stand:stature}=siegeMotion;

// Build once from the actual convex surfaces. Link only traversable floors,
// never two stacked walkways merely because their plan views intersect.
export function map34Graph(zone,linkVents,gridSize=null){
  const wind=zone.id==='wind';
  const {surface,sy}=zone,scale=gridSize?.scale??2;
  const nx=(gridSize?2*gridSize.width:106)*scale,nz=(gridSize?2*gridSize.depth:wind?106:84)*scale;
  const bottom=gridSize?0:wind?8:.8,top=gridSize?Infinity:wind?40:13;
  const grid=[],nodes=[],foot={},r=hullRadius+(gridSize?.006:.025),levels=[];
  for(let j=1;j<nz-1;j++)for(let i=1;i<nx-1;i++){
    const x=(i+.5-nx/2)/scale,z=(j+.5-nz/2)/scale;
    levels.length=0;surface(x,z,r,0,foot,levels);
    for(const floor of levels){
      if(floor<bottom||floor>top||!surface(x,z,r,floor+stepHeight,foot)||
        foot.ceiling-foot.floor<stature+.02||Math.abs(foot.floor-floor)>.012)continue;
      const id=j*nx+i;
      // Coincident faces on steps sometimes differ by a centimetre.
      // Use the actual top of the combined walk surface for imported BSPs.
      const y=gridSize?foot.floor:floor;
      if(grid[id]?.some(n=>Math.abs(n.y-y)<.01))continue;
      const a={x,z,i,j,y,id,links:[]};
      (grid[id]??=[]).push(a);nodes.push(a);
    }
  }
  function connect(a,b){
    // Dense stair flights rise by more than one step per navigation cell.
    // Test the actual intermediate risers before rejecting an incline.
    if(Math.abs(a.y-b.y)>(gridSize?1.36:.46))return;
    let y=a.y;
    const samples=gridSize?9:5,tolerance=gridSize?stepHeight+.0001:.46;
    for(let s=1;s<samples;s++){
      if(!surface(a.x+(b.x-a.x)*s/samples,a.z+(b.z-a.z)*s/samples,r,y+stepHeight,foot)||
         foot.ceiling-Math.max(foot.floor,y)<stature+.01||Math.abs(y-foot.floor)>tolerance)return;
      y=foot.floor;
    }
    if(Math.abs(y-b.y)>tolerance)return;
    a.links.push(b);b.links.push(a);
  }
  const order=[1,nx-1,nx,nx+1];
  for(const a of nodes)for(const d of order){
    const nearby=grid[a.id+d];
    if(nearby)for(const b of nearby)connect(a,b);
  }
  const parts=[];
  for(const n of nodes)if(!n.part){
    const part=[n];n.part=part;parts.push(part);
    for(const a of part)for(const b of a.links)if(!b.part){b.part=part;part.push(b);}
  }
  parts.sort((a,b)=>b.length-a.length);
  const list=linkVents?linkVents(parts):parts[0];
  if(!list?.length)throw Error('找不到可行走区域 · '+zone.name);
  for(let i=0;i<list.length;i++)list[i].index=i;
  for(const a of list)if(a.links.length<8)for(const d of [1,-1,nx,-nx]){
    if(a.links.some(b=>b.id===a.id+d))continue;
    for(const b of grid[a.id+d]||[]){
      if(b.index==null||a.y-b.y<=stepHeight||!zone.allows((a.x+b.x)/2,(a.z+b.z)/2,a.y)||
        !surface(b.x,b.z,hullRadius,a.y+.07,foot)||Math.abs(foot.floor-b.y)>.12||
        foot.ceiling<a.y+stature)continue;
      a.links.push(b);break;
    }
  }
  return {nx,nz,scale,nav:list.map(a=>[a.i,a.j,Math.round(a.y*sy),...a.links.map(b=>b.index)])};
}
