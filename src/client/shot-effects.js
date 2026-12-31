import * as THREE from 'three';
import {WEAPON_BALLISTICS} from '../shared/weapon-ballistics.js';
import {getWeapon} from '../shared/weapons.js';
import {fireLength,suppressed} from './muzzle.js';
import {ImpulseBatch} from './impulse-batch.js';

const CAPACITY=132;
const vertexShader=`
  attribute vec4 startTip,endTip;
  varying vec2 sampleUV;
  varying float power;
  void main(){
    vec3 a=(viewMatrix*vec4(startTip.xyz,1.)).xyz;
    vec3 b=(viewMatrix*vec4(endTip.xyz,1.)).xyz;
    // Clip gracefully at the camera. A shot crossing the observer must not
    // turn into a full-screen streak or travel behind the gun.
    if(max(-a.z,-b.z)<.049){gl_Position=vec4(2,2,2,1);return;}
    if(a.z>-.049)a=mix(a,b,(-.049-a.z)/(b.z-a.z));
    if(b.z>-.049)b=mix(b,a,(-.049-b.z)/(a.z-b.z));
    vec2 edge=b.xy*(-a.z)-a.xy*(-b.z);
    vec2 normal=length(edge)<.00001?vec2(1.,0.):normalize(vec2(-edge.y,edge.x));
    vec3 p=mix(a,b,position.y);
    float width=max(-p.z*.00155,startTip.w);
    p.xy+=normal*width*position.x;
    gl_Position=projectionMatrix*vec4(p,1.);
    sampleUV=position.xy;
    power=endTip.w*min(1.,startTip.w*3./max(.00001,width));
  }`;
const fragmentShader=`
  varying vec2 sampleUV;
  varying float power;
  void main(){
    float u=abs(sampleUV.x),v=sampleUV.y;
    float core=exp(-u*u*22.);
    float fog=exp(-u*u*4.)*.33;
    float hot=smoothstep(.0,.75,v)*(1.-smoothstep(.93,1.,v));
    float alpha=(core+fog)*(.13+.87*hot)*power*smoothstep(.0,.17,v);
    if(power<0.){
      vec3 electricity=mix(vec3(.028,.32,1.),vec3(.82,1.,1.),core);
      gl_FragColor=vec4(electricity,(core+fog)*-power);
    }else gl_FragColor=vec4(mix(vec3(1.,.29,.036),vec3(1.,.88,.51),core),alpha);
    #include <colorspace_fragment>
  }`;
