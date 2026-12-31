// A fine, upright character hull is appropriate for climbing stairs. Thin
// bars, spaces between rails and the angled edges of crates need the actual
// rendered triangles for shots. Reuse the immutable render buffers, indexing
// them in small 3-D cells once. Queries allocate nothing, including bot LOS.
export function stationObstacles(ix,pos,layers,height=14){
  const width=96,depth=96,plane=width*depth;
  const count=plane*height,scale=.5;
  const heads=new Uint32Array(count+1),mask=new Uint8Array(ix.length/3);
  const stamps=new Uint32Array(mask.length);
  let time=0;
  // Layer indices in the 128-layer Vega 1.5 atlas. Water, holograms, leaves,
  // projected signs and road paint carry no physical volume. Grating is
  // penetrable by bullets but catches a grenade.
  const materials=new Uint8Array(128).fill(3);
  for(const i of [82,83,84,86,89,90,92,93,94,95,96,97,98,99,100,102,103,104,105,106,107,126,127])materials[i]=0;
  for(const i of [81,85])materials[i]=2;
  for(let t=0;t<mask.length;t++){
    const a=ix[t*3],b=ix[t*3+1],c=ix[t*3+2];
    if(a>=pos.length/3||b>=pos.length/3||c>=pos.length/3)throw Error('科研站表面索引损坏');
    mask[t]=layers?materials[layers[2*a]]:3;
  }
  let refs,cursor;
  function bin(fill){
    for(let t=0;t<mask.length;t++){
      if(!mask[t])continue;
      const a=ix[t*3]*3,b=ix[t*3+1]*3,c=ix[t*3+2]*3;
      const i0=Math.max(0,Math.floor(Math.min(pos[a],pos[b],pos[c])*scale+48-.00001));
      const i1=Math.min(width-1,Math.floor(Math.max(pos[a],pos[b],pos[c])*scale+48+.00001));
      const j0=Math.max(0,Math.floor(Math.min(pos[a+2],pos[b+2],pos[c+2])*scale+48-.00001));
      const j1=Math.min(depth-1,Math.floor(Math.max(pos[a+2],pos[b+2],pos[c+2])*scale+48+.00001));
      const k0=Math.max(0,Math.floor(Math.min(pos[a+1],pos[b+1],pos[c+1])*scale+2-.00001));
      const k1=Math.min(height-1,Math.floor(Math.max(pos[a+1],pos[b+1],pos[c+1])*scale+2+.00001));
      for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++){
        const base=k*plane+j*width;
        for(let i=i0;i<=i1;i++){
          if(fill)refs[cursor[base+i]++]=t;
          else heads[base+i+1]++;
        }
      }
    }
  }
  bin(false);
  for(let i=1;i<=count;i++)heads[i]+=heads[i-1];
  if(heads[count]>8000000)throw Error('科研站几何数据异常');
  refs=new Uint32Array(heads[count]);cursor=heads.slice();bin(true);cursor=null;
  // Accept unit rays (range in metres) or an entire segment (range=1).
  // Leave hit data untouched when the whole segment is clear.
  return function barrier(x,y,z,dx,dy,dz,range,contact,flags=1){
    const cx=x*scale+48,cz=z*scale+48,cy=y*scale+2;
    let i=Math.floor(cx),j=Math.floor(cz),k=Math.floor(cy);
    const sx=dx<0?-1:1,sy=dy<0?-1:1,sz=dz<0?-1:1;
    const tx=dx?1/Math.abs(dx*scale):Infinity,tz=dz?1/Math.abs(dz*scale):Infinity,ty=dy?1/Math.abs(dy*scale):Infinity;
    let ex=dx?(dx>0?i+1-cx:cx-i)*tx:Infinity,ez=dz?(dz>0?j+1-cz:cz-j)*tz:Infinity;
    let ey=dy?(dy>0?k+1-cy:cy-k)*ty:Infinity;
    if(++time===4294967296){stamps.fill(0);time=1;}
    let best=range;
    while(i>=0&&i<width&&j>=0&&j<depth&&k>=0&&k<height){
      const id=i+j*width+k*plane;
      for(let m=heads[id],end=heads[id+1];m<end;m++){
        const t=refs[m];
        if(stamps[t]===time||!(mask[t]&flags))continue;
        stamps[t]=time;
        const a=ix[t*3]*3,b=ix[t*3+1]*3,c=ix[t*3+2]*3;
        // Double-sided Möller–Trumbore, with a shared-edge tolerance.
        const ax=pos[a],ay=pos[a+1],az=pos[a+2];
        const ux=pos[b]-ax,uy=pos[b+1]-ay,uz=pos[b+2]-az;
        const vx=pos[c]-ax,vy=pos[c+1]-ay,vz=pos[c+2]-az;
        const hx=dy*vz-dz*vy,hy=dz*vx-dx*vz,hz=dx*vy-dy*vx;
        const det=ux*hx+uy*hy+uz*hz;
        if(Math.abs(det)<1e-10)continue;
        const rx=x-ax,ry=y-ay,rz=z-az;
        const u=(rx*hx+ry*hy+rz*hz)/det;
        if(u< -1e-6||u>1.000001)continue;
        const qx=ry*uz-rz*uy,qy=rz*ux-rx*uz,qz=rx*uy-ry*ux;
        const v=(dx*qx+dy*qy+dz*qz)/det;
        if(v< -1e-6||u+v>1.000001)continue;
        const d=(vx*qx+vy*qy+vz*qz)/det;
        if(d<.00001||d>=best)continue;
        best=d;
        if(contact){
          const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
          const f=(det>0?1:-1)/Math.hypot(nx,ny,nz);
          contact.nx=nx*f;contact.ny=ny*f;contact.nz=nz*f;
          contact.layer=layers?.[2*ix[t*3]]??0;
        }
      }
      if(best<=Math.min(ex,ey,ez))break;
      if(ey<=ex&&ey<=ez){k+=sy;ey+=ty;}
      else if(ex<ez){i+=sx;ex+=tx;}
      else{j+=sz;ez+=tz;}
    }
    return best;
  };
}
export function attachSurfaces(zone,world){
  const barrier=stationObstacles(world.ix,world.attrs.position.array,world.attrs.layers.array);
  const structural=zone.barrier,wall={};
  zone.barrier=barrier;
  // Some BSP boundaries (sky and backs of caulk brushes) have no paint.
  // Only use the structural hull where a throw would cross a thick, unmeshed
  // wall. It must never replace the exact normals of a visible obstacle.
  zone.sweep=(x,y,z,dx,dy,dz,range,contact,flags=2)=>{
    const hit=barrier(x,y,z,dx,dy,dz,range,contact,flags);
    if(hit<range)return hit;
    const edge=structural(x,y,z,dx,dy,dz,range,wall);
    if(edge<=0||edge>=range)return range;
    const ahead=edge+.155/Math.hypot(dx,dy,dz);
    if(zone.surface(x+ahead*dx,z+ahead*dz,0,y+ahead*dy)||
        barrier(x,y,z,dx,dy,dz,ahead,undefined,flags)<ahead)return range;
    if(contact)Object.assign(contact,wall);
    return edge;
  };
  zone.sight=(a,b)=>{
    const y=a.y+(a.crouch?1.07:1.39);
    return barrier(a.x,y,a.z,b.x-a.x,(b.y??a.y)+(b.crouch?.84:1.12)-y,b.z-a.z,1)>.999;
  };
  return zone;
}
