import {detailHeader,detailImages,detailPath} from './detail-format.mjs';
import {digest} from './media.mjs';

// A permit covers one piece, not the whole cosmetic. Map reads, a new
// purchase and the other hand can take turns on a high-latency connection.
export async function fetchDetails(media,ref,file,{signal,online=true,quick,progress}={}){
  const piece=async part=>{
    signal?.throwIfAborted();
    const local=await media.getLocal(part.hash,part.size);
    signal?.throwIfAborted();
    if(local){
      media.totals.hits++;
      progress?.(part,true);
      return local;
    }
    if(!online)throw Error('本机尚未保存高清材质');
    const run=async()=>{
      const path=media.base+detailPath(part.hash);
      for(let retry=0;;retry++){
        try{
          const value=await media.request(path,{signal,total:part.size,detail:part.hash});
          signal?.throwIfAborted();
          if(await digest(value)!==part.hash)throw Error('高清材质分块不完整');
          return value;
        }catch(error){
          signal?.throwIfAborted();
          // Never retry a policy rejection, a missing object or a bad hash.
          if(media.pair||retry||!(error?.cause instanceof TypeError||error?.cause?.name==='TimeoutError'))throw error;
          media.totals.retries++;
        }
      }
    };
    const value=await (media.transfers?media.transfers.run(run,{signal}):run());
    signal?.throwIfAborted();
    // The key is the digest of the encoded, verified piece; it cannot
    // satisfy the installation check for the original GLB.
    await media.persist(part.hash,value);
    signal?.throwIfAborted();
    progress?.(part,false);
    return value;
  };
  const header=detailHeader(await piece(ref),file.sha256);
  // A warm start should draw the best copy directly, not parse a second
  // GLB or upload its maps while a fully cached detail is already nearby.
  let timer;
  if(header.quick&&quick&&online)timer=setTimeout(()=>{
    if(!signal?.aborted)Promise.resolve().then(()=>quick(header.quick)).catch(()=>{});
  },350);
  try{
    const tails=[];
    for(const p of header.tail)tails.push(await piece(p));
    return {header,pictures:detailImages(header,tails)};
  }finally{clearTimeout(timer);}
}
