// Toy material packs contain no vertices, clips, external URLs or scripts.
// The ZIP authenticates the first piece, which pins all other pieces and the
// exact original model. Never concatenate an HTTP range of an older file.
export const maxDetailPart=128*1024, detailStride=44;
const hashPattern=/^[0-9a-f]{64}$/;
export const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const invalid=()=>{throw Error('高清材质校验失败');};
const uint=(bytes,offset)=>new DataView(bytes.buffer,bytes.byteOffset,bytes.length).getUint32(offset,true);
function part(hash,size){
  if(!hashPattern.test(hash)||!Number.isSafeInteger(size)||size<1||size>maxDetailPart)invalid();
  return {hash,size};
}
export function detailPath(digest){
  if(!hashPattern.test(digest))invalid();
  return 'static/hd/'+digest.slice(0,2)+'/'+digest+'.bin';
}
export function detailList(data){
  if(!(data instanceof Uint8Array)||!data.length||data.length%detailStride)invalid();
  const entries=new Map();
  for(let i=0;i<data.length;i+=detailStride){
    const key=hex(data.subarray(i,i+8));
    if(entries.has(key))invalid();
    entries.set(key,part(hex(data.subarray(i+8,i+40)),uint(data,i+40)));
  }
  return entries;
}
function webp(bytes){
  if(bytes.length<12||uint(bytes,0)!==0x46464952||uint(bytes,8)!==0x50424557||uint(bytes,4)!==bytes.length-8)invalid();
  return bytes;
}
function split(data,sizes){
  let p=0;
  const out=sizes.map(n=>{const at=p;p+=n;return webp(data.subarray(at,p));});
  if(p!==data.length)invalid();
  return out;
}
export function detailHeader(data,source){
  if(!(data instanceof Uint8Array)||data.length<42||data.length>maxDetailPart||
     uint(data,0)!==0x31444844||hex(data.subarray(4,36))!==source)invalid();
  const end=40+uint(data,36);
  if(end>data.length||end>32768)invalid();
  const {pieces,small,lengths,materials,textures,samplers}=JSON.parse(new TextDecoder().decode(data.subarray(40,end)));
  const valid=(a,n)=>Array.isArray(a)&&a.length<=n;
  if(!valid(pieces,24)||!valid(small,8)||!valid(lengths,12)||!lengths.length||
    !valid(materials,12)||!materials.length||!valid(textures,16)||!valid(samplers,16)||
    [...small,...lengths].some(n=>!Number.isSafeInteger(n)||n<12||n>16*maxDetailPart))invalid();
  const tail=pieces.map(([h,n])=>part(h,n));
  for(const t of textures)if(!Number.isInteger(t.source)||!lengths[t.source]||
    t.sampler!==undefined&&(!Number.isInteger(t.sampler)||!samplers[t.sampler]))invalid();
  const first=data.subarray(end),quick=small.length?split(first,small):null;
  const prefix=quick?new Uint8Array():first;
  const total=tail.reduce((s,p)=>s+p.size,prefix.length);
  if(total!==lengths.reduce((s,n)=>s+n,0))invalid();
  return {quick,prefix,total,tail,lengths,materials,textures,samplers};
}
export function detailImages(header,tails){
  if(tails.length!==header.tail.length)invalid();
  const out=new Uint8Array(header.total);
  let pos=header.prefix.length;
  out.set(header.prefix);
  tails.forEach((bytes,i)=>{
    if(bytes.length!==header.tail[i].size)invalid();
    out.set(bytes,pos);pos+=bytes.length;
  });
  return split(out,header.lengths);
}

const align=n=>(n+3)&~3;
// Reuse the exact installed rig and UVs. Rebuild only the material table and
// append embedded WebPs. Mesh, skinning and animation accessors never move.
export function applyDetail(input,header,pictures){
  const src=new Uint8Array(input);
  if(src.length<28||uint(src,0)!==0x46546c67||uint(src,8)!==src.length)invalid();
  const end=20+uint(src,12);
  if(end+8>src.length||uint(src,end+4)!==0x004e4942)invalid();
  const doc=JSON.parse(new TextDecoder().decode(src.subarray(20,end)));
  const body=src.subarray(end+8);
  if(doc.buffers.length!==1||doc.buffers[0].byteLength!==body.length||
    doc.materials.length!==header.materials.length||pictures.length!==header.lengths.length)invalid();
  let size=body.length;
  doc.images=pictures.map((bytes,i)=>{
    if(bytes.length!==header.lengths[i])invalid();
    const view={buffer:0,byteOffset:size,byteLength:bytes.length};
    size+=align(bytes.length);
    return {bufferView:doc.bufferViews.push(view)-1,mimeType:'image/webp'};
  });
  doc.textures=header.textures.map(({source,sampler})=>({sampler,extensions:{EXT_texture_webp:{source}}}));
  doc.samplers=header.samplers;
  doc.materials=header.materials;
  doc.extensionsUsed=[...new Set([...(doc.extensionsUsed||[]),'EXT_texture_webp',
    ...doc.materials.flatMap(m=>Object.keys(m.extensions||{}))])];
  doc.buffers[0].byteLength=size;
  const json=new TextEncoder().encode(JSON.stringify(doc)),chunk=20+align(json.length);
  const out=new Uint8Array(chunk+8+size),view=new DataView(out.buffer);
  out.set(src.subarray(0,20));out.set(json,20);out.fill(32,20+json.length,chunk);
  view.setUint32(8,out.length,true);view.setUint32(12,chunk-20,true);
  view.setUint32(chunk,size,true);view.setUint32(chunk+4,0x004e4942,true);
  out.set(body,chunk+8);
  doc.images.forEach((im,i)=>out.set(pictures[i],chunk+8+doc.bufferViews[im.bufferView].byteOffset));
  return out.buffer;
}
