import * as T from 'three';
import {joinery} from './park-joinery.mjs';
import {wrappers} from './park-relief.mjs';

// Map an authored point on a tiling panel back to each occurrence on the
// BSP surface. Centre, axes and scale all follow the original UV chart.
// This is done once on load, never on a per-frame path.
export function anchors(mesh,u0,v0,du,emit){
  if(!mesh)return;
  const {index,attributes:{position,uv}}=mesh.geometry;
  const seen=new Set(),pos=i=>new T.Vector3().fromBufferAttribute(position,i);
  for(let i=0;i<index.count;i+=3){
    const j=index.getX(i),k=index.getX(i+1),l=index.getX(i+2);
    const u=uv.getX(j),v=uv.getY(j),a=uv.getX(k)-u,b=uv.getY(k)-v,c=uv.getX(l)-u,d=uv.getY(l)-v;
    const det=a*d-b*c;
    if(Math.abs(det)<1e-8)continue;
    const lowX=u+Math.min(0,a,c),highX=u+Math.max(0,a,c),lowY=v+Math.min(0,b,d),highY=v+Math.max(0,b,d);
    const p=pos(j),q=pos(k).sub(p),r=pos(l).sub(p);
    const normal=new T.Vector3().crossVectors(q,r).normalize();
    const tangent=q.clone().multiplyScalar(d/det).addScaledVector(r,-b/det);
    const vertical=q.clone().multiplyScalar(-c/det).addScaledVector(r,a/det);
    for(let x=u0+Math.ceil((lowX-u0)/du)*du;x<=highX+.00001;x+=du)
      for(let y=v0+Math.ceil(lowY-v0);y<=highY+.00001;y++){
        const s=((x-u)*d-(y-v)*c)/det,t=(-(x-u)*b+(y-v)*a)/det;
        if(s<-.0001||t<-.0001||s+t>1.0001)continue;
        const centre=p.clone().addScaledVector(q,s).addScaledVector(r,t);
        const key=centre.toArray().map(z=>Math.round(z*250)).join('/');
        if(seen.has(key))continue;
        seen.add(key);emit(centre,normal,tangent,vertical,x,y);
      }
  }
}
function garlands(room,clock){
  const points=[],colours=[],sizes=[],phase=[];
  function add(p,r,c){
    points.push(...p.toArray());sizes.push(r);colours.push(...c);
    phase.push(p.y*.85+p.x*.3+p.z*.43);
  }
  // Lens glows are pinned to the centres of the painted bulbs. They share
  // one depth-tested point batch and never shine through another surface.
  const warm=[1,.65,.25],ice=[.19,.75,1],ruby=[1,.13,.06];
  for(const [name,u,v,n] of [['c_mdky_sn1',.013,.095,33],['c_mdky_tf',.022,.421,24],['c_xz_zz',.012,.26,37]]){
    anchors(room.getObjectByName(name),u,v,1/n,(p,normal,axis,_,x)=>{
      if(Math.abs(normal.y)>.68||axis.length()/n<.06)return;
      add(p.addScaledVector(normal,.023),Math.min(.42,axis.length()/n*2.28),[ice,ruby,warm][Math.abs(Math.round(x*n))%3]);
    });
  }
  const fir=room.getObjectByName('shengdanshu');
  if(fir){
    const ray=new T.Raycaster(),inv=room.matrixWorld.clone().invert();
    if(!fir.geometry.boundingBox)fir.geometry.computeBoundingBox();
    const bounds=fir.geometry.boundingBox,h=bounds.max.y-bounds.min.y;
    const mid=bounds.getCenter(new T.Vector3());
    for(let i=0;i<320;i++){
      const t=1.-Math.sqrt(1.-i/320),a=t*49.8;
      const dir=new T.Vector3(Math.cos(a),0,Math.sin(a));
      const p=mid.clone().addScaledVector(dir,6);
      p.y=bounds.min.y+h*(.028+.84*t+.013*Math.sin(a*4));
      ray.set(p.applyMatrix4(room.matrixWorld),dir.clone().negate());
      const hit=ray.intersectObject(fir,false)[0];
      if(!hit)continue;
      add(hit.point.applyMatrix4(inv).addScaledVector(dir,.04),i%4?.51:.74,[warm,warm,ruby,warm,ice][i%5]);
    }
    mid.y=bounds.max.y-.55;
    add(mid,2.72,[1,.55,.086]);
  }
  const geometry=new T.BufferGeometry();
  for(const [k,a,n] of [['position',points,3],['glow',colours,3],['diameter',sizes,1],['phase',phase,1]])
    geometry.setAttribute(k,new T.Float32BufferAttribute(a,n));
  const pixels={value:720};
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{clock,pixels},
    vertexShader:`uniform float pixels,clock; attribute vec3 glow; attribute float phase,diameter; varying vec3 light;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        float d=diameter*pixels*projectionMatrix[1][1]*.5/max(.15,-v.z);
        gl_PointSize=clamp(d,2.,92.);
        light=glow*(.82+.18*sin(clock*1.75+phase))*smoothstep(.8,2.4,d)*smoothstep(.45,1.1,-v.z);
      }`,
    fragmentShader:`varying vec3 light;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float r=dot(q,q);
        float halo=.68*exp(-55.*r)+.36*exp(-6.9*r)+.055*max(0.,1.-r);
        gl_FragColor=vec4(light,halo);
      }`});
  const lights=new T.Points(geometry,material);
  lights.onBeforeRender=renderer=>{pixels.value=renderer.domElement.height;};
  return lights;
}

