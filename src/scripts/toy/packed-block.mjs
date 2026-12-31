import {effectStream} from './packed-data.mjs';

// Unlike the website the Toy ZIP has *only* the two compressed blocks.
// Keep its original SHA-256 and byte limits even on the retry. A progressing
// download may take minutes. Only a silent connection consumes its deadline.
async function readBlock({path,bytes,sha256},request,signal,digest,progress,attempt,idleMs){
  const controller=new AbortController();
  let timer,reader;
  const abort=()=>controller.abort(signal.reason);
  signal?.throwIfAborted();
  signal?.addEventListener('abort',abort,{once:true});
  const renew=()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>controller.abort(new DOMException('下载长时间没有进度','TimeoutError')),idleMs);
  };
  // Abort both fetch and a pending body read. Some embedded WebViews do
  // not propagate the signal into an already-created decompression stream.
  const stopped=new Promise((_,reject)=>controller.signal.addEventListener('abort',()=>{
    reject(controller.signal.reason||new DOMException('已取消','AbortError'));
    reader?.cancel().catch(()=>{});
  },{once:true}));
  const run=async()=>{
    renew();
    const response=await request(path.replace('.bin','-toy.bin'),{
      signal:controller.signal,cache:attempt?'reload':'force-cache',
      mode:'same-origin',credentials:'same-origin',redirect:'error'
    });
    controller.signal.throwIfAborted();
    if(response.status!==200||response.redirected||response.type==='opaque'||!response.body||
       /text\/html/i.test(response.headers.get('content-type')||'')){
      await response.body?.cancel().catch(()=>{});
      throw Error('响应异常（'+response.status+'）');
    }
    // Measure the actual incoming compressed bytes, including when the
    // fallback inflater must wait for the entire body before emitting data.
    const input=response.body.getReader();
    reader=input;
    let wire=0;
    const stream=new ReadableStream({
      async pull(target){
        const {value,done}=await input.read();
        if(done){target.close();return;}
        wire+=value.byteLength;
        if(wire>bytes+65536){
          void input.cancel().catch(()=>{});
          throw Error('压缩包超过长度限制');
        }
        if(value.byteLength)renew();
        target.enqueue(value);
      },
      cancel:reason=>input.cancel(reason)
    });
    renew();
    reader=(await effectStream(new Response(stream),bytes,controller.signal)).getReader();
    const data=new Uint8Array(bytes);
    let seen=0;
    try{
      for(;;){
        const {value,done}=await reader.read();
        controller.signal.throwIfAborted();
        if(done)break;
        if(value.byteLength+seen>bytes)throw Error('解压长度超过清单');
        data.set(value,seen);
        seen+=value.byteLength;
        progress(Math.min(.99,seen/bytes));
      }
    }finally{
      void reader.cancel().catch(()=>{});
      reader.releaseLock();
      reader=null;
    }
    clearTimeout(timer);
    if(seen!==bytes||await digest(data)!==sha256)throw Error('文件校验未通过');
    controller.signal.throwIfAborted();
    return new Blob([data],{type:'application/octet-stream'});
  };
  try{return await Promise.race([run(),stopped]);}
  finally{
    clearTimeout(timer);
    signal?.removeEventListener('abort',abort);
    if(!controller.signal.aborted)controller.abort();
  }
}

export async function openToyBlock({plan,cache,key,request,signal,digest,progress=()=>{},idleMs=30000}){
  signal?.throwIfAborted();
  if(!plan||!/^assets\/dusk-(ui|fx)-[a-f0-9]{8}\.bin$/.test(plan.path)||
     !Number.isSafeInteger(plan.bytes)||plan.bytes<=0||plan.bytes>16*1024**2||
     await digest(new TextEncoder().encode(plan.fingerprint))!==plan.key)
    throw Error('作品资源清单不完整，请刷新作品');
  const {bytes,index,sha256,path}=plan,url=key(sha256);
  const ui=path.includes('dusk-ui-');
  const label=ui?'界面图标':'对局音效';
  if(cache&&!plan.installed){
    const response=await cache.match(url).catch(()=>null);
    if(response){
      const blob=await response.blob().catch(()=>null);
      if(blob?.size===bytes&&await digest(await blob.arrayBuffer())===sha256){
        signal?.throwIfAborted();
        return {index,sha256,blob,stored:true};
      }
      await cache.delete(url).catch(()=>{});
    }
  }
  let blob,highest=0;
  const tick=n=>{if(n>highest){highest=n;progress(n);}};
  for(let attempt=0;attempt<2;attempt++){
    signal?.throwIfAborted();
    try{
      blob=await readBlock(plan,request,signal,digest,tick,attempt,idleMs);
      break;
    }catch(error){
      signal?.throwIfAborted();
      if(attempt)throw Error(label+'包未能完整加载（'+(ui?'T01':'T02')+'）。请检查网络后重试。',{cause:error});
    }
  }
  signal?.throwIfAborted();
  let stored=!!plan.installed;
  if(cache&&!stored){
    try{
      await cache.put(url,new Response(blob,{headers:{'x-dust2-bytes':String(bytes),'x-dust2-sha256':sha256}}));
      stored=true;
    }catch{ /* A verified block can be used even without persistent storage. */ }
  }
  signal?.throwIfAborted();
  tick(1);
  return {index,sha256,blob,stored};
}
