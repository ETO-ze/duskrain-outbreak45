import * as T from 'three';
import {appearance} from './classic-cast.mjs';
import {heroRules} from './ultimate.mjs';
import {claw} from './claw-strike.mjs';

// A claw or weapon can rotate through a large arc. Re-aim the forearm
// towards a camera-side elbow, blending only at the wrist. Reuse buffers.
export function sleeve(geometry,wrist,axis,vertices){
  const {position,normal}=geometry.attributes,rest=position.array.slice(),directions=normal.array.slice();
  position.setUsage(T.DynamicDrawUsage);normal.setUsage(T.DynamicDrawUsage);
  const v=new T.Vector3(),n=new T.Vector3(),toward=new T.Vector3(),q=new T.Quaternion(),turn=new T.Quaternion();
  const inv=new T.Matrix4();
  const skin=Array.from(vertices??{length:position.count},(id,index)=>{
    const i=id??index;
    const d=v.fromArray(rest,i*3).sub(wrist).dot(axis);
    return {i,w:T.MathUtils.smoothstep(d,-.015,.063),d};
  }).filter(a=>a.w>0);
  const reach=skin.reduce((m,s)=>Math.max(m,s.d),.15);
  return (mesh,elbow)=>{
    // The view rig is parented to the hand camera, in camera coordinates.
    mesh.updateMatrix();inv.multiplyMatrices(mesh.parent.matrix,mesh.matrix).invert();
    toward.copy(elbow).applyMatrix4(inv).sub(wrist);
    const extra=T.MathUtils.clamp(toward.length()/reach-1,0,1.52);
    q.setFromUnitVectors(axis,toward.normalize());
    for(const {i,d,w} of skin){
      const rotation=w===1?q:turn.identity().slerp(q,w);
      v.fromArray(rest,i*3).sub(wrist).addScaledVector(axis,extra*Math.max(0,d)*w).applyQuaternion(rotation).add(wrist);
      n.fromArray(directions,i*3).applyQuaternion(rotation);
      position.setXYZ(i,v.x,v.y,v.z);normal.setXYZ(i,n.x,n.y,n.z);
    }
    position.needsUpdate=normal.needsUpdate=true;
  };
}

class MissingLimb extends Error {}

// Use only hand and forearm triangles. The original UVs, seams, normals and
// material groups are retained. Each bind pose has its own wrist basis.
export function forearm(source,side){
  const {geo,joints,maps}=source;
  const prefix=side+'_',sign=side==='R'?1:-1;
  // The left side of the twine rig is a five-link tendril. The Hand
  // and Forearm markers are empty export helpers. Bone06/07 are on the head.
  const tendril=source.name==='twine'&&side==='L';
  const wristIndex=joints.findIndex(j=>j[0]===(tendril?'Bone03':prefix+'Hand'));
  if(wristIndex<0)throw new MissingLimb('角色缺少手腕 '+source.name+' '+side);
  const absolute=i=>{
    const v=new T.Vector3();
    for(let steps=0;i>=0&&steps<joints.length;steps++){
      const [,parent,x,y,z]=joints[i];v.x+=x;v.y+=y;v.z+=z;i=parent;
    }
    return v;
  };
  const wrist=absolute(wristIndex);
  const elbow=tendril?joints.findIndex(j=>j[0]==='Bone01'):joints[wristIndex][1];
  const z=absolute(elbow).sub(wrist);
  const length=z.length();
  if(elbow<0||!(length>.005))throw new MissingLimb('角色手臂骨骼无效 '+source.name+' '+side);
  z.normalize();
  const thumb=joints.findIndex(j=>j[0]===(tendril?'Bone05':prefix+'Finger0'));
  const x=thumb<0?new T.Vector3(1,0,0):absolute(thumb).sub(wrist).multiplyScalar(-sign);
  x.addScaledVector(z,-x.dot(z)).normalize();
  const y=new T.Vector3().crossVectors(z,x).normalize();
  const basis=new T.Matrix4().makeBasis(x,y,z).setPosition(wrist).invert();
  const {position,normal,uv,skinIndex,skinWeight}=geo.attributes;
  const member=joints.map(([name])=>tendril?/^Bone0[1-5]$/.test(name):name.startsWith(prefix)&&/_(?:Forearm|Hand|Finger|Wrist|Claw)/.test(name));
  const keep=new Uint8Array(position.count),vertices=new Map();
  for(let i=0;i<keep.length;i++){
    let weight=0;
    for(let k=4*i;k<4*i+4;k++)if(member[skinIndex.array[k]])weight+=skinWeight.array[k];
    keep[i]=+(weight>.37);
  }
  const meshGeo=new T.BufferGeometry(),indices=[],index=geo.index.array;
  for(const {start,count,materialIndex} of geo.groups){
    const offset=indices.length;
    for(let k=start;k<start+count;k+=3){
      if(!keep[index[k]]||!keep[index[k+1]]||!keep[index[k+2]])continue;
      for(let l=0;l<3;l++){
        const i=index[k+l];
        if(!vertices.has(i))vertices.set(i,vertices.size);
        indices.push(vertices.get(i));
      }
    }
    if(indices.length>offset)meshGeo.addGroup(offset,indices.length-offset,materialIndex);
  }
  if(!indices.length)throw new MissingLimb('角色手部数据不足 '+source.name+' '+side);
  for(const [name,attr] of Object.entries({position,normal,uv})){
    const n=attr.itemSize,a=new Float32Array(vertices.size*n);
    for(const [i,dest] of vertices)a.set(attr.array.subarray(i*n,i*n+n),dest*n);
    meshGeo.setAttribute(name,new T.BufferAttribute(a,n));
  }
  meshGeo.setIndex(indices);meshGeo.applyMatrix4(basis);
  const scale=T.MathUtils.clamp(.284/length,.47,1.2);
  meshGeo.scale(scale,scale,scale);
  const materials=maps.map(map=>new T.MeshStandardMaterial({map,roughness:.73,metalness:.045,
    side:T.DoubleSide,alphaTest:.28,emissiveMap:map,emissive:0x363636}));
  const mesh=new T.Mesh(meshGeo,materials);mesh.frustumCulled=false;
  return {mesh,sign,dispose(){
    mesh.removeFromParent();meshGeo.dispose();
    for(const m of materials)m.dispose();
  }};
}

