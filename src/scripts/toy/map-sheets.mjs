import {restoreFile} from './restore-block.mjs';
// The parent page may host several versions. Retain only the two most
// recently used map sheets in this frame. Share in-flight reads, but do not
// attach one material's cancellation signal to another material's operation.
export function mapSheetReader(layout,read){
  const cache=new Map();
  async function included(file,signal){
    const descriptor=layout?.bootstrap?.[file.sha256];
    if(descriptor){
      signal?.throwIfAborted();
      return descriptor.raw?read(descriptor.raw,signal):restoreFile(file,descriptor.parts,read,signal);
    }
    if(!file.path.startsWith('maps/')||!layout||!Object.hasOwn(layout.entries,file.sha256))return null;
    return slice(layout.entries[file.sha256],file.bytes,signal);
  }
  async function slice([index,start],length,signal){
    signal?.throwIfAborted();
    const page=layout.pages[index];
    if(!Number.isSafeInteger(index)||!Number.isSafeInteger(start)||start<0||
       !Number.isSafeInteger(length)||length<1||!page||start+length>page[1])throw Error('地图素材索引异常');
    let task=cache.get(index);
    if(task)cache.delete(index);
    else task=Promise.resolve().then(()=>read(page)).catch(error=>{
      if(cache.get(index)===task)cache.delete(index);
      throw error;
    });
    cache.set(index,task);
    if(cache.size>2)cache.delete(cache.keys().next().value);
    const data=await task;
    signal?.throwIfAborted();
    if(!(data instanceof Uint8Array)||data.length!==page[1])throw Error('地图素材包不完整');
    return data.subarray(start,start+length);
  }
  // This is deliberately not part of included(). A mip is only suitable
  // for texture decoding. It is not an original download or a cache hit.
  included.variant=async(file,signal)=>{
    const row=layout?.variants?.[file.sha256];
    if(!row||!/^prop-[a-f0-9]{16}\.webp$/.test(file.path))return null;
    const bytes=await slice(row,row[2],signal);
    if(bytes.length<12||bytes[0]!==82||bytes[1]!==73||bytes[2]!==70||bytes[3]!==70||
       bytes[8]!==87||bytes[9]!==69||bytes[10]!==66||bytes[11]!==80)throw Error('内置贴图格式无效');
    return bytes;
  };
  included.accepts=file=>!!layout?.bootstrap?.[file.sha256];
  return included;
}
