import * as T from 'three';
import {picture} from './scene-textures.mjs';

// One geometry and animation strip per supplied WMDL, shared across all
// five vents. Motion and frame duration come from sceneEffectConfig.
export async function loadWind(files,{fx,pads},poster=false){
  const group=new T.Group();
  // Transparent strips sharing a vent can have identical sort depths.
  // Decode in parallel, but create meshes in the map's declared order.
  // Otherwise the first decoded texture wins the transparency tie break.
  const layers=Object.values(fx);
  const images=await Promise.all(layers.map(layer=>
    Promise.all(layer.textures.map(t=>picture(files,t+'.webp')))));
  const tracks=layers.map(({v,uv,i,spin,interval},index)=>{
    const frames=images[index];
    for(const map of frames){
      map.colorSpace=T.SRGBColorSpace;map.flipY=false;
      map.wrapS=map.wrapT=T.RepeatWrapping;
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(v,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(i);
    const material=new T.MeshBasicMaterial({map:frames[0],side:T.DoubleSide,transparent:true,
      opacity:poster?1:spin?.94:.79,depthWrite:false,blending:poster||spin?T.NormalBlending:T.AdditiveBlending});
    material.forceSinglePass=true;
    const objects=pads.map(({pos,scale})=>{
      const obj=new T.Mesh(geometry,material);
      obj.position.set(pos[0]*.01,pos[2]*.01,-pos[1]*.01);
      obj.scale.setScalar(scale*.01);group.add(obj);return obj;
    });
    return {frames,objects,material,spin,interval};
  });
  return {group,animate(time){
    for(const {spin,frames,objects,material,interval} of tracks){
      if(spin)for(const obj of objects)obj.rotation.y=spin*time*Math.PI/180;
      if(interval)material.map=frames[Math.floor(time*1000/interval)%frames.length];
    }
  },dispose(){for(const t of tracks)for(const tex of t.frames)tex.dispose();}};
}
