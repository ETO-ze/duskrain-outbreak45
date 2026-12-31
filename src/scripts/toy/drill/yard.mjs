// The "Helix" reclamation yard. Generated from primitives and painted
// surfaces; no external map, skybox or writable texture cache is needed.
import * as T from 'three';
import {builder,plane,texture,seed} from './shapes.mjs';
import {WALL} from './sim.mjs';

const pi=Math.PI;
const tau=2*pi;
function type(c,txt,x,y,size,color,align='center',bold=900){
  c.font=bold+' '+size+'px "Arial Black","Arial",sans-serif';
  c.textAlign=align;c.fillStyle=color;c.fillText(txt,x,y);
}
function noise(c,w,h,amount,factor=.09){
  const random=seed(1138);
  for(let i=0;i<amount;i++){
    c.fillStyle=random()<.5?'#ffffff':'#080a10';
    c.globalAlpha=random()*factor;
    c.fillRect(random()*w,random()*h,random()*2+1,random()*2+1);
  }
  c.globalAlpha=1;
}
function panels(c,w,h,night,i){
  const accent=night?'#bcf868':'#ffae44',ink=night?'#182f38':'#1f3543';
  c.fillStyle=night?'#112731':'#bdc9c9';c.fillRect(0,0,w,h);
  c.fillStyle=night?'#203c40':'#dce2df';c.fillRect(0,0,w,h*.62);
  c.fillStyle=ink;c.fillRect(0,h*.62,w,h*.38);
  for(let j=0;j<9;j++){
    c.fillStyle='#0b1d2824';c.fillRect(128*j,0,3,h);
    c.fillStyle='#ffffff36';c.fillRect(128*j+3,0,2,h);
  }
  for(let j=0;j<7;j++){c.fillStyle='#081a221b';c.fillRect(0,j*92,w,2);}
  c.save();c.transform(1,0,-.27,1,115,0);c.fillStyle=night?'#203c40':'#c8d4d4';
  c.fillRect(0,0,324,h*.62);c.fillStyle=night?'#435340':'#ef922b';
  c.fillRect(300,0,31,h*.62);c.fillRect(337,0,9,h*.62);c.restore();
  const text=night?'#a5dbbc':'#223945';
  type(c,('0'+(i+1)).slice(-2),174,220,188,text);
  type(c,'D U S K R A I N',432,102,28,text,'left');
  type(c,night?'QUARANTINE':'BALLISTICS',432,185,61,text,'left');
  type(c,night?'NIGHT SHIFT   /   CONTAINMENT  ZONE':'TEST FACILITY   /   NORTH DISTRICT',432,233,20,text,'left',600);
  c.fillStyle=accent;c.fillRect(0,h*.62,w,8);
  for(let x=15;x<1024;x+=32){
    c.fillStyle=x%128===15?'#ffe5b7':'#8fa6b0';c.fillRect(x,343,3,x%128===15?25:10);
  }
  for(let x=40;x<1000;x+=260){
    c.fillStyle='#0a1820';c.fillRect(x,393,170,57);
    for(let j=0;j<4;j++){
      c.fillStyle='#455766';c.fillRect(x+3,396+j*13,164,6);
    }
  }
  noise(c,w,h,30000);
}
function floorMap(night,small){
  const dim=small?1024:2048;
  return texture(dim,dim,(c)=>{
    const w=2048,h=2048;c.scale(dim/w,dim/h);
    const random=seed(533),color=night?'#b0fa76':'#ffd370';
    c.fillStyle=night?'#243d45':'#9a9e9e';c.fillRect(0,0,w,h);
    const step=w/24;
    for(let i=0;i<24;i++)for(let j=0;j<24;j++){
      c.fillStyle='rgba(9,25,35,'+random()*.14+')';c.fillRect(step*i,step*j,step,step);
      c.strokeStyle='#23363f5c';c.lineWidth=1;c.strokeRect(step*i,step*j,step,step);
    }
    c.save();c.translate(w/2,h/2);
    function ring(radius,width,stroke,dash=[]){
      c.beginPath();c.setLineDash(dash);c.arc(0,0,radius,0,tau);
      c.strokeStyle=stroke;c.lineWidth=width;c.stroke();c.setLineDash([]);
    }
    ring(867,280,'#1525345e');ring(757,5,'#e7e6d3ae');ring(748,2,color);
    ring(431,2,'#ffffff90',[9,12]);ring(268,23,'#162633c9');
    ring(276,4,color);ring(264,9,'#d4dad75c',[3,10]);
    for(let k=0;k<24;k++){
      c.fillStyle=k%2===0?'#f2f1e08c':'#e1eced62';
      c.fillRect(-1,-734,2,k%2===0?396:95);
      c.fillRect(-2,-422,4,24);
      if(k%2===0){
        c.fillStyle=color;c.fillRect(-15,-655,30,3);
        type(c,String(k/2+1).padStart(2,'0'),0,-615,34,'#eef1debd');
      }
      if(!(k%6)){
        type(c,night?'SUPPLY':'FIRING LINE',0,-311,16,'#e5f0ec');
        c.fillStyle='#eff7f1';c.fillRect(-7,-266,14,27);
      }
      c.rotate(tau/24);
    }
    ring(125,3,'#fcfbeca3');ring(91,2,'#ffffff6e',[5,7]);ring(20,4,color);
    c.restore();noise(c,w,h,95000,.15);
  });
}
export function sky(scene,night){
  const high=new T.Color(night?0x080f23:0x347fbe);
  const low=new T.Color(night?0x4f6679:0xfff3d6);
  const shell=new T.Mesh(new T.SphereGeometry(155,44,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{high:{value:high},low:{value:low},sun:{value:new T.Color(night?0x7499ca:0xffefd1)}},
    vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 v; uniform vec3 high,low,sun;
    void main(){
      vec3 ray=normalize(v);
      float lit=max(dot(ray,normalize(vec3(-.59,.48,-1.))),0.);
      float grad=smoothstep(.035,.62,ray.y);
      vec3 c=mix(low,high,sqrt(grad));
      c+=sun*(.5*pow(lit,18.)+.5*pow(lit,350.)+2.*smoothstep(.99925,.9998,lit));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  }));
  shell.frustumCulled=false;shell.renderOrder=-5;scene.add(shell);
  if(!night){
    const cloud=texture(512,128,(c,w,h)=>{
      const r=seed(341);
      for(let i=0;i<65;i++){
        const x=40+r()*430,y=80+r()*16,sz=Math.min(49,18+Math.sin(x/512*pi)*r()*41);
        const gradient=c.createRadialGradient(x,y,0,x,y,sz);
        gradient.addColorStop(0,'#ffffff43');gradient.addColorStop(1,'#ffffff00');
        c.fillStyle=gradient;c.fillRect(x-sz,y-sz,sz*2,sz*2);
      }
    });
    const random=seed(82);
    for(let i=0;i<12;i++){
      const a=i*pi/6;
      const obj=plane(scene,34+random()*48,9+random()*14,cloud,-Math.sin(a)*109,23+random()*28,-Math.cos(a)*109,a,{alpha:true});
      obj.material.fog=false;obj.material.opacity=.55;
    }
  }
  const hills=new T.Group();scene.add(hills);
  for(let layer=0;layer<2;layer++){
    const rnd=seed(367+layer*205),points=[],indices=[],dist=84+layer*20;
    for(let i=0;i<132;i++){
      const a=tau*i/132,h=10+layer*8+5*Math.sin(a*6)+rnd()*7;
      const x=dist*Math.sin(a),z=dist*Math.cos(a);
      points.push(x,-7,z,x+(rnd()-.5)*6,h,z+(rnd()-.5)*6);
      const j=i*2,k=(j+2)%264;indices.push(j,k,j+1,k,k+1,j+1);
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setIndex(indices);geo.computeVertexNormals();
    hills.add(new T.Mesh(geo,new T.MeshLambertMaterial({side:T.DoubleSide,flatShading:true,color:night?0x182132:layer?0x678eaa:0x917a62})));
  }
}

function backdrop(b,night){
  const random=seed(745);
  for(let i=0;i<33;i++){
    const a=tau*i/33,r=33+random()*24,h=4+random()*9;
    b.at(-Math.sin(a)*r,0,-Math.cos(a)*r,a);
    b.box(night?0x233840:0x99a2a8,0,h/2,0,6+random()*4,h,7);
    b.box(0x465564,0,h,0,8.9,.45,7.6);
    b.box(0x354755,0,h-2,3.6,6.6,1.65,.18);
    for(let j=0;j<5;j++){
      b.box(night&&random()>.55?0xa8d6c2:0x667e86,2.6-j*1.3,h-2,3.78,1.08,1.18,.2);
    }
    if(i%4===0){
      b.tube(0x64798d,0,h+2,0,3.8,4,3.8);
      b.tube(0xe1e4d7,0,h+3.5,0,3.93,.42,3.93);
      b.tube(0x485963,0,h+4,0,4,.22,4);
      b.tube(0x566879,0,h+5.9,0,.18,3.7,.18);
      b.glow(0xff594a,0,h+7.87,0,.22,.34,.22);
    }
  }
  // Twin trusses supporting the outboard loading crane.
  for(const a of [-.56,2.48]){
    b.at(-Math.sin(a)*37,0,-Math.cos(a)*37,a+.28);
    const paint=night?0x9c6135:0xe28a2e;
    for(let side=-1;side<=1;side+=2){
      for(const f of [-1,1])b.box(paint,side,9,f,.2,18,.2);
      for(let k=0;k<12;k++)b.box(paint,side,k*1.48,0,.15,.16,2.6,(k%2?1:-1)*.65);
      for(const y of [17.4,18.6])b.box(paint,-5,y,side*.82,29,.16,.16);
      for(let k=0;k<18;k++)b.box(paint,8.7-k*1.6,18,side*.82,.12,2.18,.13,0,0,(k%2?1:-1)*.91);
    }
    b.box(0x283c4c,1.6,16.1,0,3.4,2.2,2.4);
    b.box(0xb4c8cc,1.7,16.25,1.2,2.4,1.1,.12);
    b.box(0x4c555b,7.8,17.3,0,3,3,2);
    b.box(0x18262c,-10,14,0,.054,7,.054);b.box(paint,-10,10.5,0,.56,.66,.44);
  }
}
export function makeYard(scene,night,small){
  scene.fog=new T.FogExp2(night?0x233246:0xd0dce2,night?.021:.0148);
  sky(scene,night);
  const ground=plane(scene,45,45,floorMap(night,small),0,0,0,0,{lit:true});
  ground.rotation.x=-pi/2;
  const hemi=new T.HemisphereLight(night?0x93c9f7:0xf0fbff,night?0x466567:0xe1ba8a,night?1.48:1.68);
  const sun=new T.DirectionalLight(night?0x9ad0fa:0xfff6dc,night?1.85:2.22);
  sun.position.set(-21,32,18);sun.castShadow=true;
  sun.shadow.mapSize.setScalar(small?1024:2048);sun.shadow.bias=-.0004;sun.shadow.normalBias=.032;
  Object.assign(sun.shadow.camera,{left:-24,right:24,bottom:-24,top:24,near:.5,far:89});
  sun.shadow.camera.updateProjectionMatrix();scene.add(hemi,sun);
  const b=builder(scene);
  backdrop(b,night);
  const rib=night?0x263841:0xbecacc,steel=night?0x17313a:0x405568;
  const accent=night?0x8ca34a:0xee972a;
  const signal=night?0xc1ff7c:0xffdb84;
  const radius=20.3;
  for(let i=0;i<12;i++){
    const angle=-i*pi/6,s=Math.sin(angle),c=Math.cos(angle);
    const map=texture(small?512:1024,small?256:512,(p,w,h)=>{
      p.scale(w/1024,h/512);panels(p,1024,512,night,i);
    });
    plane(scene,10.87,5.44,map,-s*radius,2.72,-c*radius,angle);
    b.at(-s*radius,0,-c*radius,angle);
    b.box(rib,0,2.65,-.48,11,5.5,.84);
    b.box(steel,0,5.44,0,11.16,.44,1.42);b.box(0x637480,0,5.73,0,11.17,.19,1.42);
    b.box(steel,0,.17,.07,10.95,.34,.38);
    b.box(rib,5.18,3.0,.55,.55,6.22,.98,-.105);
    b.box(steel,5.18,.95,1.01,.93,1.9,1.15,-.18);
    b.box(accent,5.18,2.05,1.01,.85,.44,.86,-.18);
    b.glow(signal,5.18,3.97,1.05,.12,2,.1,-.105);
    b.box(steel,0,4.92,.23,3.4,.18,.36);
    b.glow(night?0x90e4c7:0xfff9d3,0,4.91,.42,3.12,.064,.04);
    const top=i%3===1?8.5:5.85;
    if(i%3===1){
      b.box(steel,0,7,-.83,8.35,2.5,3.1);
      b.box(0x163445,0,7.4,.7,8,1.62,.12);
      for(let v=0;v<6;v++){
        b.box(night&&v===4?0xa88d66:0x54727f,v*1.3-3.25,7.4,.82,1.13,1.31,.08);
      }
      b.box(rib,0,top,-.5,9.2,.3,3.7);
      b.box(accent,0,top-.25,1.1,8.8,.22,.35);
      b.tube(rib,-2,9.3,0,.13,2,.13);
      b.box(steel,-2,10.55,0,1,.72,.2,-.32);
      b.glow(0xff5f4e,-2.45,10.9,0,.14,.14,.14);
    }
    for(const y of [top+.45,top+.9])b.box(steel,0,y,.35,10.87,.05,.05);
    for(let j=0;j<=6;j++)b.box(steel,-5.4+j*1.8,top+.47,.35,.055,1,.055);
    if(i%2===0){
      b.box(steel,-4.3,7.7,0,.16,4.6,.18);
      b.box(steel,-4.3,9.68,0,1.74,.85,.34);
      for(let j=-1;j<=1;j++)b.glow(night?0xf2fea8:0xf3f9fa,-4.3+j*.53,9.66,.19,.41,.62,.09);
    }
    if(night){
      b.glow(i%3?0xb4fe6e:0xff622e,0,.34,.29,8.7,.055,.04);
      if(i%3===0){
        const lamp=new T.PointLight(i===0?0xb0fc60:0xfc7028,18,12,1.8);
        lamp.position.set(-s*16,3,-c*16);scene.add(lamp);
      }
    }
  }
  b.global();
  b.commit();
  return recoilBoard(scene);
}
function recoilBoard(scene){
  let ctx;
  const map=texture(2048,1024,c=>{ctx=c;});
  const panel=plane(scene,15.5,7.6,map,0,3.8,WALL);
  panel.visible=false;
  const X=x=>1024+x*2048/15.5,Y=y=>1024-y*1024/7.6;
  function clear(){
    const c=ctx;
    c.fillStyle='#1b303e';c.fillRect(0,0,2048,1024);
    for(let i=0;i<=62;i++){
      c.fillStyle=i%4===0?'#42606f':'#293f4d';c.fillRect(X((i-31)/4),0,2,1024);
      c.fillRect(0,Y(i/4),2048,2);
    }
    type(c,'D U S K R A I N     /     P A T T E R N    L A B',1024,72,31,'#c6e2eb');
    for(const x of [-5,0,5]){
      for(const r of [.12,.3,.6,1]){
        c.strokeStyle='#7b9aa3';c.lineWidth=2;c.beginPath();c.arc(X(x),Y(1.62),r*133,0,tau);c.stroke();
      }
      c.fillStyle='#ffe6a3';c.fillRect(X(x)-4,Y(1.62)-4,8,8);
      type(c,x===0?'00':x<0?'−05':'+05',X(x),986,27,'#cfdee6');
    }
    map.needsUpdate=true;
  }
  function mark(m){
    const c=ctx;
    c.fillStyle='#0a1019';c.strokeStyle=m.classic?'#ffb443':'#76e3ff';c.lineWidth=3;
    c.beginPath();c.arc(X(m.x),Y(m.y),7.5,0,tau);c.fill();c.stroke();
    type(c,String(m.n),X(m.x)+10,Y(m.y)-8,19,'#fff','left');map.needsUpdate=true;
  }
  return {clear,mark,toggle(show){panel.visible=show;if(show)clear();}};
}