function gears(room,clock){
  const face=room.getObjectByName('c_fd_q12');
  if(!face)return;
  const rotors=[];
  anchors(face,.544,.461,1,(p,n,x,y)=>{
    if(Math.abs(n.y)>.45||x.length()<1.1||y.length()<1.1)return;
    const origin=p.addScaledVector(n,.012);
    rotors.push(new T.Matrix4().makeBasis(x,y,n).setPosition(origin));
  });
  if(!rotors.length)return;
  // Model each tooth, including its bevel. The rotating brass face uses
  // the uploaded clockwork texture, with its own moving specular highlight.
  const pos=[],indices=[],shades=[],uv=[];
  const teeth=26,count=teeth*4;
  const add=(x,y,z,s)=>{
    pos.push(x,y,z);uv.push(.544+x,.461+y);shades.push(s);
  };
  add(0,0,.064,1);
  for(let i=0;i<count;i++){
    const a=(i+.012)*Math.PI*2/count,dx=Math.cos(a),dy=Math.sin(a);
    const r=i%4<2?.244:.199;
    for(const [radius,z,s] of [[.084,.064,1.12],[.09,.046,.78],[r-.005,.046,1],[r,.035,1.57],[r,-.007,.52]])
      add(dx*radius,dy*radius,z,s);
  }
  for(let i=0;i<count;i++){
    const a=1+i*5,b=1+(i+1)%count*5;
    indices.push(0,a,b);
    for(let t=0;t<4;t++)indices.push(a+t,b+t,a+t+1,b+t,b+t+1,a+t+1);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('shade',new T.Float32BufferAttribute(shades,1));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);
  const mat=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{clock,metal:face.material.uniforms.albedo},
    vertexShader:`uniform float clock;attribute float shade; varying vec2 tc; varying float light;
      void main(){
        float a=clock*.143*sign(instanceMatrix[0].x+instanceMatrix[0].z);
        float c=cos(a),s=sin(a);
        vec2 xy=mat2(c,s,-s,c)*position.xy;
        vec4 p=modelViewMatrix*instanceMatrix*vec4(xy,position.z,1.);
        tc=uv;
        light=shade*(1.+.32*pow(max(0.,dot(normalize(xy+vec2(.00001)),vec2(.6,-.8))),6.));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`uniform sampler2D metal; varying vec2 tc; varying float light;
      void main(){gl_FragColor=vec4(texture2D(metal,tc).rgb*vec3(1.17,1.08,.98)*light,1.);}`});
  const all=new T.InstancedMesh(geo,mat,rotors.length);
  rotors.forEach((m,i)=>all.setMatrixAt(i,m));
  all.computeBoundingSphere();
  return all;
}

// Call after building the authoritative shot mesh. These small cosmetic
// parts move in front of solid backing panels, never across openings.
export function ornaments(room,wind){
  const clock={value:0};
  const detail=wind?gears(room,clock):garlands(room,clock);
  if(!detail)return;
  detail.name=wind?'clockwork':'festoon';
  const work=joinery(room,wind,clock,anchors);
  const gifts=!wind?wrappers(room.getObjectByName('c_mdky1_db')):null;
  room.add(detail);if(work)room.add(work);
  return {
    count:wind?detail.count:detail.geometry.attributes.position.count,
    parts:work?.userData.parts,
    quality(q){detail.visible=q==='high';if(work)work.visible=detail.visible;gifts?.quality(detail.visible);},
    draw(seconds){clock.value=seconds;},
    dispose(){
      detail.removeFromParent();
      gifts?.dispose();
      detail.geometry.dispose();detail.material.dispose();detail.dispose?.();
      if(work){work.removeFromParent();work.geometry.dispose();work.material.dispose();}
    }
  };
}