function ribbons(scene){
  const geo=new THREE.InstancedBufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,-1,1,0,1,1,0],3));
  geo.setIndex([0,1,2,2,1,3]);
  for(const key of ['startTip','endTip']){
    const a=new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY*4),4);
    geo.setAttribute(key,a.setUsage(THREE.DynamicDrawUsage));
  }
  const mat=new THREE.ShaderMaterial({vertexShader,fragmentShader,blending:THREE.AdditiveBlending,
    transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
  mat.forceSinglePass=true;
  const mesh=new THREE.Mesh(geo,mat);
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=2;scene.add(mesh);
  return mesh;
}
const point=p=>p&&Number.isFinite(p.x+p.y+p.z);
const saturate=x=>Math.min(1,Math.max(0,x));

/** The trace is already authoritative. Only the light pulse is in motion.
 * Never extend past an actual hit or connect across a penetrated surface. */
export class Effects{
  constructor(scene){
    this.items=[];this.counts=new Map();this.pool=[];this.high=true;
    this.ribbon=ribbons(scene);this.impulses=new ImpulseBatch(scene,640);
    this.origin=new THREE.Vector3();this.tip=new THREE.Vector3();this.axis=new THREE.Vector3();
    this.a=new THREE.Vector3();this.b=new THREE.Vector3();this.serial=0;
  }
  spawn(kind,a,b,life,energy,material){
    if(this.items.length===CAPACITY)this.pool.push(this.items.shift());
    const item=this.pool.pop()||{a:new THREE.Vector3(),b:new THREE.Vector3()};
    item.kind=kind;item.a.copy(a);item.b.copy(b);
    item.age=0;item.life=life;item.energy=energy;item.surface=material;
    item.seed=++this.serial*2.399963;
    this.items.push(item);
  }
  shot(origin,end,own=false,{weapon='ak47',shooterId='local',muzzle=null,hitWorld=false,surface,segments=[],pellet=0}={}){
    if(!point(origin)||!point(end)||weapon==='knife')return;
    const now=performance.now(),previous=this.counts.get(shooterId);
    const count=pellet?previous?.count||0:!previous||previous.weapon!==weapon||now-previous.time>350?0:previous.count+1;
    if(!pellet){
      this.counts.set(shooterId,{count,time:now,weapon});
      if(this.counts.size>24)this.counts.delete(this.counts.keys().next().value);
    }
    const w=getWeapon(weapon),length=fireLength(w);
    const frequency=WEAPON_BALLISTICS[weapon]?.tracerFrequency||0;
    const lit=frequency>0&&count%frequency===0&&pellet<(this.high?3:1);
    const dir=this.axis.copy(end).sub(origin);
    const total=dir.length();if(total<.015)return;
    dir.multiplyScalar(1/total);
    const start=this.origin.copy(origin);
    if(point(muzzle)&&start.distanceToSquared(muzzle)<5.76)start.copy(muzzle);
    else start.addScaledVector(dir,Math.min(total*.22,own?.54:.57));
    const front=this.tip.copy(end).sub(start).dot(dir)>0;
    if(weapon==='taser'){
      if(!front)start.copy(origin).addScaledVector(dir,total*.16);
      this.spawn('arc',start,end,.142,1);
      return;
    }
    if(!pellet&&front){
      if(!own&&length)this.spawn('flash',start,dir,.058,length);
      if(this.high&&(!own||muzzle))this.spawn('vapour',start,dir,.21,suppressed(weapon)?.30:.48);
    }
    let energy=w.zoomStyle==='scope'?1.35:w.slot===2?.68:.91;
    const streak=(a,b)=>{
      if(!lit||this.tip.copy(b).sub(a).dot(dir)<.06)return;
      const distance=this.tip.length();
      this.spawn('trace',a,b,Math.min(.118,.043+distance*.0011),energy);
    };
    if(Array.isArray(segments))for(let i=0;i<Math.min(4,segments.length);i++){
      const part=segments[i];if(!point(part?.entry)||!point(part?.exit))continue;
      if(this.tip.copy(end).sub(part.exit).dot(dir)<0)break;
      streak(start,part.entry);
      this.spawn('impact',part.entry,dir,.215,.86,part.material);
      this.spawn('exit',part.exit,dir,.26,.7,part.material);
      start.copy(part.exit);energy*=.68;
    }
    if(front)streak(start,end);
    if(hitWorld)this.spawn('impact',end,dir,.255,this.high?1:.74,surface);
  }
  update(dt){
    const {attributes}=this.ribbon.geometry;
    const batch=this.impulses;
    batch.begin();let n=0;
    for(let i=this.items.length-1;i>=0;i--){
      const e=this.items[i],p=e.a,d=e.b,v=e.energy,age=e.age,seed=e.seed;
      if(age>=e.life){this.pool.push(e);this.items[i]=this.items.at(-1);this.items.pop();continue;}
      e.age+=dt;
      const u=age/e.life,fade=1-u;
      if(n>=CAPACITY)continue;
      if(e.kind==='arc'){
        // An unbroken electrical pulse, confined to the authoritative hit.
        // Negative intensity selects the cold wire shader in the same batch.
        const steps=this.high?14:7,phase=seed+Math.floor(age*46)*3.37;
        const amplitude=Math.min(.035,p.distanceTo(d)*.026);
        const a=this.a.copy(p),b=this.b;
        for(let j=1;j<=steps&&n<CAPACITY;j++){
          const t=j/steps,r=j===steps?0:amplitude*Math.sin(Math.PI*t);
          b.copy(p).lerp(d,t);
          b.x+=r*Math.sin(phase+j*2.8);
          b.y+=r*Math.cos(phase+j*2.11);
          b.z+=r*Math.cos(phase-j*2.72);
          attributes.startTip.setXYZW(n,a.x,a.y,a.z,.012*fade+.001);
          attributes.endTip.setXYZW(n++,b.x,b.y,b.z,-1.2*fade);
          a.copy(b);
        }
        for(const q of [p,d])batch.put(q.x,q.y,q.z,.16*fade,.16*fade,seed,0,.06,.57,1,fade);
        if(this.high)for(let j=0;j<6;j++){
          const theta=seed+j*2.4,h=.015+age*.78;
          batch.put(d.x+h*Math.cos(theta),d.y+h*Math.sin(theta),d.z+h*Math.sin(theta*3),
            .006,.028,theta,2,.48,.79,1,fade);
        }
      }else if(e.kind==='trace'){
        const head=saturate(.22+1.48*u),tail=saturate(1.34*u-.33);
        const a=this.a.copy(p).lerp(d,tail),b=this.b.copy(p).lerp(d,head);
        attributes.startTip.setXYZW(n,a.x,a.y,a.z,.009*v);
        attributes.endTip.setXYZW(n++,b.x,b.y,b.z,v*fade**.72);
      }else if(e.kind==='flash'){
        for(let j=0;j<4;j++){
          const k=v*(j+.2)*.27,r=v*fade*(.56-j*.11);
          batch.put(p.x+k*d.x,p.y+k*d.y,p.z+k*d.z,r,r,seed+j,0,1,.43,.051,fade);
        }
      }else if(e.kind==='vapour'){
        const a=.06+age*.65,r=.034+age*.42;
        batch.put(p.x+d.x*a,p.y+d.y*a+age*.44,p.z+d.z*a,r,r*1.22,seed+.5*u,1,.55,.53,.51,v*fade*.6);
      }else{
        const metal=e.surface==='metal',glass=e.surface==='glass',wood=e.surface==='wood';
        const push=(e.kind==='exit'?1:-1)*(.032+.19*u);
        const x=p.x+d.x*push,y=p.y+d.y*push,z=p.z+d.z*push;
        const r=v*(.055+.162*Math.sqrt(u));
        if(!glass)batch.put(x,y+age*.48,z,r,r*1.12,seed+.54*u,1,wood?.34:.39,wood?.17:.32,wood?.058:.26,.76*fade);
        if(metal||!wood&&!glass)batch.put(x,y,z,.08,.08,seed,0,1,.62,.18,saturate(1-4*u)*(metal?1:.42));
        const bits=this.high?(metal?9:glass?6:4):2;
        for(let j=0;j<bits;j++){
          const a=seed+j*2.4,s=.011+age*(.52+.49*(j%3)),bright=metal||!wood&&!glass&&!j;
          batch.put(x+Math.cos(a)*s,y+s*(1+.85*Math.sin(a))-4.9*age**2,z+Math.sin(a)*s,
            bright?.007:.013,bright?.064:.021,a+age*4,2,bright?1:glass?.79:.18,
            bright?.56:glass?.88:.105,bright?.097:glass?.99:.056,fade);
        }
      }
    }
    this.ribbon.geometry.instanceCount=n;this.ribbon.visible=n>0;
    if(n)for(const a of [attributes.startTip,attributes.endTip]){
      a.clearUpdateRanges();a.addUpdateRange(0,n*4);a.needsUpdate=true;
    }
    batch.finish();
  }
  clear(){
    this.pool.push(...this.items);this.items.length=0;this.counts.clear();
    this.ribbon.visible=false;this.ribbon.geometry.instanceCount=0;
    this.impulses.begin();this.impulses.finish();
  }
  dispose(){
    this.clear();this.pool.length=0;
    this.ribbon.removeFromParent();this.ribbon.geometry.dispose();this.ribbon.material.dispose();
    this.impulses.dispose();
  }
}
