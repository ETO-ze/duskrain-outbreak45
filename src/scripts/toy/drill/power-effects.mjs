import * as T from 'three';
import {texture,builder} from './shapes.mjs';
import {shieldH,shieldW,shieldOffset,reach,armor,forms} from './mutations.mjs';

function barrierMap(){
  return texture(384,384,(c,w)=>{
    c.beginPath();
    c.moveTo(53,0);c.lineTo(w-53,0);c.lineTo(w,53);c.lineTo(w,w-53);
    c.lineTo(w-53,w);c.lineTo(53,w);c.lineTo(0,w-53);c.lineTo(0,53);
    c.closePath();c.strokeStyle='#d8faff';c.lineWidth=10;c.stroke();c.clip();
    const g=c.createRadialGradient(w/2,w/2,6,w/2,w/2,w*.613);
    g.addColorStop(0,'#0782b40d');g.addColorStop(.73,'#0d93cd54');g.addColorStop(1,'#50eaffdd');
    c.fillStyle=g;c.fillRect(0,0,w,w);
    c.strokeStyle='#94ecff76';c.lineWidth=1.8;
    c.beginPath();
    for(let i=-1;i<12;i++)for(let j=-1;j<12;j++){
      const x=i*36,z=(j+i%2*.5)*Math.sqrt(3)*24;
      for(let a=0;a<7;a++){
        const u=Math.PI*a/3;
        c[a?'lineTo':'moveTo'](x+Math.cos(u)*23,z+Math.sin(u)*23);
      }
    }
    c.stroke();
    c.strokeStyle='#d7ffffd7';c.lineWidth=4;
    for(const d of [-1,1]){
      c.beginPath();c.moveTo(192+158*d,70);c.lineTo(192+158*d,252);
      c.lineTo(192+78*d,332);c.stroke();
    }
  });
}
export function powerEffects(scene,preview=false){
  const pool=[],motes=builder(scene,true),map=barrierMap();
  const shield=new T.PlaneGeometry(shieldW*2,shieldH*2),ring=new T.RingGeometry(.942,1,64);
  const glow=texture(64,64,(c,w)=>{
    const g=c.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#fff');g.addColorStop(.22,'#ffe2fcdd');g.addColorStop(.44,'#fff8');g.addColorStop(1,'#fff0');
    c.fillStyle=g;c.fillRect(0,0,w,w);
  });
  const shape=(geo,tex)=>new T.Mesh(geo,new T.MeshBasicMaterial({
    color:0xffffff,transparent:true,map:tex||null,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending
  }));
  let index=0;
  function take(kind){
    const item=pool[index]??(pool[index]={});
    index++;
    if(!item[kind]){
      const obj=kind==='disc'?shape(shield,map):kind==='halo'?shape(ring):
        new T.Sprite(new T.SpriteMaterial({map:glow,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
      obj.renderOrder=2;scene.add(obj);item[kind]=obj;
    }
    item[kind].visible=true;return item[kind];
  }
  function spot(x,y,z,color,r,opacity=1){
    const q=take('spark');q.position.set(x,y,z);q.scale.setScalar(r);
    q.material.color.set(color);q.material.opacity=opacity;
  }
  function circle(a,r,y,opacity){
    const obj=take('halo');
    obj.position.set(a.x,a.y+y,a.z);
    obj.rotation.x=-Math.PI*.5;obj.scale.setScalar(preview?r*.19:r);
    obj.material.color.set(forms.howl.color);obj.material.opacity=opacity;
  }
  function draw(g){
    index=0;
    for(const slot of pool)for(const obj of Object.values(slot))obj.visible=false;
    for(const a of g.bio.players){
      if(!a.infected||a.hp<=0||a.respawning)continue;
      const angle=a.yaw??a.look;
      if(a.guard>0){
        const obj=take('disc');
        obj.position.set(a.x-Math.sin(angle)*shieldOffset,a.y+shieldH,a.z-Math.cos(angle)*shieldOffset);
        obj.rotation.y=angle;
        // The inspection model is framed head-to-toe. In the arena use
        // the exact physical dimensions of the combat shield.
        if(preview){obj.scale.set(.57,.68,1);obj.position.y=1.04;}
        obj.material.color.set(a.guard<armor*.24?0xffc078:0xaaefff);
        obj.material.opacity=Math.min(1,.96+a.guardHit*2)*(preview?.31:a===g.p?.39:1);
        if(a.guardHit>0)spot(obj.position.x,obj.position.y,obj.position.z,0x8affff,1.65,a.guardHit*1.45);
      }
      if(a.charge&&a.strain==='howl'){
        circle(a,reach,.048,.41);circle(a,reach*a.charge/.54,.058,.75);
        if(a!==g.p)spot(a.x,a.y+1.4,a.z,forms.howl.color,1.48,.67);
      }
      if(a.wave>0){
        const k=1-a.wave/.58;
        circle(a,.4+k*reach,.18,a.wave*1.33);circle(a,.2+k*reach*.9,.71,a.wave*.96);
      }
      if(a.charge&&a.strain==='spore'&&a!==g.p)spot(a.x,a.y+1.36,a.z,forms.spore.color,.94,.87);
      if(a===g.p||a.veil>0)continue;
      if(a.boost||a.shimmer)for(const d of [-1,1]){
        const k=a.boost?0:1-a.shimmer/.32;
        spot(a.x+d*.26,a.y+1.24-k,a.z,forms[a.strain].color,.61,.36);
      }
      if(!preview&&(a.mother||a.level>0)){
        motes.at(a.x,a.y,a.z,angle);
        const count=a.mother?3:a.level;
        for(let i=0;i<count;i++){
          const off=(i-(count-1)*.5)*.105;
          motes.glow(a.mother?0xffc76f:forms[a.strain].color,off,2.29-Math.abs(off)*.53,0,.069,.069,.026,0,0,.785);
        }
      }
    }
    motes.global();
    for(const s of g.bio.spores){
      const {x,y,z,dir}=s;
      if(preview&&Math.hypot(x,z)>1.56)continue;
      const phase=s.life*9;
      spot(x,y,z,0xff6baf,.68,.79);
      motes.round(0x792438,x,y,z,.172,.185,.172);
      for(let i=0;i<6;i++){
        const angle=phase+i*Math.PI/3,sx=Math.cos(angle),sy=Math.sin(angle);
        const q=.065+.014*Math.sin(i+phase);
        motes.round(i%2?0xbe476a:0xa8544c,x+sx*q,y+sy*q,z+.015*Math.sin(i+phase),.062,.109,.068,.25,.18,angle-1.57);
        motes.round(0xff9a8d,x+sx*.059,y+sy*.056,z+.039,.024,.042,.024,.1,0,angle-1.57);
      }
      for(let i=1;i<=7;i++){
        const t=.109*i,o=Math.sin(phase+i)*.034;
        spot(x-dir.x*t+o,y-dir.y*t-o,z-dir.z*t,0xfb538b,.336-.022*i,.78-i*.09);
      }
    }
    motes.commit();
  }
  return {draw,dispose(){map.dispose();glow.dispose();shield.dispose();ring.dispose();}};
}
