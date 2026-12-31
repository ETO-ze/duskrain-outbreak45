// One small, digest-checked package part per gun or knife family. The
// first-person scene needs only the chosen paint, never all the other GLBs.
import {transformIndices} from './mesh-indices.mjs';

export const finishFamily=skin=>skin.weapon==='knife'?'knife-'+(skin.animationFamily||'knife'):skin.weapon;
export const finishKey=id=>'toy-finish/'+id;
const align=n=>(n+3)&~3;
const invalid=()=>{throw Error('内置外观数据不完整');};

export function readFinishes(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<8)invalid();
  const size=new DataView(bytes.buffer,bytes.byteOffset,4).getUint32(0,true);
  if(size<2||size>65536||size+4>bytes.length)invalid();
  const {sizes,models,entries}=JSON.parse(new TextDecoder().decode(bytes.subarray(4,size+4)));
  if(!Array.isArray(sizes)||!sizes.length||!Array.isArray(entries)||!entries.length||!Array.isArray(models))invalid();
  let at=size+4;
  const files=sizes.map(n=>{
    if(!Number.isSafeInteger(n)||n<1||n>bytes.length-at)invalid();
    const part=bytes.subarray(at,at+n);
    at+=n;
    return part;
  });
  if(at!==bytes.length)invalid();
  const choices=new Map();
  for(const [id,model,pictures,motion] of entries){
    if(typeof id!=='string'||!id||choices.has(id)||!Array.isArray(pictures)||!pictures.length||
       !Number.isInteger(model)||!models[model]||!Number.isInteger(motion)||motion< -1||motion>=files.length)invalid();
    const [source,ranges]=models[model];
    if(!files[source]||!Array.isArray(ranges))invalid();
    choices.set(id,{source:files[source],ranges,pictures:pictures.map(index=>{
      const image=files[index];
      if(!image||image.length<12||image[0]!==82||image[1]!==73||image[2]!==70||image[3]!==70||
        image[8]!==87||image[9]!==69||image[10]!==66||image[11]!==80)invalid();
      return image;
    }),motion:files[motion]});
  }
  return choices;
}

// Expand a mesh only when needed. Every embedded image gets its own view
// after the immutable vertex data, with the alignment required by GLB.
export function finishGLB(entry,skin){
  const {source,ranges,pictures}=entry;
  const file=transformIndices(new Uint8Array(source),ranges);
  const src=new DataView(file.buffer);
  if(file.length<28||src.getUint32(0,true)!==0x46546c67||src.getUint32(8,true)!==file.length)invalid();
  const end=20+src.getUint32(12,true);
  if(end+8>file.length)invalid();
  const doc=JSON.parse(new TextDecoder().decode(file.subarray(20,end)));
  if(doc.images.length!==pictures.length||end+8+doc.buffers[0].byteLength!==file.length)invalid();
  const mesh=file.subarray(end+8);
  let length=mesh.length;
  for(const [i,pic] of pictures.entries()){
    const view=doc.bufferViews[doc.images[i].bufferView];
    if(view.byteLength!==0)invalid();
    view.byteOffset=length;
    view.byteLength=pic.length;
    length+=align(pic.length);
  }
  for(const node of doc.nodes)if(node.extras?.paintkit!=null)node.extras.paintkit=skin.paintkit;
  if(doc.materials[0])doc.materials[0].name=skin.englishName||skin.id;
  doc.buffers[0].byteLength=length;
  const header=new TextEncoder().encode(JSON.stringify(doc)),block=20+align(header.length);
  const out=new Uint8Array(block+8+length),v=new DataView(out.buffer);
  out.set(file.subarray(0,20));
  v.setUint32(8,out.length,true);
  v.setUint32(12,block-20,true);
  out.set(header,20);out.fill(32,20+header.length,block);
  v.setUint32(block,length,true);
  v.setUint32(block+4,0x004e4942,true);
  out.set(mesh,block+8);
  for(const [i,pic] of pictures.entries())out.set(pic,block+8+doc.bufferViews[doc.images[i].bufferView].byteOffset);
  return out.buffer;
}
