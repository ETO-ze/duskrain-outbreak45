// SkeletonUtils.clone reuses geometry, materials and decoded images. Dispose
// those only once the last instance and the first-frame reservation are gone.
export function disposeRig(source){
  const geometries=new Set(),materials=new Set(),skeletons=new Set(),textures=new Set(),images=new Set();
  function inspect(o){
    if(o.geometry)geometries.add(o.geometry);
    if(o.skeleton)skeletons.add(o.skeleton);
    for(const m of [].concat(o.material||[])){
      materials.add(m);
      for(const t of Object.values(m))if(t?.isTexture){
        textures.add(t);
        if(t.source?.data?.close)images.add(t.source.data);
      }
    }
  }
  if(source.scene)source.scene.traverse(inspect);
  else for(const hands of [source.view,source.world])for(const hand of hands)inspect(hand);
  for(const resources of [skeletons,geometries,materials,textures])for(const r of resources)r.dispose();
  for(const image of images)image.close();
}

export class RigCache {
  constructor(defaults=[],limit=2){
    this.defaults=new Set(defaults);
    this.limit=limit;
    this.models=new Map();
    this.references=new Map();
    this.reserved=new Set();
  }
  values(){return this.models.values();}
  has(id){return this.models.has(id);}
  get(id){
    const entry=this.models.get(id);
    if(entry&&this.latest!==id){
      this.models.delete(id);this.models.set(id,entry);
      this.latest=id;
    }
    return entry;
  }
  set(id,model){
    if(this.models.has(id)){
      if(this.models.get(id)!==model)disposeRig(model);
      return this.get(id);
    }
    this.models.set(id,model);this.latest=id;this.trim();
    return model;
  }
  reserve(ids){for(const id of ids)this.reserved.add(id);}
  ready(){
    if(!this.reserved.size)return;
    this.reserved.clear();this.trim();
  }
  retain(id){
    if(!this.has(id))return;
    this.references.set(id,(this.references.get(id)||0)+1);
    return id;
  }
  release(id){
    const count=this.references.get(id);
    if(!count)return;
    if(count>1){this.references.set(id,count-1);return;}
    this.references.delete(id);this.trim();
  }
  trim(){
    const idle=[];
    for(const id of this.models.keys()){
      if(!this.references.has(id)&&!this.reserved.has(id)&&!this.defaults.has(id))idle.push(id);
    }
    for(let i=0;i<idle.length-this.limit;i++){
      const id=idle[i],source=this.models.get(id);
      this.models.delete(id);
      disposeRig(source);
    }
  }
  status(){return {loaded:this.models.size,reserved:this.reserved.size,references:Object.fromEntries(this.references)};}
}
export const bodyModels=new RigCache(['ct-sas','t-phoenix']);
export const gloveModels=new RigCache();
export function reserveRoomRigs({agents=[],gloves=[]}){
  bodyModels.reserve(agents);gloveModels.reserve(gloves);
}
export function releaseRoomRigs(){bodyModels.ready();gloveModels.ready();}
