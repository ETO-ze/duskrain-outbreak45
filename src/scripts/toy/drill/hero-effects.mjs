import * as T from 'three';
import {sightHeight} from './siege-motion.mjs';
import {heroRules as R} from './ultimate.mjs';

const V=T.Vector3;
function glowBall(size=1){
  const material=new T.ShaderMaterial({
    uniforms:{amount:{value:0},tint:{value:new T.Color(0xffba4c)}},
    transparent:true,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,
    vertexShader:'varying vec2 coord;void main(){coord=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec2 coord;uniform float amount;uniform vec3 tint;void main(){float d=length(coord);float light=pow(max(0.,1.-d),2.7)+.18*exp(-15.*abs(d-.46));gl_FragColor=vec4(tint+vec3(.54)*max(0.,1.-d*4.),light*amount);}'
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(size,size),material);
  mesh.visible=false;mesh.renderOrder=4;mesh.frustumCulled=false;
  return mesh;
}
function traces(scene,capacity,geo){
  const m=new T.InstancedMesh(geo,new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending}),capacity);
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;
  scene.add(m);m.visible=false;m.count=0;
  const v=new V(),p=new V(),s=new V(),c=new T.Color(),q=new T.Quaternion(),mat=new T.Matrix4(),up=new V(0,1,0);
  function add(a,b,r,color,power,flat=false){
    if(m.count>=capacity||power<=.001||r<=0)return;
    if(b){
      v.subVectors(b,a);
      const len=v.length();if(len<.0001)return;
      p.copy(a).addScaledVector(v,.5);q.setFromUnitVectors(up,v.normalize());s.set(r,len,r);
    }else{p.copy(a);q.identity();s.set(r,flat?r*.13:r,r);}
    m.setMatrixAt(m.count,mat.compose(p,q,s));m.setColorAt(m.count++,c.set(color).multiplyScalar(power));
  }
  return {add,begin(){m.count=0;},commit(){
    m.visible=m.count>0;
    if(m.visible){m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;}
  },dispose(){m.removeFromParent();m.dispose();m.geometry.dispose();m.material.dispose();}};
}

