import * as T from 'three';
import {appearance} from './classic-cast.mjs';
import {forearm,sleeve} from './classic-hands.mjs';
import {heroRules as R} from './ultimate.mjs';

const clamp=T.MathUtils.clamp;
const V=T.Vector3;
// Measure the weapon in its own bind frame. A launcher has a different
// forward vector and grip on each rig. Keep the authored hand on the hilt.
function rigView(src){
  const {geo,joints,name,maps}=src,idx=geo.index.array;
  const launcher=name.startsWith('howitzer'),female=name.endsWith('woman');
  const anchor=joints.findIndex(([label])=>/^(WeaponAnchor|dummy001)$/i.test(label));
  if(anchor<0||!geo.groups[1])throw Error('英雄武器缺少挂点 '+name);
  function point(i){
    const v=new V();
    for(let k=0;i>=0&&k<joints.length;k++){
      const [,parent,x,y,z]=joints[i];v.x+=x;v.y+=y;v.z+=z;i=parent;
    }
    return v;
  }
  const grip=point(anchor),hand=joints.findIndex(([label])=>label==='R_Hand');
  const forward=launcher?(female?new V(.30,-.93,-.19):new V(.47,-.87,-.15)):
    (female?new V(.02,-.07,-1):new V(.05,-.01,-1));
  const back=forward.normalize().negate();
  const right=launcher?new V().crossVectors(new V(0,0,-1),back):new V(-.82,.58,-.04);
  right.addScaledVector(back,-right.dot(back)).normalize();
  const up=new V().crossVectors(back,right).normalize();
  const basis=new T.Matrix4().makeBasis(right,up,back).setPosition(grip).invert();
  const wrist=point(hand).applyMatrix4(basis);
  const elbow=point(joints[hand][1]).applyMatrix4(basis);
  const axis=elbow.sub(wrist).normalize();
  const valid=joints.map(([n])=>/^R_(?:Hand|Finger|Forearm|Wrist)/.test(n));
  const {position,normal,uv,skinWeight,skinIndex}=geo.attributes;
  const weights=new Float32Array(position.count);
  for(let i=0;i<position.count;i++)for(let j=4*i;j<4*i+4;j++)
    if(valid[skinIndex.array[j]])weights[i]+=skinWeight.array[j];
  const indices=[],vmap=new Map(),geometry=new T.BufferGeometry();
  const positions=[],normals=[],coords=[];
  const v=new V(),n=new V(),sleeveIds=[];
  for(const {start,count,materialIndex:mat} of geo.groups){
    const offset=indices.length;
    for(let k=start;k<start+count;k+=3){
      if(!mat&&Math.min(weights[idx[k]],weights[idx[k+1]],weights[idx[k+2]])<.25)continue;
      for(let j=k;j<k+3;j++){
        const i=idx[j];
        if(!vmap.has(i)){
          vmap.set(i,vmap.size);
          v.fromBufferAttribute(position,i).applyMatrix4(basis);
          n.fromBufferAttribute(normal,i).transformDirection(basis);
          if(!mat){
            sleeveIds.push(vmap.get(i));
            if(!launcher&&v.x<-.022){
              // Curl the open bind-pose fingers around the cylindrical grip.
              const flex=T.MathUtils.smoothstep(-v.x,.022,female?.068:.1);
              v.x+=(female?.048:.074)*flex;
              v.y+=((female?.035:.042)-v.y)*flex;
            }
          }
          positions.push(v.x,v.y,v.z);normals.push(n.x,n.y,n.z);
          coords.push(uv.getX(i),uv.getY(i));
        }
        indices.push(vmap.get(i));
      }
    }
    geometry.addGroup(offset,indices.length-offset,mat);
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
  geometry.setIndex(indices);
  // Measure the front ring once in weapon space. The two launchers have
  // different lengths and their attachment bones are at the grip.
  const bore=new V();
  if(launcher){
    const {start,count}=geometry.groups[1];
    const barrel=new Set(indices.slice(start,start+count));
    let front=Infinity,hits=0;
    for(const i of barrel)front=Math.min(front,positions[3*i+2]);
    for(const i of barrel)if(positions[3*i+2]<front+.03){
      bore.add(v.fromArray(positions,3*i));hits++;
    }
    if(hits)bore.divideScalar(hits);
  }
  const materials=maps.map((map,i)=>new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:i?.45:.77,
    metalness:i?.24:.05,emissiveMap:map,emissive:i?0x42403d:0x353535,alphaTest:.27}));
  const mesh=new T.Mesh(geometry,materials);mesh.frustumCulled=false;
  const support=launcher?forearm(src,'L'):null;
  if(support){
    const m=support.mesh;
    mesh.add(m);
    m.position.set(-.064,-.057,female?-.223:-.327);
    m.rotation.set(.61,-.7,-.98,'YXZ');
    m.scale.set(1,1,1.42);
  }
  const size=female?(launcher?.91:1.06):launcher?.88:.93;
  mesh.scale.setScalar(size);
  const bend=sleeve(geometry,wrist,axis,sleeveIds);
  return {mesh,launcher,materials,bend,bore,dispose(){
    support?.dispose();mesh.removeFromParent();geometry.dispose();for(const m of materials)m.dispose();
  }};
}

