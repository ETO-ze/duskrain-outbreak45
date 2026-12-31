// Static multilayer collision for Vega. Coordinates are metres, Y is up.
// Only the converter depends on the source engine. A column can have several
// distinct solid intervals, so bridges don't seal off lower corridors.
export function unpackBlock(raw){
  const view=new DataView(raw);
  const bytes=view.getUint32(0,true);
  if(bytes>1048576||bytes%4||bytes+4>raw.byteLength)throw Error('研究站数据头损坏');
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,bytes)));
  if(meta.ver!==1)throw Error('研究站数据版本不符');
  let offset=bytes+4;
  const read=(Type,n)=>{
    const v=new Type(raw,offset,n);offset+=v.byteLength;return v;
  };
  const finish=()=>{if(offset!==raw.byteLength)throw Error('研究站数据长度不符');};
  return {meta,read,finish};
}
export const hullRadius=.24, stepHeight=.47, stature=1.79;
export function readHull(raw){
  const {meta,read,finish}=unpackBlock(raw);
  const {width:w,depth:h,unit,step,markers,length}=meta;
  if(w!==1376||h!==1536||unit!==36||step!==4||length>6000000)throw Error('研究站网格不符');
  const counts=read(Uint8Array,w*h),spans=read(Uint16Array,2*length);
  finish();
  const places=markers.map(([id,x,y,z])=>({id,x:(x-1472)/unit,y:(z+128)/unit,z:-y/unit}));
  return {id:'vega',name:'Vega · 13 号科研站',...columnHull(w,h,unit/step,unit*4,counts,spans,places)};
}
// Packed height intervals work for both imported levels and generated geometry.
export function columnHull(w,h,k,sy,counts,spans,places,base=4){
  const offsets=new Uint32Array(w*h+1);
  for(let i=0;i<counts.length;i++)offsets[i+1]=offsets[i]+counts[i]*2;
  if(offsets[w*h]!==spans.length)throw Error('研究站碰撞数据不完整');
  const cell=(x,z)=>Math.floor(z*k+h/2)*w+Math.floor(x*k+w/2);
  const inside=(x,z)=>Math.abs(x)<w/(2*k)-.3&&Math.abs(z)<h/(2*k)-.3;
  const result={floor:0,ceiling:0};
  // The probe is between ankles and hips. Reject columns crossing this level.
  function surface(x,z,r,probe,out=result){
    let bottom=-1,top=1e6;
    const y=probe*sy;
    const cx=x*k+w/2,cz=z*k+h/2,radius=Math.max(0,r*k-.00005);
    const j0=Math.floor(cz-radius),j1=Math.floor(cz+radius);
    if(j0<0||j1>=h)return false;
    // Intersect the whole circular footprint with each occupied row. A
    // handful of perimeter probes can miss a thin diagonal wall or a post.
    for(let j=j0;j<=j1;j++){
      const gap=Math.max(j-cz,cz-j-1,0);
      const reach=gap?Math.sqrt(Math.max(0,radius*radius-gap*gap)):radius;
      const i0=Math.floor(cx-reach),i1=Math.floor(cx+reach);
      if(i0<0||i1>=w)return false;
      for(let col=i0;col<=i1;col++){
        const id=col+j*w;
        for(let i=offsets[id],end=offsets[id+1];i<end;i+=2){
          if(spans[i+1]<=y){bottom=Math.max(bottom,spans[i+1]);continue;}
          if(spans[i]<y)return false;
          top=Math.min(top,spans[i]);break;
        }
      }
    }
    out.floor=bottom/sy;out.ceiling=top/sy;return bottom>=0;
  }
  const {ground,allows,walk}=surfaceMovement(surface,inside,base,result);
  // Voxel traversal with continuous vertical ray intervals. Each solid is
  // tested at entry AND exit. Accepts both a unit direction and a segment.
  function barrier(x,y,z,dx,dy,dz,range,contact){
    let cx=x*k+w/2,cz=z*k+h/2,i=Math.floor(cx),j=Math.floor(cz);
    const sx=dx<0?-1:1,sz=dz<0?-1:1;
    const tx=dx?1/Math.abs(dx*k):Infinity,tz=dz?1/Math.abs(dz*k):Infinity;
    let ex=dx?(dx>0?i+1-cx:cx-i)*tx:Infinity,ez=dz?(dz>0?j+1-cz:cz-j)*tz:Infinity,t=0;
    y*=sy;dy*=sy;
    let nx=0,nz=0;
    while(t<range&&i>=0&&i<w&&j>=0&&j<h){
      const end=Math.min(ex,ez,range),idx=j*w+i;
      const first=y+dy*t,last=y+dy*end;
      const low=Math.min(first,last),high=Math.max(first,last);
      for(let m=offsets[idx],stop=offsets[idx+1];m<stop;m+=2){
        const a=spans[m],b=spans[m+1];
        if(a>high)break;
        if(b<low)continue;
        if(contact){
          contact.ny=first<a&&dy>0?-1:first>b&&dy<0?1:0;
          contact.nx=contact.ny?0:nx;contact.nz=contact.ny?0:nz;
        }
        if(first<a&&dy>0)return (a-y)/dy;
        if(first>b&&dy<0)return (b-y)/dy;
        return t;
      }
      t=end;
      if(ex<ez){i+=sx;ex+=tx;nx=-sx;nz=0;}else{j+=sz;ez+=tz;nz=-sz;nx=0;}
    }
    return Math.min(range,t);
  }
  function sight(a,b){
    const y=a.y+(a.crouch?1.07:1.39);
    return barrier(a.x,y,a.z,b.x-a.x,(b.y??a.y)+(b.crouch?.84:1.12)-y,b.z-a.z,1)>.999;
  }
  return {w,h,k,sy,places,offsets,spans,cell,surface,allows,ground,inside,walk,barrier,sight};
}

