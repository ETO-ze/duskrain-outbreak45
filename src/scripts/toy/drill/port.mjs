import * as T from 'three';
import {builder,plane,texture,seed} from './shapes.mjs';
import {structures,WIDTH,DEPTH} from './port-zone.mjs';
import {sky} from './yard.mjs';

const pi=Math.PI;
function writing(c,value,x,y,size,color='#c8eced',align='center'){
  c.fillStyle=color;c.font='900 '+size+'px "Microsoft YaHei",Arial,sans-serif';c.textAlign=align;c.fillText(value,x,y);
}
function deckArt(){
  return texture(1024,1024,(c,w,h)=>{
    const r=seed(555);
    c.fillStyle='#465464';c.fillRect(0,0,w,h);
    for(let i=0;i<10;i++)for(let j=0;j<10;j++){
      c.fillStyle='rgba(15,33,46,'+r()*.14+')';c.fillRect(i*102,j*102,102,102);
      c.strokeStyle='#1929356a';c.lineWidth=1;c.strokeRect(i*102,j*102,102,102);
    }
    c.fillStyle='#a6b89b';
    for(let k=0;k<24;k++)c.fillRect(116,k*43,4,29);
    c.fillStyle='#c99c49';c.fillRect(127,0,6,h);c.fillRect(721,0,6,h);
    for(let j=0;j<64;j++)c.fillRect(736,j*16,18,6);
    for(let i=0;i<36000;i++){
      c.fillStyle=r()<.5?'#131d2524':'#c7d0dc13';
      c.fillRect(r()*w,r()*h,r()*4,r()*4);
    }
  },3);
}
function paintCargo(scene,s,map){
  const w=s.x2-s.x1,h=s.z2-s.z1,z=(s.z1+s.z2)*.5,x=(s.x1+s.x2)*.5;
  for(const k of [-1,1]){
    const front=w>=h;
    plane(scene,Math.min(Math.max(w,h)*.72,3.8),s.h*.65,map,
      x+(front?0:k*(w*.5+.076)),s.h*.51,z+(front?k*(h*.5+.076):0),
      front?(k<0?pi:0):pi*.5*k,{alpha:true});
  }
}
function stamp(index){
  const variant=index!==2;
  return texture(512,192,c=>{
    const color=variant?'#d8e4e1':'#302d24';
    const panel=variant?'#142939c9':'#f3d592c4';
    c.fillStyle=panel;c.fillRect(18,54,116,85);
    writing(c,variant?'09':'↑↑',75,115,53,color);
    writing(c,variant?'D U S K R A I N':'FRAGILE',156,88,31,color,'left');
    writing(c,variant?'D R S U   4 8 3 1 2 7   6':'HANDLE  WITH  CARE',156,124,18,color,'left');
    for(let j=0;j<16;j++){
      c.fillStyle=color;c.fillRect(412+j*4,138,j%3?1:3,23);
    }
    c.globalAlpha=.48;
    c.fillStyle=color;c.fillRect(18,147,348,2);
  });
}
// The steel dressing shares one repeat tile across the whole port.
// Project in metres so the same scratches work on narrow ribs and hangars.
function weather(scene){
  const map=texture(512,512,(c,w,h)=>{
    const rnd=seed(1738);c.fillStyle='#f3f4f6';c.fillRect(0,0,w,h);
    for(let i=0;i<100;i++){
      c.fillStyle=rnd()>.5?'#38322908':'#fff9e209';
      c.fillRect(rnd()*w,0,1+rnd()*9,h);
    }
    for(let i=0;i<200;i++){
      const x=rnd()*w,y=rnd()*h;
      const g=c.createLinearGradient(x,y,x,y+80);
      g.addColorStop(0,'#2a211311');g.addColorStop(1,'#503b2600');
      c.fillStyle=g;c.fillRect(x,y,1+rnd()*10,80);
    }
    for(let i=0;i<28500;i++){
      const x=rnd()*w,y=rnd()*h;
      c.fillStyle=rnd()>.49?'#25303d26':'#ffffff66';c.fillRect(x,y,rnd()*2+.5,rnd()*2+.5);
    }
    for(let i=0;i<50;i++){
      const x=rnd()*w,y=rnd()*h;
      c.save();c.translate(x,y);c.rotate(rnd()*3);
      c.fillStyle='#51525a44';c.fillRect(0,0,rnd()*44,.85);
      c.fillStyle='#ffffffaa';c.fillRect(0,1,rnd()*26,.8);
      c.restore();
    }
    for(let y=0;y<h;y+=256){
      c.fillStyle='#283a4c48';c.fillRect(0,y,w,2);
      c.fillStyle='#ffffff';c.fillRect(0,y+2,w,2);
      for(let x=13;x<w;x+=64){
        c.fillStyle='#26303d83';c.beginPath();c.arc(x,y+8,2.4,0,2*Math.PI);c.fill();
        c.fillStyle='#ffffff';c.fillRect(x-1,y+6.5,2,1.5);
      }
    }
  },1);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  for(const part of scene.children){
    if(!part.isInstancedMesh||!part.material.isMeshLambertMaterial)continue;
    part.material.map=map;part.material.color.setScalar(1.13);
    part.material.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
        #include <uv_vertex>
        vec3 pt = (instanceMatrix * vec4(position,1.0)).xyz;
        vec3 n = abs(normalize(mat3(instanceMatrix) * normal));
        vMapUv = (n.y > .67 ? pt.xz : n.x > .67 ? pt.zy : pt.xy) * .43;
      `);
    };
  }
}
function groundShade(scene){
  const ao=texture(1024,1024,(c,w,h)=>{
    c.translate(w/2,h/2);c.scale(w/(2*WIDTH),h/(2*DEPTH));
    for(const {x1,x2,z1,z2,axis} of structures){
      if(axis)continue;
      const d=x2-x1,q=z2-z1;
      for(let j=0;j<15;j++){
        const spread=.056+j*j*.007;
        c.fillStyle=j<5?'#03071620':'#04081d08';
        c.fillRect(x1-spread,z1-spread,d+spread*2,q+spread*2);
      }
    }
    for(const [x,z,r,col] of [[-20,-5,8,'#5bdbff48'],[11,13,11,'#e5a76b4f'],[-14,1,7,'#8feca339'],[0,9,7,'#b8dffd36']]){
      const f=c.createRadialGradient(x,z,0,x,z,r);f.addColorStop(0,col);f.addColorStop(1,'#171e3400');
      c.fillStyle=f;c.fillRect(x-r,z-r,r*2,r*2);
    }
    c.lineWidth=.08;c.strokeStyle='#eed384a1';
    for(const [x,z,dir] of [[-21,0,0],[7,1,0],[18,-6,Math.PI],[-16,-1,Math.PI],[.5,13,Math.PI/2]]){
      c.save();c.translate(x,z);c.rotate(dir);
      for(let j=0;j<3;j++){
        c.beginPath();c.moveTo(-.65,.46*j);c.lineTo(0,.46*j-.32);c.lineTo(.65,.46*j);c.stroke();
      }
      c.restore();
    }
  });
  const mesh=plane(scene,WIDTH*2,DEPTH*2,ao,0,.009,0,0,{alpha:true});
  mesh.rotation.x=-pi/2;mesh.material.depthWrite=false;
}
function cargo(b,s){
  const dx=s.x2-s.x1,dz=s.z2-s.z1;
  const w=Math.max(dx,dz),d=Math.min(dx,dz),h=s.h;
  const paint=s.kind==='supply'?0x96836a:s.x1>0?0x984733:0x2e6576;
  const rib=s.kind==='supply'?0xc6b48e:0x293a46;
  b.at(s.x1+dx/2,0,s.z1+dz/2,dx<dz?pi/2:0);
  b.box(paint,0,h/2,0,w,h,d);
  for(const sign of [-1,1]){
    for(const k of [.105,h-.105]){
      b.box(rib,0,k,sign*d/2,w,.19,.12);
      b.box(rib,sign*w/2,k,0,.16,.18,d);
    }
    for(let x=-w/2+.18;x<w/2;x+=.41)b.box(paint,x,h/2,sign*d/2,.18,h-.4,.11);
    for(let j=-1;j<=1;j++){
      b.box(rib,sign*w/2,h/2,j*d*.373,.165,h,.075);
    }
    const end=sign*(w*.5+.037);
    for(const q of [-1,1]){
      b.tube(0x87949a,end,h*.49,d*.239*q,.051,h-.21,.051);
      for(const y of [.235,h-.225,h*.43]){
        b.box(0x495460,end,y,d*.239*q,.14,.086,.185);
        b.box(0xa5b7b8,end+sign*.062,y,d*.239*q,.025,.035,.125);
      }
      b.box(0x999995,end+sign*.068,.45,d*q*.19,.065,.049,.47);
      b.box(rib,q*(w*.5-.081),h*.5,sign*d/2,.143,h,.17);
      for(const y of [.092,h-.088]){
        b.box(0x344550,q*(w*.5-.079),y,sign*(d*.5-.055),.235,.19,.24);
        b.box(0x0f1e2b,q*(w*.5-.079),y,sign*(d*.5+.067),.11,.068,.012);
      }
    }
    if(s.kind==='supply'){
      for(const p of [-.26,.26]){
        b.box(0x403b31,w*p,h*.5,sign*d*.5,.087,h,.168);
        b.box(0xcbb498,w*p,h*.68,sign*(d*.5+.09),.121,.18,.032);
      }
    }else{
      b.glow(s.x1>0?0xef9063:0x7ec7e9,-w*.33,h-.11,sign*(d*.5+.079),w*.17,.045,.04);
      for(let j=0;j<6;j++)b.box(j%2?0xf4ac35:0x292c2c,w*.413+j*.054,h*.5,sign*(d*.5+.069),.07,.228,.022,0,0,-.37);
    }
    b.box(0xd4d1b7,sign*w/2,h*.63,.18,.19,.35,.46);
    b.box(0xd4984f,w*.28,h*.78,sign*(d/2+.069),w*.18,.16,.035);
  }
  for(let x=-w/2+.1;x<w/2;x+=.46)b.box(paint,x,h,0,.21,.033,d);
}
function ramp(scene,b,s){
  const {x1,x2,z1,z2,h,axis}=s;
  const alongX=axis.includes('x'),length=alongX?x2-x1:z2-z1;
  const width=alongX?z2-z1:x2-x1,angle=alongX?-pi/2:axis==='-z'?0:pi;
  const slope=Math.atan2(h,length),span=Math.hypot(h,length);
  b.at((x1+x2)/2,0,(z1+z2)/2,angle);
  const shape=new T.Shape();shape.moveTo(-length/2,-.06);shape.lineTo(length/2,-.06);shape.lineTo(length/2,h);shape.closePath();
  const geo=new T.ExtrudeGeometry(shape,{depth:width,bevelEnabled:false});
  const obj=new T.Mesh(geo,new T.MeshLambertMaterial({color:0x394f62}));
  geo.translate(0,0,-width/2);
  obj.position.set((x1+x2)/2,0,(z1+z2)/2);obj.rotation.y=angle+pi/2;obj.castShadow=obj.receiveShadow=true;scene.add(obj);
  for(const sign of [-1,1]){
    b.box(0xe4b269,sign*(width/2-.16),h/2+.01,0,.21,.025,span,slope);
    b.glow(0xf6c571,sign*(width/2-.12),h/2+.035,0,.048,.018,span,slope);
  }
  for(let i=0;i<19;i++){
    const t=(i+.5)/19;
    b.box(i%4?0x596674:0x8699a0,0,t*h+.022,length*(.5-t),width-.44,.048,.21,slope);
  }
}
function platform(scene,b,s){
  const {x1,x2,z1,z2,h,label}=s,w=x2-x1,d=z2-z1,x=x1+w/2,z=z1+d/2;
  const color=label.startsWith('A')?0x368198:label==='B'?0xa05e33:0x59687c;
  b.at(x,0,z,0);
  b.box(0x38546a,0,h/2,0,w,h,d);
  b.box(0x88969d,0,h-.13,0,w+.04,.26,d+.04);
  for(const a of [-1,1]){
    b.box(color,0,h*.58,a*d/2,w,h*.63,.08);
    b.box(color,a*w/2,h*.58,0,.08,h*.63,d);
    b.box(0xdaa253,0,h-.19,a*d/2,w,.13,.13);
    b.box(0xdaa253,a*w/2,h-.19,0,.13,.13,d);
    for(let i=-w/2+.13;i<w/2;i+=2)b.box(0x2c3c48,i,h/2,a*d/2,.2,h,.23);
    for(let i=-d/2+.15;i<d/2;i+=2)b.box(0x2c3c48,a*w/2,h/2,i,.23,h,.2);
    b.glow(0x8dd4de,0,h-.31,a*(d/2+.061),w-.3,.033,.037);
    b.glow(0x8dd4de,a*(w/2+.061),h-.31,0,.037,.033,d-.3);
  }
  if(!label)return;
  const id=texture(512,256,c=>{
    c.fillStyle='#182832';c.fillRect(0,0,512,256);c.fillStyle='#ecb058';c.fillRect(0,0,14,256);
    writing(c,label,102,170,label.length>1?102:138,'#ffcf7f');writing(c,'NO. 09',346,110,58);
    writing(c,'HOLD   /   SECTOR',347,166,28,'#97c2cd');
  });
  const side=z>0?-1:1;
  plane(scene,3.45,1.72,id,x+(label==='A'?1.8:label==='B'?3.3:label==='C'?-2.2:0),h*.55,z+side*(d/2+.15),side>0?0:pi);
  const floor=plane(scene,3.4,1.7,id,x,h+.022,z,0);
  floor.rotation.x=-pi/2;
}
function dock(scene,b){
  const rng=seed(716),navy=0x273849,beam=0x647983;
  const brand=texture(1024,256,c=>{
    c.fillStyle='#141f2b';c.fillRect(0,0,1024,256);
    c.fillStyle='#efa741';c.fillRect(0,0,192,256);
    writing(c,'09',96,167,120,'#202b39');
    writing(c,'九 号 港',617,128,94);
    writing(c,'D U S K R A I N    /    E A S T   T E R M I N A L',617,196,26,'#ebad60');
  });
  for(let i=0;i<4;i++){
    const a=i*pi/2,d=(i%2?WIDTH:DEPTH),w=(i%2?DEPTH:WIDTH)*2;
    const s=Math.sin(a),c=Math.cos(a);
    b.at(-s*d,0,-c*d,a);
    b.box(navy,0,1.03,-.31,w+.6,2.06,.64);
    for(let j=-w/2+.1;j<w/2;j+=3){
      b.box(beam,j,1.48,0,.14,3,.14);
      b.glow(j%3<1?0xe37e45:0x82c4d4,j,2.98,0,.122,.14,.11);
    }
    for(const y of [2.1,2.52,2.94])b.box(beam,0,y,0,w,.055,.055);
    if(i===1||i===3){
      for(let j=0;j<16;j++){
        const x=-45+rng()*90,h=7+rng()*20,z=-28-rng()*30;
        b.box(0x243447,x,h/2,z,6,h,8);b.box(0x425265,x,h,z,6.6,.4,8.6);
        for(let k=0;k<h/3;k++)for(let n=0;n<3;n++)if(rng()>.35)
          b.glow(rng()>.65?0xf7cc8c:0x6597aa,x-2+2*n,k*3+1,z+4.02,1.3,.76,.084);
      }
    }
    const roof=i===1?6.4:i===2?8.75:10;
    const clad=i===0?0x536977:0x455363;
    b.box(clad,0,roof/2,-5.3,w-1,roof,6.8);
    b.box(navy,0,roof+.1,-4.2,w,.52,8.1);
    b.box(0x965842,0,4.63,-1.85,w-.8,.55,.32);
    for(let j=-w/2+1;j<w/2-1;j+=2){
      b.box(beam,j,roof/2,-1.79,.135,roof,.34);
      if(roof>7){
        b.box(0x1e2e39,j+.8,7.55,-1.79,1.84,1.94,.23);
        b.box(rng()>.8?0xbb9e69:0x57717d,j+.8,7.55,-1.64,1.58,1.61,.07);
      }
    }
    if(i===0||i===2){
      plane(scene,12.8,3.2,brand,-s*(d+1.19),7.9,-c*(d+1.19),a);
      for(const x of [-19,-12,11,20]){
        b.box(0x24384a,x,4.12,-1.34,5.4,7.9,.45);
        for(let j=0;j<23;j++)b.box(0x536272,x,1.8+j*.27,-1.08,5,.21,.12);
        b.glow(0xffc271,x,8.24,-1,4.85,.092,.16);
      }
    }
    for(const x of [-18,0,18]){
      b.tube(beam,x,5.6,-.6,.155,11.2,.155);b.box(navy,x,11.15,-.56,2.22,.76,.39);
      for(let j=-2;j<=2;j++)b.glow(x?0xcbefff:0xffce82,x+.405*j,11.1,-.29,.32,.56,.19);
    }
    if(i!==1){
      const side=i===2?-1:1;
      for(const sign of [-1,1]){
        b.box(0x9c6936,side*13+sign*2,10,-12,.42,20,.49,0,0,sign*-.11);
        b.box(0xd4903d,side*9,19+sign*.7,-12,30,.175,.89);
      }
      b.box(navy,side*13,17.25,-12,4.5,2.5,2.2);
      b.box(0xa48f67,side*13,17.44,-10.88,3.4,1.43,.12);
      for(let j=0;j<19;j++)b.box(0xc88a45,side*(j*1.5-4.8),19,-12,.14,2.1,.17,0,0,(j%2?1:-1)*.83);
      for(const x of [-1.5,1.5])b.box(navy,x,15.2,-12,.07,7.2,.08);
      b.box(0x9c4c34,0,12,-12,4.93,2,2);
      b.glow(0xff7457,side*24,19.98,-12,.25,.31,.27);
    }
  }
}
export function makePort(scene,small){
  scene.fog=new T.FogExp2(0x344556,.017);
  sky(scene,true);
  const floor=plane(scene,WIDTH*2,DEPTH*2,deckArt(),0,0,0,0,{lit:true});floor.rotation.x=-pi/2;
  groundShade(scene);
  const key=new T.DirectionalLight(0xb8dcff,2.45);key.position.set(30,48,5);
  key.castShadow=true;key.shadow.mapSize.setScalar(small?1024:2048);
  key.shadow.bias=-.0003;key.shadow.normalBias=.035;
  Object.assign(key.shadow.camera,{left:-34,right:34,bottom:-31,top:31,near:1,far:115});key.shadow.camera.updateProjectionMatrix();
  scene.add(key,new T.HemisphereLight(0xbbddf8,0x71838f,1.61));
  const b=builder(scene);dock(scene,b);
  const stamps=[stamp(0),stamp(2)];
  for(const s of structures){
    if(s.axis)ramp(scene,b,s);
    else if(s.kind==='deck'||s.kind==='bridge')platform(scene,b,s);
    else{cargo(b,s);paintCargo(scene,s,stamps[Number(s.kind==='supply')]);}
  }
  for(const [x,z,col] of [[-16,-15,0x47c7fb],[17,11,0xff8b32],[-19,11,0xb6ff84]]){
    const light=new T.PointLight(col,59,16,1.84);light.position.set(x,6.6,z);scene.add(light);
  }
  b.commit();weather(scene);
  // Soft lens glow is depth-tested, so trailers and buildings obscure it.
  const halo=texture(128,128,c=>{
    const a=c.createRadialGradient(64,64,0,64,64,63);
    a.addColorStop(0,'#fffffff2');a.addColorStop(.18,'#caf2ff6e');
    a.addColorStop(.52,'#a4d4ff27');a.addColorStop(1,'#81abff00');
    c.fillStyle=a;c.fillRect(0,0,128,128);
  });
  const mat=new T.SpriteMaterial({map:halo,transparent:true,opacity:.64,
    blending:T.AdditiveBlending,depthWrite:false});
  for(let i=0;i<4;i++)for(const x of [-18,0,18]){
    const d=(i%2?WIDTH:DEPTH)+.19,a=i*pi/2;
    const sprite=new T.Sprite(mat);
    sprite.position.set(x*Math.cos(a)-d*Math.sin(a),11.1,-d*Math.cos(a)-x*Math.sin(a));
    sprite.scale.set(7.3,5.8,1);scene.add(sprite);
  }
}