export function heroArms(camera,hive,female){
  const root=new T.Group(),cache=new Map();
  const elbow=new V();
  camera.add(root);root.visible=false;
  let active='';
  function prepare(mode){
    const name=appearance(null,{hero:true,fighter:{mode},female});
    if(!cache.has(name)){
      const view=rigView(hive.library.get(name));
      view.mesh.visible=false;root.add(view.mesh);cache.set(name,view);
    }
    return name;
  }
  function render(p,t){
    const f=p.fighter;
    if(!f||p.respawning){root.visible=false;return;}
    root.visible=true;
    const name=prepare(f.mode),view=cache.get(name);
    if(name!==active){
      if(active)cache.get(active).mesh.visible=false;
      active=name;view.mesh.visible=true;
    }
    const wide=clamp(camera.aspect/1.55,.44,1.28),stride=clamp(Math.hypot(p.vx,p.vz)/5,0,1);
    const walk=stride*Math.sin(t*10.24),bounce=stride*Math.cos(t*20.48);
    const bob=.004*Math.sin(t*2.64)+.005*bounce;
    const draw=clamp(f.draw/.26,0,1)**2;
    const reload=f.reload?Math.sin(Math.PI*clamp(f.reload/R.reload,0,1)):0;
    const kick=clamp(f.kick/.265,0,1)**2,power=f.charge/R.charge;
    const c=clamp((camera.aspect-.46)/.67,0,1);
    root.scale.setScalar(.72+.28*c);
    if(view.launcher){
      root.position.set(.208*wide+.009*walk-.043*reload-.025*power,-.257+bob-.14*draw-.071*reload+.018*power,-.558+.06*kick+.07*reload);
      root.rotation.set(.048+.13*kick+.36*reload-.63*draw,.17*wide+.28*reload,-.045-.55*reload+.012*walk-.27*draw,'YXZ');
      view.materials[1].emissive.setRGB(.055+.42*power,.052+.25*power,.045+.06*power);
    }else{
      const dashing=f.dash>0||f.slashCD>R.slashCD-.46;
      const phase=clamp(f.swing/(dashing?.45:.35),0,1);
      const swing=Math.sin(Math.PI*phase),cut=Math.sin(2*Math.PI*phase);
      const side=f.combo%2?1:-1;
      const lunge=dashing?swing:0;
      root.position.set(.25*wide+.01*walk-(.165*side+.048)*swing*wide,-.216+bob+.065*swing-.19*draw-.03*cut,
        -.518-.075*swing-.093*lunge);
      root.rotation.set(.642+.018*walk+.025*Math.sin(t*2.73)-.78*swing-.64*draw,
        -.155*wide+.94*swing*side+.42*cut,-.45-.026*walk-.26*swing*side+.14*draw,'YXZ');
      view.materials[1].emissive.setRGB(.064+.82*swing,.055+.33*swing,.046+.045*swing);
    }
    root.updateMatrix();
    view.bend(view.mesh,elbow.set(.356*wide,-.435,-.295));
  }
  function muzzle(out){
    const view=cache.get(active);
    if(!root.visible||!view?.launcher)return false;
    out.copy(view.bore).applyMatrix4(view.mesh.matrix).applyMatrix4(root.matrix);
    return true;
  }
  return {render,prepare,muzzle,current:()=>root.visible?active:'',dispose(){
    for(const v of cache.values())v.dispose();cache.clear();root.removeFromParent();
  }};
}
