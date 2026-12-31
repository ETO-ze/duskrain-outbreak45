import * as T from 'three';

export function texture(w,h,draw,repeat=1){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const t=new T.CanvasTexture(c);
  t.colorSpace=T.SRGBColorSpace;
  if(repeat!==1){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(repeat,repeat);}
  t.anisotropy=4;
  return t;
}
export function plane(scene,w,h,map,x,y,z,angle=0,options={}){
  const material=options.lit?new T.MeshLambertMaterial({map}):new T.MeshBasicMaterial({map,transparent:!!options.alpha,depthWrite:!options.alpha});
  const obj=new T.Mesh(new T.PlaneGeometry(w,h),material);
  obj.position.set(x,y,z);obj.rotation.y=angle;
  obj.receiveShadow=true;scene.add(obj);
  return obj;
}
const temp=new T.Object3D(),rgb=new T.Color();
export function builder(root,animated=false){
  const groups=new Map();
  const local=new T.Matrix4();
  let active=false;
  function at(x,y,z,angle,k=1){
    temp.position.set(x,y,z);temp.rotation.set(0,angle,0);temp.scale.setScalar(k);
    temp.updateMatrix();local.copy(temp.matrix);active=true;
  }
  function place(kind,c,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    temp.position.set(x,y,z);temp.rotation.set(rx,ry,rz,'YXZ');temp.scale.set(w,h,d);
    temp.updateMatrix();
    if(active)temp.matrix.premultiply(local);
    if(!groups.has(kind))groups.set(kind,{list:[],count:0});
    const group=groups.get(kind);
    if(!group.mesh)group.list.push([temp.matrix.clone(),c]);
    else{
      if(group.count>=group.mesh.instanceMatrix.count)throw Error('Exceeded '+kind+' instance budget');
      group.mesh.setMatrixAt(group.count,temp.matrix);
      group.mesh.setColorAt(group.count++,rgb.set(c));
    }
  }
  function commit(){
    for(const [kind,g] of groups){
      if(!g.mesh){
        const geo=kind==='round'?new T.SphereGeometry(.5,10,7):
          kind==='cap'?new T.CapsuleGeometry(.5,1,3,8).scale(1,.5,1):
          kind==='tube'?new T.CylinderGeometry(.5,.5,1,10):
          kind==='taper'?new T.CylinderGeometry(.5,.39,1,8):
          new T.BoxGeometry();
        const material=kind==='light'?new T.MeshBasicMaterial():new T.MeshLambertMaterial({flatShading:kind==='taper'});
        const mesh=new T.InstancedMesh(geo,material,animated?Math.max(16*54,g.list.length):g.list.length);
        if(animated){
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;
        }
        mesh.receiveShadow=mesh.castShadow=kind!=='light';
        for(const [m,c] of g.list){
          mesh.setMatrixAt(g.count,m);mesh.setColorAt(g.count++,rgb.set(c));
        }
        g.list=[];g.mesh=mesh;root.add(mesh);
      }
      g.mesh.count=g.count;
      g.mesh.instanceMatrix.needsUpdate=true;
      if(g.mesh.instanceColor)g.mesh.instanceColor.needsUpdate=true;
      g.count=0;
    }
  }
  return {at,global:()=>{active=false;},commit,place,
    box:(...args)=>place('box',...args),glow:(...args)=>place('light',...args),
    tube:(...args)=>place('tube',...args),round:(...args)=>place('round',...args),
    taper:(...args)=>place('taper',...args),cap:(...args)=>place('cap',...args)};
}

export function releaseScene(...scenes){
  const stuff=new Set();
  for(const scene of scenes)scene.traverse(node=>{
    if(node.isInstancedMesh)stuff.add(node);
    if(node.geometry)stuff.add(node.geometry);
    for(const m of !node.material?[]:[node.material].flat()){
      stuff.add(m);if(m.map)stuff.add(m.map);
    }
  });
  for(const item of stuff)item.dispose();
}
export function seed(n){
  return ()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296);
}
