import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {windTrainingZone} from './map28-zone.mjs';
import {picture,panorama} from './scene-textures.mjs';
import {finishSource} from './park-finishes.mjs';
import {ornaments} from './park-detail.mjs';
import {loadWind} from './wind-columns.mjs';
import {installParkHud} from './park-hud.mjs';
import {impacts} from './impacts.mjs';
import {sightHeight} from './siege-motion.mjs';
import {playgroundZone} from './map34-zone.mjs';
import {centreX,centreY} from './map34-brushes.mjs';
import {sectorName} from './sector-info.mjs';
import {stationObstacles} from './station-surfaces.mjs';

export async function openScene(files,id='map34'){
  // The offline material reviewer also calls this with a boolean.
  if(typeof id==='boolean')id=id?'wind':'map34';
  const wind=id==='wind',park=id==='map34',extra=!wind&&!park;
  const data=files.json('world.json'),brushes=files.buffer('brushes.bin');
  const source=extra?null:finishSource(files,wind);
  const [level,lm,treeB,flake,skyMap,fan,paint]=await Promise.all([
    new GLTFLoader().parseAsync(files.buffer('level.glb'),''),
    picture(files,'lightmap0.png'),park?picture(files,'c_mdky_ss1.webp'):null,
    park?picture(files,'snow.png'):null,extra&&!data.sky?null:panorama(files),
    wind||extra&&data.pads?.length?loadWind(files,data,id==='map7'):null,
    extra?import('./sector-light.mjs').then(m=>m.sectorLight(files,id)):null
  ]);
  const zone=extra?(await import('./extra-zone.mjs')).extraZone(brushes,data,id,sectorName(id)):
    (wind?windTrainingZone:playgroundZone)(brushes,data);
  if(extra)zone.paint=paint;
  zone.createHud=installParkHud;
  zone.mount=(scene,small)=>mount(scene,small,zone,data,level.scene,lm,treeB,flake,skyMap,fan,source);
  return zone;
}

// The visible triangles, including the gaps in the railings, decide weapon
// hits and bot line of sight. Only movement uses the BSP player hulls.
function shootingGeometry(room,triangles,height){
  room.updateMatrixWorld(true);
  let vertices=0;
  room.traverse(m=>{if(m.isMesh)vertices+=m.geometry.attributes.position.count;});
  const coords=new Float32Array(vertices*3),ids=new Uint32Array(triangles*3);
  let vi=0,ii=0;
  const point=new T.Vector3();
  room.traverse(m=>{
    if(!m.isMesh)return;
    const {index,attributes:{position}}=m.geometry;
    for(let i=0;i<index.count;i++)ids[ii++]=vi+index.getX(i);
    for(let i=0;i<position.count;i++)point.fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld).toArray(coords,3*vi++);
  });
  return stationObstacles(ids,coords,undefined,height);
}

function snowField(data,sprite){
 const pos=[],speed=[],seed=[];
 let initial=34;
 const rnd=()=>{initial=(initial*1664525+1013904223)>>>0;return initial/4294967296};
 for(const zone of data.snow){
   const [[x0,y0,z],[x1],[,y1]]=zone.corners;
   const n=Math.round(Math.abs((x1-x0)*(y1-y0))*zone.density);
   for(let j=0;j<n;j++){
     pos.push((x0+rnd()*(x1-x0))*.01,rnd()*(z*.01),(y0+rnd()*(y1-y0))*-.01);
     speed.push(.75+1.25*rnd());seed.push(6.28*rnd());
   }
 }
 const geo=new T.BufferGeometry();
 for(const [k,array,size]of [['position',pos,3],['speed',speed,1],['seed',seed,1]])geo.setAttribute(k,new T.Float32BufferAttribute(array,size));
 const material=new T.ShaderMaterial({
   uniforms:{sprite:{value:sprite},secs:{value:0},size:{value:350}},transparent:true,depthWrite:false,
   vertexShader:`attribute float speed;attribute float seed;uniform float secs;uniform float size;varying float opacity;
   void main(){
     vec3 p=position;p.y=mod(p.y-secs*speed,25.4);
     p.x+=0.38*sin(seed+secs*.65);p.z+=0.32*cos(seed*2.+secs*.55);
     vec4 v=modelViewMatrix*vec4(p,1.);
     gl_Position=projectionMatrix*v;gl_PointSize=clamp((.022+.004*seed)*size/max(1.,-v.z),1.,6.);
     opacity=(.35+.05*seed)*smoothstep(.4,3.,-v.z)*(1.-smoothstep(15.,40.,-v.z));}`,
   fragmentShader:`uniform sampler2D sprite;varying float opacity;
   void main(){vec4 c=texture2D(sprite,gl_PointCoord);gl_FragColor=vec4(0.91,0.96,1.,opacity*c.a);}`
 });
 const flakes=new T.Points(geo,material);flakes.frustumCulled=false;return flakes;
}

