// Only used for bundled, content-addressed data. The wire digest is
// checked by packagePart before calling this decoder. Caches keep the
// original uncompressed hash just as they do for gzip parts.
import {Decompress} from 'fzstd';

export async function unpackZstd(input,expected,signal){
  if(!Number.isSafeInteger(expected)||expected<1||expected>16*1024*1024||
     input.length<6||input.length>16*1024*1024)throw Error('内置资源大小无效');
  signal?.throwIfAborted();
  const data=new Uint8Array(expected);
  let at=0,ended=false,deadline=performance.now()+10;
  const stream=new Decompress((chunk,last)=>{
    if(ended||chunk.length>expected-at)throw Error('内置资源超出大小限制');
    data.set(chunk,at);at+=chunk.length;ended=last;
  });
  // Cooperative slices avoid blocking touch/cancel events on old phones.
  for(let start=0;start<input.length;start+=65536){
    if(start&&performance.now()>deadline){
      if(globalThis.scheduler?.yield)await scheduler.yield();
      else await new Promise(resolve=>setTimeout(resolve,0));
      deadline=performance.now()+10;
    }
    signal?.throwIfAborted();
    const end=Math.min(input.length,start+65536);
    stream.push(input.subarray(start,end),end===input.length);
  }
  if(!ended||at!==expected)throw Error('内置资源读取不完整');
  return data;
}
