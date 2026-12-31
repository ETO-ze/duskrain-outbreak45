import * as THREE from 'three';
import {EQUIPMENT} from '../shared/equipment.js';
import {ignitionDelay,fireCoverage} from '../shared/utility-envelope.js';
import {smokeBillow} from './effect-noise.js';

// One draw call for camera-facing dust, sparks, cores and shock fronts.
// Only the live prefix is uploaded. No new geometry or lights on a shot.
export class ImpulseBatch{
  constructor(scene,capacity=768){
    const geo=new THREE.InstancedBufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
    geo.setIndex([0,1,2,2,1,3]);
    this.capacity=capacity;
    this.attributes=['centre','form','tint'].map((name,i)=>{
      const a=new THREE.InstancedBufferAttribute(new Float32Array(capacity*(i===0?3:4)),i===0?3:4);
      geo.setAttribute(name,a);return a.setUsage(THREE.DynamicDrawUsage);
    });
    this.texture=smokeBillow(true);
    const material=new THREE.ShaderMaterial({
      uniforms:{plume:{value:this.texture}},transparent:true,depthWrite:false,toneMapped:false,
      vertexShader:`
        attribute vec3 centre;
        attribute vec4 form;
        attribute vec4 tint;
        varying vec2 coord;
        varying vec4 vTint;
        flat varying float kind;
        void main(){
          vec4 p=modelViewMatrix*vec4(centre,1.);
          float c=cos(form.z),s=sin(form.z);
          p.xy+=mat2(c,s,-s,c)*(position.xy*form.xy);
          gl_Position=projectionMatrix*p;
          vTint=tint;kind=form.w;coord=position.xy;
        }`,
      fragmentShader:`
        varying vec2 coord;
        varying vec4 vTint;
        flat varying float kind;
        uniform sampler2D plume;
        void main(){
          float rr=dot(coord,coord);
          if(rr>=1.)discard;
          vec4 color=vTint;
          if(kind<.5){
            float core=exp(-14.*rr);
            color.rgb=mix(color.rgb,vec3(1.,.98,.78),core);
            color.a*=min(1.,(1.-rr)*(1.-rr)*.68+core);
          }else if(kind<1.5){
            vec4 noise=texture2D(plume,coord*.5+.5);
            color.a*=noise.a*(1.-rr);
            color.rgb*=(.32+noise.g*1.75)*(.62+noise.b*1.73);
          }else if(kind<2.5){
            color.a*=(1.-rr)*(.7+.3*coord.y);
          }else if(kind<3.5){
            color.a*=smoothstep(.60,.90,rr)*(1.-smoothstep(.9,1.,rr));
          }else{
            // The same plume atlas gives a broken edge and a turbulent hot core.
            vec4 fog=texture2D(plume,coord*.5+.5);
            float heat=.83-rr*1.36+(fog.b-.218)*2.96+(fog.a-.92)*.16;
            color.rgb=mix(vec3(.109,.045,.017),color.rgb,smoothstep(.11,.51,heat));
            color.rgb=mix(color.rgb,vec3(1.,.92,.57),smoothstep(.58,1.04,heat));
            color.a*=fog.a*smoothstep(.025,.58,heat);
          }
          gl_FragColor=color;
          #include <colorspace_fragment>
        }`
    });
    const mesh=this.mesh=new THREE.Mesh(geo,material);
    mesh.frustumCulled=false;mesh.renderOrder=3;mesh.visible=false;scene.add(mesh);
    this.begin();
  }
  begin(){this.count=0;}
  put(x,y,z,r,h,angle,shape,red,green,blue,opacity){
    if(this.count>=this.capacity||opacity<.007||r<=0||h<=0)return;
    const i=this.count++,a=this.attributes;
    a[0].setXYZ(i,x,y,z);a[1].setXYZW(i,r,h,angle,shape);
    a[2].setXYZW(i,red,green,blue,Math.min(1,opacity));
  }
  finish(){
    const n=this.count;
    this.mesh.visible=n>0;this.mesh.geometry.instanceCount=n;
    if(n)for(const a of this.attributes){
      a.clearUpdateRanges();a.addUpdateRange(0,n*a.itemSize);a.needsUpdate=true;
    }
  }
  dispose(){this.mesh.removeFromParent();this.texture.dispose();this.mesh.material.dispose();this.mesh.geometry.dispose();}
}