function mount(scene,small,zone,data,room,lm,treeB,flake,skyMap,fan,source){
 const albedos=new Set();
 const panels=[];
 if(skyMap)skyMap.colorSpace=T.SRGBColorSpace;
 // Match the side images to the unrotated sky cap. The source side faces have blank lower halves.
 const backdrop=new T.Mesh(new T.BoxGeometry(2,2,2),zone.paint?zone.paint.sky(skyMap):new T.ShaderMaterial({
   uniforms:{cube:{value:skyMap}},side:T.BackSide,depthTest:false,depthWrite:false,
   vertexShader:`varying vec3 ray;
    void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
   fragmentShader:`uniform samplerCube cube; varying vec3 ray;
    void main(){
      vec3 d=normalize(ray);vec3 look=vec3(-d.z,d.y,-d.x);
      vec3 upper=textureCube(cube,look).rgb;
      vec3 lower=textureCube(cube,vec3(look.x,-1.04,look.z)).rgb;
      gl_FragColor=vec4(mix(lower,upper,smoothstep(.02,.063,d.y)),1.);
      #include <colorspace_fragment>
    }`
 }));
 backdrop.frustumCulled=false;backdrop.renderOrder=-100;scene.add(backdrop);
 const aniso=small?2:8;
 // The original BSP stores lightmap coordinates in texture space from the top left.
 lm.flipY=false;lm.minFilter=T.LinearFilter;lm.generateMipmaps=false;
 if(treeB){treeB.flipY=false;treeB.colorSpace=T.NoColorSpace;treeB.anisotropy=aniso;}
 const brightness={value:fan?1.27:1.38};
 const alt={value:0};
 let count=0;
 room.traverse(m=>{
   if(!m.isMesh)return;
   const map=m.material.map;map.colorSpace=T.NoColorSpace;map.anisotropy=aniso;
   const tree=m.name==='shengdanshu'&&!!treeB;
   if(!tree&&!m.geometry.attributes.uv1)throw Error('光照坐标缺失 · '+m.name);
   if(zone.paint&&!m.geometry.attributes.normal)m.geometry.computeVertexNormals();
   const surf=zone.paint?zone.paint.material(m,map,lm):new T.ShaderMaterial({
     side:T.DoubleSide,
     uniforms:{albedo:{value:map},atlas:{value:lm},treeAlt:{value:treeB},brightness,toggle:alt},
     vertexShader:`varying vec2 uv0; varying vec2 baked; ${tree?'':'attribute vec2 uv1;'}
       void main(){uv0=uv;baked=${tree?'vec2(0.)':'uv1'};gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
     fragmentShader:`uniform sampler2D albedo; uniform sampler2D atlas; uniform sampler2D treeAlt;
     uniform float toggle;uniform float brightness; varying vec2 uv0;varying vec2 baked;
     void main(){
       vec3 base=texture2D(albedo,uv0).rgb;
       ${tree?'base=mix(base,texture2D(treeAlt,uv0).rgb,toggle); vec3 lum=vec3(.645);':'vec3 lum=texture2D(atlas,baked).rgb;'}
       vec3 rgb=base*lum*brightness;
       vec3 over=max(rgb-.84,vec3(0.));
       rgb=min(rgb,vec3(.84))+.16*(1.-exp(-over/.16));
       gl_FragColor=vec4(rgb,1.);
     }`
   });
   albedos.add(map);m.material.dispose();m.material=surf;
   if(source)panels.push({mesh:m,map,plain:surf,enhanced:null});
   count+=m.geometry.index.count/3;
 });
 if(count!==data.bspTriangles+data.wmdlTriangles)throw Error('地图面数不匹配');
 scene.add(room);
 const snow=flake?snowField(data,flake):null;
 if(snow)scene.add(snow);
 if(fan)scene.add(fan.group);

 room.position.set(-(data.geometry?.width??centreX),0,data.geometry?.depth??centreY);
 if(snow)snow.position.copy(room.position);
 if(fan)fan.group.position.copy(room.position);
 zone.barrier=zone.sweep=shootingGeometry(room,count,zone.extra?26:undefined);
 // Build the shot geometry just once, before any cosmetic meshes. A late
 // high-detail decode must never override a subsequent low setting or exit.
 let detail,finish,loading,disposed=false,high=false;
 function apply(){
   if(disposed||!finish)return;
   for(const item of panels){
     const {mesh,map,plain}=item;
     if(high&&!item.enhanced){
       if(!mesh.geometry.attributes.normal)mesh.geometry.computeVertexNormals();
       item.enhanced=finish.material(mesh.name,map,lm,treeB,alt,brightness,aniso);
     }
     mesh.material=high?item.enhanced:plain;
   }
   if(high)detail??=ornaments(room,!!fan);
   detail?.quality(high?'high':'low');
   finish.setQuality(high?'high':'low');
 }
 function setQuality(q){
   high=q==='high';
   if(!disposed)zone.paint?.setQuality(q);
   if(finish||disposed||!high||!source)return apply();
   return loading??=source().then(result=>{
     if(disposed){result.dispose();return;}
     finish=result;apply();
   },error=>{
     loading=null;
     console.warn('增强材质解码失败，继续使用原始贴图',error);
   });
 }
 const key=new T.DirectionalLight(0xffe0be,1.62);
 key.position.set(-17,31,12);
 const hem=new T.HemisphereLight(0xd8eaff,0xe5c4bd,1.95);
 const flash=new T.PointLight(0xffb865,0,6);
 scene.add(key,hem,flash);
 const strikes=impacts(scene,small);
 let seconds=0;
 return {
   setQuality,
   get redrawn(){return !!zone.paint||!!finish&&high;},
   get ornaments(){return high&&detail?detail.count:0;},
   get parts(){return high?detail?.parts:undefined;},
   kick(){flash.intensity=3.7;},hit:strikes.hit,
   reset(){flash.intensity=0;strikes.reset();},
   draw(p,dt){
     seconds+=dt;
     if(snow){
       snow.material.uniforms.size.value=innerHeight*.72;
       snow.material.uniforms.secs.value=seconds;
     }
     fan?.animate(seconds);
     if(high)detail?.draw(seconds);
     alt.value=high&&finish ? .5-.5*Math.cos(seconds*3.8) : Math.floor(seconds/.4)%2;
     flash.position.set(p.x-Math.sin(p.yaw)*.7,p.y+sightHeight(p,1.6)-.09,p.z-Math.cos(p.yaw)*.7);
     flash.intensity=Math.max(0,flash.intensity-dt*35);
     if(high)finish?.flash(flash.position,flash.intensity);
     zone.paint?.flash(flash.position,flash.intensity);
     strikes.draw(dt);
   },
   dispose(){
     disposed=true;
     strikes.dispose();
     detail?.dispose();
     for(const {mesh,plain,enhanced} of panels){
       mesh.material=plain;
       enhanced?.dispose();
     }
     finish?.dispose();
     zone.paint?.dispose();
     fan?.dispose();
     for(const t of [...albedos,lm,treeB,flake,skyMap])if(t){t.image?.close?.();t.dispose();}
   }
 };
}