export function classicHands(camera,hive){
  const group=new T.Group();camera.add(group);
  const elbow=new T.Vector3();
  let hands=[],active='';
  function release(){for(const h of hands)h.dispose();hands=[];active='';}
  function prepare(id,a={}){
    const key=appearance(id,a);
    if(active===key)return;
    const next=[];
    try{
      for(const side of ['L','R']){
        // A future asymmetric rig may genuinely lack a limb. Never abort
        // round setup or discard the working arm because one side is absent.
        let h;
        try{h=forearm(hive.library.get(key),side);}
        catch(error){
          if(!(error instanceof MissingLimb))throw error;
          console.warn(error.message);
          continue;
        }
        next.push(h);
        const geo=h.mesh.geometry;
        h.bend=sleeve(geo,new T.Vector3(),new T.Vector3(0,0,1));
      }
    }catch(error){
      for(const hand of next)hand.dispose();
      throw error;
    }
    release();active=key;hands=next;
    for(const h of hands)group.add(h.mesh);
    group.visible=false;
  }
  function render(p,t,count){
    if(!p.infected||p.respawning){group.visible=false;return;}
    prepare(p.strain,p);group.visible=true;
    const stride=Math.min(1,Math.hypot(p.vx,p.vz)/5),phase=t*11.5;
    const sway=Math.sin(phase)*stride,breath=Math.cos(t*2.41);
    const narrow=1-T.MathUtils.smoothstep(camera.aspect,.47,1.12);
    const wide=Math.min(1.52,Math.max(.628,camera.aspect/1.18));
    const arcScale=1-.64*narrow;
    const shield=p.guard>0?1:0,cast=Math.min(1,(p.castFx||0)*3);
    const focus=p.ray?1-p.ray/heroRules.ray:0;
    const winding=p.heavyWind?1-p.heavyWind/claw.wind:0;
    const follow=p.heavySwing?1-p.heavySwing/claw.swing:0;
    // Pull both forearms back, then close the claws on the contact frame.
    // The trailing wrist follows the leading one by a few hundredths.
    const brace=T.MathUtils.smoothstep(winding,0,.67);
    const power=winding?T.MathUtils.smoothstep(winding,.62,1):p.heavySwing?1-T.MathUtils.smoothstep(follow,.06,1):0;
    for(const {mesh,sign,bend} of hands){
      const progress=p.swing>0&&sign===(count%2?1:-1)?Math.max(0,1-p.swing/.32):0;
      const hit=Math.sin(progress*Math.PI),sweep=Math.sin(progress*Math.PI*2);
      // The queen's long claws can meet in front of a portrait camera.
      // Move the wrists outwards and draw back the off-hand while aiming.
      const aim=sign>0?focus:-focus*.6;
      mesh.scale.setScalar(1-.21*narrow);
      mesh.position.set(sign*(.303*wide-.084*shield*(1-.6*narrow)+(.08*sweep-.19*hit-.045*aim)*arcScale+.022*narrow)+sway*.012,
        -.207-.043*narrow+.006*breath+.012*sign*sway+.069*shield+.091*hit+.057*cast+.071*aim,
        -.521+.022*sign*sway-.19*hit-.065*cast-.09*aim);
      mesh.rotation.set(.45+.045*breath+.14*shield+.16*hit-.15*sweep+.1*cast+.12*aim,
        sign*(.32-.083*narrow+.07*shield+(.53*hit-.21*sweep)*arcScale),sign*(-.33+.05*sway-.51*hit+.22*shield-.25*aim),'YXZ');
      if(brace||power){
        const draw=brace*(1-power),strike=sign>0?power:power*power;
        const arc=Math.sin(follow*Math.PI)*strike;
        mesh.position.x+=sign*(.012*draw-(.127+.01*sign)*strike*arcScale)*Math.min(wide,1.2);
        mesh.position.y+=(.086+.036*sign)*draw+(-.044+.022*sign)*strike-.12*arc;
        mesh.position.z+=.045*draw-.147*strike;
        mesh.rotation.x+=.075*strike-.27*draw-.32*arc;
        mesh.rotation.y+=sign*(.235*strike*arcScale-.14*draw);
        mesh.rotation.z+=sign*(.41*draw-.51*strike-.22*arc);
      }
      bend(mesh,elbow.set(sign*.39*wide,-.436,-.215));
      for(const m of mesh.material){
        if(!!p.veil!==m.transparent){m.transparent=!!p.veil;m.depthWrite=!m.transparent;m.needsUpdate=true;}
        m.opacity=p.veil?.28:1;
      }
    }
  }
  return {render,prepare,sample:()=>group,current:()=>group.visible?active:'',dispose(){release();group.removeFromParent();}};
}
