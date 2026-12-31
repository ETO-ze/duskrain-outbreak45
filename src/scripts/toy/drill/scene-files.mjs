import {sectorIds} from './sector-info.mjs';
import {detailPath} from '../detail-format.mjs';
import {unpack} from '../packed-data.mjs';
import {digest} from '../media.mjs';

export function readSceneFiles(raw){
  const view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
  let at=4+view.getUint32(0,true);
  if(at>65536||at>raw.length)throw Error('场景目录长度不符');
  const decoder=new TextDecoder();
  const rows=JSON.parse(decoder.decode(raw.subarray(4,at))),files=new Map();
  for(const [name,len] of rows){
    if(!/^[a-z0-9_]+\.(bin|json|glb|png|webp)$/.test(name)||files.has(name)||
       !Number.isInteger(len)||len<1||at+len>raw.length)throw Error('场景资源目录损坏');
    files.set(name,raw.subarray(at,at+len));at+=len;
  }
  if(at!==raw.length)throw Error('场景未完整读取');
  function bytes(name){
    const b=files.get(name);
    if(!b)throw Error('缺少场景资源 '+name);
    return b;
  }
  return {
    bytes,has:name=>files.has(name),
    json:name=>JSON.parse(decoder.decode(bytes(name))),
    buffer:name=>new Uint8Array(bytes(name)).buffer,
    url(name){
      const type=name.endsWith('.webp')?'image/webp':'image/png';
      return URL.createObjectURL(new Blob([bytes(name)],{type}));
    }
  };
}

// A map and its cast share three download slots. Each completed piece is
// verified and committed before the next one starts, including on retries.
export async function openFiles(media,groups,sector,{signal,update=()=>{},local,includeCast=true}={}){
  if(!sectorIds.includes(sector)||!Object.hasOwn(groups,sector))throw Error('未知生化地图');
  const jobs=[],sets=[];
  for(const group of includeCast?[groups[sector],groups.cast]:[groups[sector]]){
    const total=group.parts.reduce((sum,part)=>sum+part[1],0);
    const wire=new Uint8Array(total);
    let at=0;
    for(const [hash,length] of group.parts){
      jobs.push({hash,length,wire,at,loaded:0});at+=length;
    }
    sets.push({wire,group});
  }
  const total=sets.reduce((n,s)=>n+s.wire.length,0);
  let pointer=0,stopped=false,hits=0,uncached=0;
  const notify=()=>update(jobs.reduce((n,j)=>n+j.loaded,0),total,{hits,uncached});
  notify();
  async function worker(){
    while(!stopped&&pointer<jobs.length){
      signal?.throwIfAborted();
      const job=jobs[pointer++],{length,hash,wire,at}=job;
      const cached=await media.getLocal(hash,length);
      signal?.throwIfAborted();
      let data=cached;
      if(data)hits+=length;
      else{
        const run=async()=>local?local(hash,signal):media.request(media.base+detailPath(hash),{
          signal,total:length,detail:hash,progress:n=>{
            job.loaded=Math.max(job.loaded,Math.min(length,n));notify();
          }
        });
        // A flaky connection can interrupt both origins for a moment. Requeue
        // only this piece once, behind other work and within the stage timeout.
        const acquire=()=>media.transfers?media.transfers.run(run,{signal}):run();
        try{data=await acquire();}
        catch(error){
          signal?.throwIfAborted();
          if(local||stopped||error?.terminal||
             !['TypeError','NetworkError','TimeoutError'].includes(error?.name))throw error;
          data=await acquire();
        }
        signal?.throwIfAborted();
        if(data.length!==length||await digest(data)!==hash)throw Error('生化资源分块校验失败');
        if(!await media.persist(hash,data))uncached+=length;
      }
      wire.set(data,at);job.loaded=length;notify();
    }
  }
  try{
    await Promise.all([worker(),worker(),worker()]);
    return await Promise.all(sets.map(async({wire,group})=>{
      const bytes=await unpack(wire,group.bytes,signal);
      if(await digest(bytes)!==group.hash)throw Error('生化资源完整性校验失败');
      return readSceneFiles(bytes);
    }));
  }finally{stopped=true;}
}