const sat=x=>Math.max(0,Math.min(1,x));
export class DetonationField{
  constructor(scene){this.batch=new ImpulseBatch(scene);this.events=[];}
  emit(event,phase){
    const {origin:o,type,weapon}=event;
    if(!o||!Number.isFinite(o.x+o.y+o.z))return;
    if(this.events.length>=16)this.events.shift();
    const steam=type==='fire_extinguished',ignition=type==='fire_started';
    const scale=steam?.65:ignition?.68:weapon==='decoy'?.31:weapon==='hegrenade'?1:1.7;
    this.events.push({x:o.x,y:o.y,z:o.z,phase,age:0,scale,steam,ignition,ct:weapon==='incgrenade'});
  }
  update(dt,high,fires,clock){
    const b=this.batch;b.begin();
    for(const f of fires){
      if(f.remaining<=0)continue;
      const ct=f.weapon==='incgrenade';
      const age=EQUIPMENT[f.weapon].duration-f.remaining;
      const fade=sat(age*2)*sat(f.remaining*1.8);
      for(let i=0;i<f.cells.length;i+=high?3:6){
        const c=f.cells[i],p=f.phase+i*7.024;
        const lit=fireCoverage(age-ignitionDelay(f,c));
        if(!lit)continue;
        const t=(clock*(1.3+.31*Math.cos(p))+p)%1;
        const r=(ct?.46:.58)+Math.sin(p+clock*7)*.074;
        b.put(c.x,c.y+.11,c.z,r,.35*r,p*.01,0,ct?.64:1,ct?.38:.42,ct?.7:.052,fade*.51*lit);
        if(high&&lit>.8){
          b.put(c.x+.18*Math.sin(t*4+p),c.y+.26+t*1.32,c.z+.15*t,.012,.038,.18*Math.cos(t*4+p),2,1,.57,.06,fade*(1-t));
          if(i%2===0)b.put(c.x+.33*t,c.y+.54+1.5*t,c.z+.19*t,.35+t,.51+1.2*t,p,1,.105,.087,.08,fade*.19*Math.sin(t*3.14));
        }
      }
    }
    for(let i=this.events.length-1;i>=0;i--){
      const e=this.events[i],{x,y,z,phase,scale:k,steam,ignition,ct}=e;
      const a=e.age;
      e.age+=dt;
      if(a>=1.52){this.events.splice(i,1);continue;}
      const ease=1-Math.exp(-a*6);
      const dust=sat((1.5-a)/1.18)*sat((a+.004)*12);
      const n=high?11:5;
      for(let j=0;j<n;j++){
        const t=phase+j*2.39996,r=k*ease*(.54+.24*(j%5));
        const h=k*(.11+ease*(.24+.18*(j%3))+a*(j%2?.54:.86));
        const s=k*(.34+ease*.94+.15*(j%4)),fade=dust*(steam?.57:ignition?.32:.97);
        const v=steam?.77:.043+.105*a+.031*(j%3);
        b.put(x+Math.cos(t)*r,y+h,z+Math.sin(t)*r,s,s*1.21,t+.24*a,1,v*1.25,v,v*.86,fade);
      }
      if(steam)continue;
      if(a<.24){
        const light=sat(1-a/.24),radius=k*(.78+ease*1.96);
        b.put(x,y+.53*k,z,radius,radius,phase,0,1,ct?.48:.39,ct?.24:.036,.96*light);
        if(!ignition&&high){
          const r=k*(.25+12*a);
          b.put(x,y+.14,z,r,r,0,3,1,.79,.52,.17*light**2);
        }
        for(let j=0;j<(high?7:3);j++){
          const t=phase+j*2.39996,r=radius*(.32+.062*(j%4));
          b.put(x+r*Math.cos(t),y+k*(.27+ease*(j%4)*.52),z+r*Math.sin(t),r*1.29,r*1.58,t+.58*a,ignition?0:4,1,ct?.36:.066+.026*j,ct?.124:.012,sat(light*1.18));
        }
      }
      if(a>.92)continue;
      for(let j=0;j<(high?24:8);j++){
        const t=phase+j*2.39996,v=1.1+3.45*(.5+.5*Math.sin(j*4.7+phase));
        const flight=a+.013,r=k*v*(1-Math.exp(-flight*5.7))*.9;
        const h=k*(.38+flight*(1.8+(j%7)*1.04)-9.8*flight*flight);
        if(h<0)continue;
        const hot=j%3!==0,fade=sat((.92-a)*2.6);
        b.put(x+Math.cos(t)*r,y+h,z+Math.sin(t)*r,
          k*(hot?.014:.033),k*(hot?.142:.052)*(.44+fade),t+flight*(hot?.8:6),2,
          hot?1:.065,hot?.48:.039,hot?.059:.025,fade);
      }
    }
    b.finish();
  }
  clear(){this.events.length=0;this.batch.begin();this.batch.finish();}
  dispose(){this.clear();this.batch.dispose();}
}
