import * as T from 'three';

// Subdivide just the ribbon panels, using the two printed knots in the
// supplied UV atlas. Original positions, UV sets and collision buffers stay
// shared for every other surface. All offsets taper to zero at the seams.
function height(u,v){
  const x=Math.abs(u-(u<.524?.402:.642))/.116;
  const y=(v-.641)/.116;
  const sat=t=>Math.max(0,Math.min(t,1));
  const mask=sat(7*(1-Math.max(x,Math.abs(y))));
  const roll=Math.hypot((x-.51)*1.94,y/(.205+.61*x));
  const loop=sat(1-roll**2);
  const fold=Math.cos(y*22+x*7);
  const center=sat(1-Math.hypot(x/.212,y/.283)**2);
  const tail=sat(1-((x-.57*y-.057)/.244)**2)*sat(6*y);
  return mask*Math.max(loop*(.046+.008*fold),center*.058,tail*.018);
}

export function wrappers(mesh){
  if(!mesh)return;
  const original=mesh.geometry;
  let folded;
  function make(){
    const {index,attributes:{position,normal,uv,uv1}}=original;
    const p=Array.from(position.array),n=Array.from(normal.array),s=Array.from(uv.array),t=Array.from(uv1.array);
    const faces=[];
    let panels=0;
    for(let k=0;k<index.count;k+=3){
      const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2);
      const low=Math.min(s[a*2],s[b*2],s[c*2]),high=Math.max(s[a*2],s[b*2],s[c*2]);
      const top=Math.min(s[a*2+1],s[b*2+1],s[c*2+1]),bottom=Math.max(s[a*2+1],s[b*2+1],s[c*2+1]);
      const U=Math.floor((low+high)/2),V=Math.floor((top+bottom)/2);
      if(low-U<.273||high-U>.771||top-V<.51||bottom-V>.776||
         bottom-top<.02||high-low<.02||Math.abs(normal.getY(a))>.35){
        faces.push(a,b,c);continue;
      }
      const ax=normal.getX(a),ay=normal.getY(a),az=normal.getZ(a);
      const steps=16;
      let previous;
      for(let i=0;i<=steps;i++){
        const row=[];
        for(let j=0;j<=steps-i;j++){
          const mix=(arr,f,q)=>((steps-i-j)*arr[f*a+q]+i*arr[f*b+q]+j*arr[f*c+q])/steps;
          const u=mix(s,2,0),v=mix(s,2,1),h=height(u-U,v-V);
          const at=p.length/3;
          p.push(mix(p,3,0)+h*ax,mix(p,3,1)+h*ay,mix(p,3,2)+h*az);
          n.push(ax,ay,az);s.push(u,v);t.push(mix(t,2,0),mix(t,2,1));row.push(at);
          if(previous){
            faces.push(previous[j],at,previous[j+1]);
            if(j)faces.push(previous[j],row[j-1],at);
          }
        }
        previous=row;
      }
      panels++;
    }
    const g=new T.BufferGeometry();
    for(const [k,values,size] of [['position',p,3],['normal',n,3],['uv',s,2],['uv1',t,2]])
      g.setAttribute(k,new T.Float32BufferAttribute(values,size));
    g.setIndex(faces);g.computeVertexNormals();
    // Original hard edges have split normals, including those on the
    // folded canopy. Do not smooth a neighbouring painted prop.
    g.attributes.normal.array.set(normal.array);
    g.userData.sculptedTriangles=panels;
    return g;
  }
  return {quality(high){
    mesh.geometry=high?(folded??=make()):original;
  },dispose(){mesh.geometry=original;folded?.dispose();folded=null;}};
}
