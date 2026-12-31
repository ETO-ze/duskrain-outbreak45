// Data emitted by the Toy build. These byte streams are local to the
// versioned HTML bundle and never replace a full-resolution cache entry.
const limit=16*1024*1024;
export async function unpack(input,expected,signal){
  if(!Number.isSafeInteger(expected)||expected<1||expected>limit)throw Error('资源大小无效');
  signal?.throwIfAborted();
  if(typeof DecompressionStream==='undefined'){
    const {gunzipSync}=await import('three/addons/libs/fflate.module.js');
    signal?.throwIfAborted();
    const data=gunzipSync(input,{out:new Uint8Array(expected+1)});
    if(data.length!==expected)throw Error('压缩资源长度不符');
    return data;
  }
  const stream=new Blob([input]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader=stream.getReader(),bytes=new Uint8Array(expected);
  let offset=0;
  try{
    while(true){
      signal?.throwIfAborted();
      const {done,value}=await reader.read();
      if(done)break;
      if(offset+value.length>expected)throw Error('压缩资源超出大小限制');
      bytes.set(value,offset);
      offset+=value.length;
    }
    if(offset!==expected)throw Error('压缩资源不完整');
    return bytes;
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
// Stream directly into the engine's existing fixed-size, hash-checked
// buffer when possible. A browser without native gzip uses the same bounded
// fallback as training and the 3D lobby.
export async function effectStream(response,bytes,signal){
  if(!Number.isSafeInteger(bytes)||bytes<=0||bytes>limit||!response.ok||response.redirected||
     !response.body||response.type==='opaque'||/text\/html/i.test(response.headers.get('content-type')||''))
    throw Error('音画包不可用');
  signal?.throwIfAborted();
  if(typeof DecompressionStream!=='undefined')return response.body.pipeThrough(new DecompressionStream('gzip'));
  const data=await unpack(new Uint8Array(await response.arrayBuffer()),bytes,signal);
  return new Blob([data]).stream();
}
const wireFiles=typeof __TOY_WIRES__==='undefined'?null:__TOY_WIRES__;
const sha256=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),
  n=>n.toString(16).padStart(2,'0')).join('');
export async function packagePart([hash,length],signal,base=document.baseURI){
  if(!/^[a-f0-9]{64}$/.test(hash))throw Error('包内数据地址无效');
  const wire=wireFiles?.[hash];
  const url=new URL('./assets/pack/'+(wire||hash)+'.bin',base);
  const r=await fetch(url,{signal,redirect:'error'});
  if(!r.ok)throw Error('无法读取作品内置资源');
  const raw=new Uint8Array(await r.arrayBuffer());
  signal?.throwIfAborted();
  if(wire&&await sha256(raw)!==wire)throw Error('内置资源版本不符，请刷新作品');
  const zstd=wire&&raw[0]===40&&raw[1]===181&&raw[2]===47&&raw[3]===253;
  const data=zstd?await (await import('./zstd-part.mjs')).unpackZstd(raw,length,signal):await unpack(raw,length,signal);
  if(await sha256(data)!==hash)throw Error('内置资源不完整，请刷新作品');
  return data;
}
