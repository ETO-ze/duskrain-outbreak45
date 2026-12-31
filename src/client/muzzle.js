import * as THREE from 'three';

const axis=new THREE.Vector3(0,0,1),v=new THREE.Vector3();
const cache=new WeakMap();
export const suppressed=id=>id==='m4a1'||id==='usp'||id==='mp5sd';

// Exported gun meshes face +Z before being attached to the hands. Bounds
// from an optic, magazine or stock say little about bore height. Measure the
// front ring in the bind pose and save it in the animated weapon bone space.
export function muzzleMount(root){
  const bone=root.getObjectByName('weapon')||root;
  let key;
  root.traverse(o=>{if(!key&&o.isMesh&&o.geometry.attributes.position)key=o.geometry;});
  const hit=key&&cache.get(key);
  if(hit&&bone!==root&&hit.name===bone.name)return {bone,point:hit.point,rotation:hit.rotation};
  root.updateWorldMatrix(true,true);
  const matrix=new THREE.Matrix4().copy(root.matrixWorld).invert();
  const rel=new THREE.Matrix4(),tip=new THREE.Box3();
  let front=-Infinity;
  const parts=[];
  root.traverse(obj=>{
    if(!obj.isMesh||!obj.geometry.attributes.position)return;
    const pos=obj.geometry.attributes.position;
    rel.multiplyMatrices(matrix,obj.matrixWorld);
    parts.push([pos,rel.clone()]);
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(rel);front=Math.max(front,v.z);
    }
  });
  for(const [pos,local] of parts)for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).applyMatrix4(local);
    if(v.z>front-.004)tip.expandByPoint(v);
  }
  const point=tip.getCenter(new THREE.Vector3());
  point.z=Number.isFinite(front)?front+.006:.2;
  const inv=new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(root.matrixWorld);
  const rotation=new THREE.Quaternion().setFromUnitVectors(axis,v.copy(axis).transformDirection(inv));
  point.applyMatrix4(inv);
  if(key&&bone!==root)cache.set(key,{point,rotation,name:bone.name});
  return {point,bone,rotation};
}

// Three crossed jets and an axial blossom, in one draw. Their profile
// changes for each round and collapses before the bolt animation finishes.
export function muzzleFlash(mount){
  const geometry=new THREE.BufferGeometry();
  const pos=[],coord=[],index=[];
  for(let n=0;n<4;n++){
    const c=Math.cos(n*Math.PI/3),s=Math.sin(n*Math.PI/3),i=n*4;
    for(const z of [0,1])for(const u of [-1,1]){
      if(n===3)pos.push(.49*u,.49*(z*2-1),.085);
      else pos.push(.32*c*u,.32*s*u,z);
      coord.push(u,z,n);
    }
    index.push(i,i+1,i+2,i+2,i+1,i+3);
  }
  geometry.setIndex(index);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('jet',new THREE.Float32BufferAttribute(coord,3));
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{heat:{value:0},phase:{value:0}},
    vertexShader:`attribute vec3 jet;
      varying vec3 plumeUV;
      uniform float phase;
      void main(){
        plumeUV=jet;
        vec3 p=position;
        if(jet.z<2.5)p.z*=.76+.24*cos(phase*2.7+jet.z*2.1);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`uniform float heat,phase;
      varying vec3 plumeUV;
      void main(){
        vec2 uv=plumeUV.xy;
        float a;
        if(plumeUV.z>2.5){
          vec2 q=vec2(uv.x,uv.y*2.-1.);
          float r=length(q),ang=atan(q.y,q.x);
          float petals=pow(max(0.,cos(5.*ang+phase)),5.);
          a=exp(-9.*r*r)+petals*.58*max(0.,1.-r)*smoothstep(0.,.16,r);
        }else{
          float t=uv.y,f=phase+plumeUV.z*5.;
          float wav=.12*sin(uv.y*15.+f)*sin(uv.y*6.+f*.5);
          float width=(.13+.37*smoothstep(0.,.18,t))*(1.-t)+.014;
          float x=abs(uv.x+wav*t);
          a=(1.-smoothstep(.01,width,x))*(1.-t*t)*smoothstep(0.,.04,t);
          a+=.32*(1.-smoothstep(.0,width*.46,abs(x-t*.93)))*(1.-t);
        }
        vec3 color=mix(vec3(1.,.135,.008),vec3(1.,.91,.53),smoothstep(.20,.93,a));
        gl_FragColor=vec4(color,a*heat);
        #include <colorspace_fragment>
      }`
  });
  material.forceSinglePass=true;
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.copy(mount.point);mesh.quaternion.copy(mount.rotation);
  mesh.visible=false;mesh.frustumCulled=false;mount.bone.add(mesh);return mesh;
}

export function fireLength(weapon){
  if(suppressed(weapon.id)||weapon.slot>2)return 0;
  if(weapon.zoomStyle==='scope')return .34;
  if(weapon.pellets>1)return .28;
  if(weapon.slot===2)return weapon.damage>45?.22:.125;
  return weapon.category==='mid'?.16:.226;
}

export function applyMuzzleFrame(item,heat,sequence,weapon,high){
  const length=fireLength(weapon),mesh=item.flash;
  mesh.visible=length>0&&heat>0;
  item.light.intensity=mesh.visible&&high?heat*(length*3.65):0;
  if(!mesh.visible)return;
  const phase=sequence*2.39996,volume=length*(.66+.32*heat+.13*Math.cos(phase*1.9));
  mesh.material.uniforms.heat.value=heat;
  mesh.material.uniforms.phase.value=phase;
  mesh.scale.set(volume,volume,volume*(.78+.22*heat));
}

export function toWorldAim(viewCam,worldCam,target){
  viewCam.worldToLocal(target);
  // Match the gun and world cameras in screen space even at different FOVs.
  const a=viewCam.projectionMatrix.elements,b=worldCam.projectionMatrix.elements;
  if(a[0]&&b[0]){target.x*=a[0]/b[0];target.y*=a[5]/b[5];}
  return worldCam.localToWorld(target);
}
