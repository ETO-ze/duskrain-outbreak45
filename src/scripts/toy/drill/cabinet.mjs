import * as T from 'three';
import {demonstration} from './demonstration.mjs';
import {powerEffects} from './power-effects.mjs';
import {forms} from './mutations.mjs';
import {texture,seed,releaseScene} from './shapes.mjs';

// The inspection camera borrows the match renderer. Its optical centre
// follows the free rectangle between the launch panel and the role list.
export function cabinet(renderer,hive){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.02,42);
  const random=seed(92);
  const bg=texture(980,600,(c,w,h)=>{
    const grad=c.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#09131e');grad.addColorStop(.5,'#203342');
    grad.addColorStop(.72,'#182c38');grad.addColorStop(1,'#071017');
    c.fillStyle=grad;c.fillRect(0,0,w,h);
    for(let i=0;i<52;i++){
      const x=random()*w,j=random()*80;
      c.fillStyle=i%2?'#18253238':'#a8c8db09';c.fillRect(x,0,j,h*.76);
    }
    c.strokeStyle='#8eb4c315';c.lineWidth=1;
    for(let i=-1;i<22;i++){
      c.beginPath();c.moveTo(i*63,h*.26);c.lineTo(i*63-88,h*.74);c.stroke();
    }
    for(let i=0;i<120000;i++){
      c.fillStyle=i%2?'#9ccaff08':'#000d210c';c.fillRect(random()*w,random()*h,1.2,1);
    }
  });
  scene.background=bg;
  // Reuse the two small in-package stills. A preview never starts a second
  // world download, allocates a WebGL context or reads the screen back.
  let backdrop='',ended=false;
  function background(id){
    if(!id||id===backdrop)return;
    backdrop=id;
    const img=new Image();
    img.onload=()=>{
      if(ended||id!==backdrop)return;
      const {width:w,height:h}=bg.image,c=bg.image.getContext('2d');
      const scale=Math.max(w/img.width,h/img.height)*1.035;
      c.save();c.filter='blur(3px) saturate(.71)';
      c.drawImage(img,(w-img.width*scale)/2,(h-img.height*scale)/2,img.width*scale,img.height*scale);
      c.filter='none';
      const haze=c.createLinearGradient(0,0,0,h);
      haze.addColorStop(0,'#031019a3');haze.addColorStop(.33,'#112a3f76');
      haze.addColorStop(.66,'#213c5173');haze.addColorStop(.83,'#081723d6');haze.addColorStop(1,'#07131afa');
      c.fillStyle=haze;c.fillRect(0,0,w,h);
      const tint=c.createRadialGradient(.55*w,.48*h,42,.55*w,.48*h,.5*w);
      tint.addColorStop(0,'#83c4de1c');tint.addColorStop(.57,'#0b1d2b56');tint.addColorStop(1,'#08131cba');
      c.fillStyle=tint;c.fillRect(0,0,w,h);c.restore();bg.needsUpdate=true;
    };
    img.src='./assets/siege-'+id+'.webp';
  }
  const key=new T.DirectionalLight(0xffe3c2,3.04),edge=new T.DirectionalLight(0xe4ffdf,3.56);
  key.position.set(-2.75,4.07,2.18);edge.position.set(1.6,2.12,-3);
  if(hive.template){
    renderer.shadowMap.enabled=true;
    key.castShadow=true;key.target.position.set(0,1,0);scene.add(key.target);
    Object.assign(key.shadow.camera,{left:-1.35,right:1.35,top:1.35,bottom:-1.35,near:.2,far:9});
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.005;key.shadow.bias=-.00013;key.shadow.radius=2;
  }
  const fill=new T.DirectionalLight(0xb3daff,.71);
  fill.position.set(4,1,2);
  scene.add(key,edge,fill,new T.HemisphereLight(0xc0e1ff,0x657990,.82));
  const haze=texture(256,256,(c,w,h)=>{
    const q=c.createRadialGradient(128,128,0,128,128,128);
    q.addColorStop(0,'#fff');q.addColorStop(.44,'#ffffff85');q.addColorStop(1,'#ffffff00');
    c.fillStyle=q;c.fillRect(0,0,w,h);
  });
  const aura=new T.Sprite(new T.SpriteMaterial({
    map:haze,transparent:true,opacity:.247,depthWrite:false,blending:T.AdditiveBlending
  }));
  aura.scale.set(3.9,4.6,1);aura.position.set(0,1.26,-.76);scene.add(aura);
  const stage=texture(768,768,(c,w,h)=>{
    c.translate(w/2,h/2);
    const v=c.createRadialGradient(0,0,0,0,0,w/2);
    v.addColorStop(0,'#090d1299');v.addColorStop(.29,'#060a11b5');v.addColorStop(1,'#11202c00');
    c.fillStyle=v;c.fillRect(-w/2,-h/2,w,h);
    for(const r of [161,177,211,246]){
      c.strokeStyle=r===177?'#b8e4f6c7':'#9ec5d287';c.lineWidth=r===177?3:1;
      c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
    }
    for(let i=0;i<120;i++){
      c.rotate(Math.PI/60);c.fillStyle=i%10?'#baa9b566':'#cee8eccc';c.fillRect(182,-1,i%10?5:18,2);
    }
  });
  const pad=new T.Mesh(new T.PlaneGeometry(3.6,3.6),new T.MeshBasicMaterial({map:stage,transparent:true,depthWrite:false}));
  pad.rotation.x=-Math.PI/2;scene.add(pad);
  const shadow=new T.Mesh(new T.PlaneGeometry(1.48,.94),new T.MeshBasicMaterial({
    map:haze,color:0x000000,transparent:true,depthWrite:false,opacity:.78
  }));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.006;scene.add(shadow);
  const dustData=Array.from({length:154},()=>[random()*4-2,random()*3-.3,random()*1.7-1.4]).flat();
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(dustData,3));
  const dust=new T.Points(geo,new T.PointsMaterial({size:.013,map:haze,transparent:true,opacity:.64,depthWrite:false}));
  scene.add(dust);
  const demo=demonstration();
  let effects,model,last=0,spin=0,size=null;
  function position(bounds,close=false,evolution=0){
    size=bounds;
    const width=renderer.domElement.clientWidth,height=renderer.domElement.clientHeight;
    const ratio=width*bg.image.height/Math.max(1,height*bg.image.width);
    bg.repeat.set(Math.min(1,ratio),Math.min(1,1/ratio));
    bg.offset.set((1-bg.repeat.x)*.5,(1-bg.repeat.y)*.5);
    const cx=bounds.left+bounds.width*.5,cy=bounds.top+bounds.height*.5;
    const span=close?Math.max(1.265*height/Math.max(1,bounds.height),1.29*height/Math.max(1,bounds.width)):Math.max(2.29*height/Math.max(1,bounds.height),(hive.template?.park?2.23:1.93)*height/Math.max(1,bounds.width));
    const magnify=1+[0,.136,.218][evolution];
    const z=.5*span*magnify/Math.tan(camera.fov*Math.PI/360);
    const level=(close?1.338:.948)*(evolution?1.123:1);
    camera.position.set(0,level+.082+z*.061,z);camera.lookAt(0,level,0);
    camera.setViewOffset(width,height,width/2-cx,height/2-cy,width,height);
    camera.updateProjectionMatrix();last=0;
  }
  function draw(id,t,rotation,pose={}){
    const newModel=model?.id!==id;
    if(!size||last&&!newModel&&rotation===spin&&t-last<1000/35)return;
    if(newModel){
      model?.dispose();
      model=hive.make(scene,id);
      const tint=forms[id].color;
      const dye=new T.Color(tint);
      edge.color.set(0xcee1ef).lerp(dye,.29);
      aura.material.color.set(0xc8daef).lerp(dye,.21);
      dust.material.color.set(0xadd4e2);
    }
    const dt=last?Math.min(.1,(t-last)*.001):.016;
    spin=rotation;last=t;
    const look=Math.PI+.32+spin+Math.sin(t*.00059)*.158;
    const show=demo(id,t*.001,look,pose.showPower);
    const actor=show?.g.p??{x:0,y:0,z:0,i:0,look,grounded:true,...pose};
    if(show&&pose.mother!==undefined){
      actor.mother=pose.mother;actor.apex=pose.apex;actor.presentation=pose.presentation;
    }
    model.update(actor,t*.001,dt,true);
    if(show)effects??=powerEffects(scene,true);
    effects?.draw({bio:show??{players:[],spores:[]}});
    dust.rotation.y=t*.000066;dust.position.y=Math.sin(t*.00047)*.13;
    renderer.clear();renderer.render(scene,camera);
    hive.warm();
  }
  function dispose(){ended=true;model?.dispose();effects?.dispose();key.shadow.dispose();releaseScene(scene);bg.dispose();}
  return {position,draw,dispose,background};
}
