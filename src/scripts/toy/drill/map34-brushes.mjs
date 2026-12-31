import {sectorName} from './sector-info.mjs';
import {siegeMotion} from './siege-motion.mjs';
import {surfaceMovement} from './station-hull.mjs';

// Imported BSP uses centimetres with Z up. The whole level, including the
// lightmapped meshes and the snow system, shares this one transformation.
export const centreX=50,centreY=41;
export const position34=([x,y,z])=>[x*.01-centreX,centreY-y*.01,z*.01];
const cell=200;
export function map34Hull(raw,wind=false,extra=null){
  const width=extra?.width??52,depth=extra?.depth??(wind?47:42);
  // Extra levels use two-metre cells and are centred in their own bounds.
  const centreX=extra?.width??50,centreY=extra?.depth??41;
  const cellIndex=(x,y)=>Math.floor(x/cell)+width*Math.floor(y/cell);
  const id=extra?.id??(wind?'wind':'map34'),name=extra?.name??sectorName(id);
  if(raw.byteLength<16)throw Error(name+'碰撞头不完整');
  const [tag,version,count,planeCount]=new Uint32Array(raw,0,4);
  if(tag!==(extra?0x31424753:wind?0x4238324d:0x4234334d)||version!==1||
     (extra?count<1||count>24000:count!==(wind?645:1241))||raw.byteLength!==16+12*count+16*planeCount)
    throw Error(name+'碰撞数据不完整');
  const rows=new Int32Array(raw,16,count*3),p=new Float32Array(raw,16+count*12,planeCount*4);
  const bins=Array.from({length:width*depth},()=>[]),stamps=new Uint32Array(count);
  let serial=0;
  for(let k=0;k<count;k++){
    const a=4*rows[k*3],n=rows[k*3+1],m=rows[k*3+2];
    if(a<0||n<6||a+n*4>p.length)throw Error('碰撞面数据越界');
    const b={k,m,a,end:a+n*4,x0:-p[a+3],x1:p[a+7],y0:-p[a+11],y1:p[a+15],z0:-p[a+19],z1:p[a+23]};
    if(!(b.x0>=0&&b.x0<b.x1&&b.x1<=width*cell&&b.y0>=0&&b.y0<b.y1&&b.y1<=depth*cell&&b.z0<b.z1))
      throw Error(name+'碰撞区域无效');
    // Hints partition the BSP, and weapon clips stop rays only. Neither
    // should form invisible walls across a walkway.
    if(extra?extra.skip.includes(m):wind?m===33:m===34)continue;
    b.clip=extra?extra.clip.includes(m):m===(wind?34:32);
    // Pad once so the complete 90 cm player hull needs only one lookup.
    for(let i=Math.max(0,Math.floor((b.x0-50)/cell));i<=Math.min(width-1,Math.floor((b.x1+50)/cell));i++)
      for(let j=Math.max(0,Math.floor((b.y0-50)/cell));j<=Math.min(depth-1,Math.floor((b.y1+50)/cell));j++)
        bins[i+width*j].push(b);
  }
  const inside=extra?(x,z)=>x>-centreX&&x<width*2-centreX&&z>centreY-depth*2&&z<centreY:
    (x,z)=>x>-centreX&&x<(wind?52.48:51.19)&&z>(wind?-52.34:-41.27)&&z<centreY;
  const result={};
  // A vertical line can cross multiple floors. Intersect each convex hull
  // against the player's footprint before selecting the span at ankle level.
  function surface(x,z,r,probe,out=result,candidates=null){
    if(!inside(x,z))return false;
    const X=(x+centreX)*100,Y=(centreY-z)*100,R=r*100,h=probe*100;
    let floor=-Infinity,ceiling=Infinity;
    outer:for(const b of bins[cellIndex(X,Y)]){
      if(X+R<=b.x0||X-R>=b.x1||Y+R<=b.y0||Y-R>=b.y1)continue;
      let lo=b.z0,hi=b.z1;
      for(let i=b.a+24;i<b.end;i+=4){
        const nx=p[i],ny=p[i+1],nz=p[i+2];
        const d=p[i+3]-nx*X-ny*Y+(Math.abs(nx)+Math.abs(ny))*R;
        if(nz>1e-6)hi=Math.min(hi,d/nz);
        else if(nz< -1e-6)lo=Math.max(lo,d/nz);
        else if(d<0)continue outer;
        if(lo>=hi)continue outer;
      }
      if(candidates){candidates.push(hi*.01);continue;}
      if(hi<=h+.001)floor=Math.max(floor,hi);
      else if(lo>=h-.001)ceiling=Math.min(ceiling,lo);
      else return false;
    }
    out.floor=floor*.01;out.ceiling=ceiling*.01;
    return floor>=0;
  }
  // Exact solid ray for simulation without a renderer. Player-only clipping
  // planes above the bridge must not block shots or enemy line of sight.
  function barrier(x,y,z,dx,dy,dz,range,contact){
    const X=(x+centreX)*100,Y=(centreY-z)*100,Z=y*100;
    const u=dx*100,v=-dz*100,w=dy*100;
    let t=range,plane=-1;
    if(++serial===0xffffffff){stamps.fill(0);serial=1;}
    let i=Math.floor(X/cell),j=Math.floor(Y/cell);
    const stepX=u<0?-1:1,stepY=v<0?-1:1;
    const dtX=u?cell/Math.abs(u):Infinity,dtY=v?cell/Math.abs(v):Infinity;
    let ex=u?((i+(u>0?1:0))*cell-X)/u:Infinity,ey=v?((j+(v>0?1:0))*cell-Y)/v:Infinity;
    while(i>=0&&j>=0&&i<width&&j<depth){
      outer:for(const b of bins[i+j*width]){
        if(stamps[b.k]===serial||b.clip)continue;
        stamps[b.k]=serial;
        let enter=0,exit=t,face=-1;
        for(let l=b.a;l<b.end;l+=4){
          const nx=p[l],ny=p[l+1],nz=p[l+2];
          const d=p[l+3]-nx*X-ny*Y-nz*Z,s=nx*u+ny*v+nz*w;
          if(s< -1e-8){
            const h=d/s;
            if(h>=enter){enter=h;face=l;}
          }else if(s>1e-8)exit=Math.min(exit,d/s);
          else if(d<0)continue outer;
          if(enter>exit)continue outer;
        }
        if(face>=0&&enter<t){t=enter;plane=face;}
      }
      if(t<=Math.min(ex,ey))break;
      if(ex<ey){i+=stepX;ex+=dtX;}else{j+=stepY;ey+=dtY;}
    }
    if(plane>=0&&contact){
      contact.nx=p[plane];contact.ny=p[plane+2];contact.nz=-p[plane+1];
    }
    return t;
  }
  const zone={id,name,motion:siegeMotion,sy:1000,upperFloor:wind?14:5.6,inside,surface,barrier,sweep:barrier,
    ...surfaceMovement(surface,inside,extra?.base??(wind?9.1:1.45),result,siegeMotion)};
  zone.sight=(a,b)=>{
    const eye=a.y+(a.crouch?1.07:1.39);
    return zone.barrier(a.x,eye,a.z,b.x-a.x,(b.y??a.y)+(b.crouch?.84:1.12)-eye,b.z-a.z,1)>.999;
  };
  return zone;
}