// The station's packed columns and imported convex volumes share exactly
// the same step height, crouching, head clearance and ledge behaviour.
export function surfaceMovement(surface,inside,base,result,profile=null){
  const radius=profile?.radius??hullRadius,stand=profile?.stand??stature,step=profile?.step??stepHeight;
  function ground(x,z,r=0,ref=base){
    return surface(x,z,r,ref+.12)?result.floor:-10;
  }
  function allows(x,z,y,r=radius,height=stand,stepUp=step){
    return inside(x,z)&&surface(x,z,r,y+stepUp)&&result.ceiling>=Math.max(result.floor,y)+height-.002;
  }
  // Gate tracks have a narrow groove. A normal stride bridges one such
  // seam; an open service trench is wider than this look-ahead.
  function lip(x,z,y){
    return allows(x,z,y)&&result.floor>=y-.5;
  }
  function walk(a,x,z){
    const height=a.crouch?(profile?.duck??1.34):stand;
    // No automatic stair assist in mid-air. Only cover distance already
    // travelled on the way down, including rapidly descending vent flights.
    const rise=a.grounded?step:profile?Math.max(.002,-a.vy/120+.001):Math.max(.065,-a.vy/110+.015);
    const here=a.y;
    // Resolve ceiling before moving sideways, so jump velocity cannot carry
    // the head through a thin deck while the player is sliding along it.
    if(a.vy>0&&surface(a.x,a.z,radius,here+.08)&&result.ceiling-a.y<height){
      a.y=result.ceiling-height;a.vy=0;
    }
    // Route following has inertia. Avoid sliding sideways off the lip of
    // a ramp into an unconnected service trench when aiming for the next
    // higher node. Players, knockback, jumps and directed drops remain free.
    const keepEdge=a.grounded&&a.plan?.point?.y>=here-step&&Math.abs(a.kx||0)+Math.abs(a.kz||0)<.3;
    if(x!==a.x){
      if(!allows(x,a.z,a.y,radius,height,rise))a.vx=0;
      else if(!keepEdge||result.floor>=here-.50||lip(x+Math.sign(x-a.x)*.082,a.z,here))a.x=x;
      else{a.vx=0;a.plan.time=0;}
    }
    if(z!==a.z){
      if(!allows(a.x,z,a.y,radius,height,rise))a.vz=0;
      else if(!keepEdge||result.floor>=here-.50||lip(a.x,z+Math.sign(z-a.z)*.082,here))a.z=z;
      else{a.vz=0;a.plan.time=0;}
    }
    if(!surface(a.x,a.z,radius,a.y+rise)){
      if(a.safe){a.x=a.safe.x;a.y=a.safe.y;a.z=a.safe.z;}
      a.vx=a.vy=a.vz=0;a.grounded=true;return;
    }
    const y=result.floor;
    if(a.y<=y+.001||a.grounded&&a.y-y<=step){
      a.y=y;a.grounded=true;a.vy=0;
      const s=a.safe??(a.safe={});s.x=a.x;s.y=y;s.z=a.z;
    }else a.grounded=false;
  }
  return {ground,allows,walk};
}
