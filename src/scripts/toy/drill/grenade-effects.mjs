import * as T from 'three';
import {texture} from './shapes.mjs';

export function grenades(scene,b){
  let mist;
  const clouds=[];
  function puff(i,x,y,z,d,alpha){
    if(!mist)mist=texture(128,128,ctx=>{
      const fill=ctx.createRadialGradient(64,64,5,64,64,64);
      fill.addColorStop(0,'#dce2dc');fill.addColorStop(.45,'#a2afade8');fill.addColorStop(.76,'#8a9494a0');fill.addColorStop(1,'#66797e00');
      ctx.fillStyle=fill;ctx.fillRect(0,0,128,128);
    });
    if(!clouds[i]){
      const sprite=new T.Sprite(new T.SpriteMaterial({map:mist,transparent:true,depthWrite:false}));
      scene.add(sprite);clouds.push(sprite);
    }
    const s=clouds[i];
    s.visible=true;s.position.set(x,y,z);s.scale.set(d,d,1);s.material.opacity=alpha;
  }
  return function draw(g){
    const {zones,missiles}=g.ordnance;
    let used=0;
    for(const m of missiles){
      b.at(m.x,m.y,m.z,m.age*8);
      b.round(m.w.color,0,0,0,.16,.19,.16);
      b.glow(0xffda83,0,.025,0,.15,.048,.15);
      b.box(0x273038,0,.105,0,.095,.06,.067);
    }
    for(const a of g.bots)if(a.blind>0&&a.hp>0&&!a.respawning){
      b.at(a.x,a.y+2.11,a.z,g.elapsed*6);
      for(const dx of [-.2,0,.2])b.glow(0xffffce,dx,.07*Math.sin(dx*8),0,.075,.085,.075,.8,0,.7);
    }
    for(const z of zones){
      const {x,y,z:depth,age:t,radius:r}=z;
      b.at(x,y,depth,0);
      if(z.kind==='smoke'){
        for(let j=0;j<13;j++){
          const a=j*2.4+t*.067,k=j%5/6*r;
          puff(used++,x+Math.cos(a)*k,y+r*(.23+.058*(j%4)),depth+Math.sin(a)*k,1.65*r,.86);
        }
      }else if(z.kind==='fire'){
        const alpha=Math.min(1,z.life,t*4);
        for(let i=0;i<58;i++){
          const angle=i*2.4,k=Math.sqrt(i/58)*r;
          const h=.19+alpha*(.45+.25*Math.sin(i+t*17)+.16*Math.sin(i*9+t*8));
          b.glow(i%3?0xf05a15:0xffbf4a,Math.sin(angle)*k,h*.42,Math.cos(angle)*k,.15,h,.15,.14,0,.2*Math.sin(i+t*6));
        }
      }else if(z.kind==='decoy'){
        b.round(0x6ea279,0,.04,0,.18,.19,.18);
        const k=.2+(t*1.5%1)*1.95;
        for(let i=0;i<28;i++)b.glow(0x97e5e8,Math.cos(i*.2244)*k,.05,Math.sin(i*.2244)*k,.062,.045,.062);
      }else{
        const k=Math.sqrt(t*3.5),w=Math.max(.015,.085*z.life*2);
        for(let j=0;j<38;j++){
          const a=j*2.4,rho=k*(.4+j%7*.26);
          b.glow(z.kind==='flash'?0xeafaff:j%3?0xffab4f:0xff6f28,Math.cos(a)*rho,k*(j%6)*.4,Math.sin(a)*rho,w,w*2.3,w,t*8,a);
        }
      }
    }
    for(let i=used;i<clouds.length;i++)clouds[i].visible=false;
  };
}