// All hit tests are in Ultimate. Effects use its world endpoints, the simulation
// clock and the active field of view. Pausing or changing frame rate cannot
// advance a projectile or briefly reveal a target on the far side of a wall.
export function heroEffects(game,scene,camera,hand,heroic){
  const beams=traces(scene,128,new T.CylinderGeometry(1,1,1,7,1,true));
  const orbs=traces(scene,72,new T.IcosahedronGeometry(1,1));
  const halos=traces(scene,24,new T.TorusGeometry(1,.017,3,36).rotateX(Math.PI/2));
  const sets=[beams,orbs,halos],bank=[];
  const charge=glowBall(.38);hand.add(charge);
  const a=new V(),b=new V(),c=new V(),d=new V(),e=new V(),muzzle=new V();
  function event(type,data){
    if(type==='reset'){bank.length=0;charge.visible=false;return;}
    if(type==='heroBlast'){
      bank.push({kind:'blast',t:game.elapsed,life:.45,pos:new V().copy(data)});
    }else if(type==='heroBeam'||type==='deathRay'){
      bank.push({kind:'beam',t:game.elapsed,life:.26,origin:new V().copy(data.start),end:new V().copy(data.end),
        ray:type==='deathRay',strength:data.amount,player:data.actor===game.p});
    }else if(type==='heroCut'){
      const p=data.actor;
      bank.push({kind:'arc',t:game.elapsed,life:data.dash?.29:.21,dash:data.dash,
        actor:p,face:p.i?p.look:p.yaw,side:p.fighter.combo%2?1:-1});
    }else if(type==='hero'||type==='apex'||type==='cured'){
      bank.push({kind:'transform',t:game.elapsed,life:.64,pos:new V().copy(game.p),tint:type==='apex'?0xff482a:0xffb339});
    }
    if(bank.length>34)bank.shift();
  }
  function draw(observer){
    for(const s of sets)s.begin();
    charge.visible=false;
    const {bio,p,elapsed:t}=game;
    if(!bio.ultimate){for(const s of sets)s.commit();return;}
    const barrel=!observer&&heroic.muzzle(muzzle);
    for(let i=bank.length-1;i>=0;i--){
      const fx=bank[i],u=(t-fx.t)/fx.life,v=1-u;
      if(v<=0||u<0){bank.splice(i,1);continue;}
      if(fx.kind==='beam'){
        const tint=fx.ray?0xff3b22:0xffae2f;
        a.copy(fx.origin);b.copy(fx.end);c.subVectors(b,a);
        const len=c.length();
        if(fx.player&&!observer&&len>.4){
          if(barrel&&!fx.ray){
            // Reproject the hand camera point into the world camera. A
            // separate eye ray still governs the actual hit through cover.
            d.copy(muzzle).multiplyScalar(Math.min(.78,len*.67)/-muzzle.z);
            d.x*=hand.projectionMatrix.elements[0]/camera.projectionMatrix.elements[0];
            d.y*=hand.projectionMatrix.elements[5]/camera.projectionMatrix.elements[5];
          }else d.set(fx.ray?.21:.145,-.166,-.91);
          d.applyQuaternion(camera.quaternion).add(camera.position);
          a.lerp(d,Math.min(1,len/.9));
        }else if(len>1)a.addScaledVector(c,.37/len);
        const size=(.035+.078*fx.strength)*v;
        beams.add(a,b,size*.4,0xfff5d6,1.1*v);
        beams.add(a,b,size,tint,.78*v);
        beams.add(a,b,size*2.15,tint,.22*v);
        orbs.add(b,null,.34*v,tint,v);
      }else if(fx.kind==='blast'){
        const k=1-v*v;
        const o=fx.pos;
        orbs.add(o,null,.105+.77*Math.sin(Math.PI*u),0xffad4b,.7*v);
        orbs.add(o,null,.42+1.16*k,0xff7219,.24*v);
        halos.add(o,null,.13+2.33*k,0xff9b41,.81*v);
        const n=9;
        for(let j=0;j<n;j++){
          const phase=j*6.283/n+fx.t;
          d.set(Math.cos(phase),.35+.67*Math.sin(j*4.1)-u*.64,Math.sin(phase));
          a.copy(o).addScaledVector(d,k*1.67);b.copy(a).addScaledVector(d,.32*v);
          beams.add(a,b,.023*v,0xffb24d,1.35*v);
        }
      }else if(fx.kind==='transform'){
        a.copy(fx.pos);a.y+=.04;
        halos.add(a,null,.35+2.65*(1-v*v),fx.tint,v);
        a.y+=u*1.58;halos.add(a,null,.54+.4*v,fx.tint,.51*v);
      }else{
        const actor=fx.actor;
        if(!actor.fighter)continue;
        const own=actor===p&&!observer,reach=own?.89:1.39;
        const y=actor.y+sightHeight(actor,1.45);
        for(let j=0;j<10;j++){
          const x=j/9,angle=fx.face+fx.side*((u-.32)*2.38-(1-x)*1.19);
          c.set(actor.x-Math.sin(angle)*reach,y+(.43-.65*u-.11*x)-(own?.19:0),actor.z-Math.cos(angle)*reach);
          if(j)beams.add(a,c,(.012+.029*x)*v,fx.dash?0xffc968:0x85e3ff,(.11+.77*x)*v);
          a.copy(c);
        }
      }
    }
    for(const s of bio.ultimate.shells){
      a.copy(s);d.set(s.vx,s.vy,s.vz);
      b.copy(a).addScaledVector(d,-.032);
      orbs.add(a,null,.102,0xffe195,1.1);beams.add(a,b,.048,0xff9d47,.58);
    }
    for(const actor of bio.players){
      if(actor.hp<=0||actor.respawning)continue;
      const own=actor===p&&!observer,ray=actor.ray,kit=actor.fighter;
      const q=ray?1-ray/R.ray:kit?.charge?kit.charge/R.charge:0;
      if(ray){
        a.set(actor.x,actor.y+sightHeight(actor,1.48),actor.z);
        d.copy(actor.rayDir);
        const len=bio.zone.barrier(a.x,a.y,a.z,d.x,d.y,d.z,R.reach);
        b.copy(a).addScaledVector(d,len);
        if(!own&&len>.3){
          a.addScaledVector(d,.29);
          beams.add(a,b,.012+.016*q,0xff3d21,.41+q*.36);
        }
        orbs.add(b,null,.045+.094*q,0xff2200,1);
      }
      if((q>0||kit?.kick)&&own){
        charge.visible=true;
        charge.scale.setScalar(.57+.43*T.MathUtils.smoothstep(hand.aspect,.43,1.18));
        if(barrel&&!ray)charge.position.copy(muzzle);
        else charge.position.set(.342*T.MathUtils.clamp(hand.aspect/1.55,.44,1.25),-.17,-.98);
        const uni=charge.material.uniforms;
        uni.amount.value=.52+q*.84+.1*Math.cos(t*32)+(kit?.kick||0)*3.8;
        uni.tint.value.set(ray?0xff4022:0xffb164);
      }
      if(q>0&&!own){
        const yaw=actor.i?actor.look:actor.yaw;
        e.set(actor.x-.65*Math.sin(yaw),actor.y+1.32,actor.z-.65*Math.cos(yaw));
        orbs.add(e,null,.044+.117*q,ray?0xff3a1d:0xffc22f,.83);
      }
      if(actor.shell&&!own&&actor.shellHit){
        e.set(actor.x,actor.y+.84,actor.z);
        halos.add(e,null,.63,0xff6f50,.57*actor.shellHit/R.shell);
      }
    }
    for(const s of sets)s.commit();
  }
  return {event,draw,dispose(){
    for(const s of sets)s.dispose();
    charge.removeFromParent();charge.geometry.dispose();charge.material.dispose();bank.length=0;
  }};
}
