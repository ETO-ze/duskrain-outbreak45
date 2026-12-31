// WebKit in some embedded views acknowledges Cache.put, but the next
// navigation sees an empty cache. Store the same verified bytes and headers
// as one atomic IDB record. Blob persistence is optional on those platforms.
// Only the Toy loader uses this subset of the Cache API.
export function prefersDatabase(ua=''){
  return /AppleWebKit\//.test(ua)&&(!/\b(?:Chrome|Chromium|Edg)\//.test(ua)||/iPhone|iPad|iPod/.test(ua));
}

function connect(factory){
  return new Promise((resolve,reject)=>{
    const req=factory.open('dtc.duskrain.toy.bytes',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('files');
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(new Error('资源数据库正在使用'));
    req.onsuccess=()=>resolve(req.result);
  });
}
function perform(db,method,...args){
  return new Promise((resolve,reject)=>{
    const read=method==='get'||method==='getAllKeys';
    const tx=db.transaction('files',read?'readonly':'readwrite');
    const request=tx.objectStore('files')[method](...args);
    tx.onabort=()=>reject(tx.error||new Error('资源缓存操作未完成'));
    // A request may succeed and the transaction still run out of space.
    tx.oncomplete=()=>resolve(request.result);
  });
}
const url=key=>typeof key==='string'?key:key.url||String(key);
export function binaryStorage(native,factory,ranges){
  let connection;
  function database(){
    if(!connection){
      connection=connect(factory).then(db=>{
        db.onversionchange=()=>{db.close();connection=null;};
        db.onclose=()=>{connection=null;};
        return db;
      }).catch(()=>null);
    }
    return connection;
  }
  // Array keys sort after strings, so this range never includes another
  // namespace, even one with a common prefix. Only keys are read for lists.
  const all=name=>ranges.bound([name],[name,[]]);
  return {
    async open(name){
      const db=await database();
      if(!db)return native.open(name);
      // Continue reading previously downloaded assets across upgrades.
      // New objects have exactly one writer and are never mirrored.
      let older;
      const previous=()=>older??=Promise.resolve().then(()=>native.open(name)).catch(()=>null);
      return {
        async keys(){
          const keys=await perform(db,'getAllKeys',all(name));
          const urls=new Set(keys.map(pair=>pair[1]));
          const other=await previous();
          if(other)for(const key of await other.keys().catch(()=>[]))urls.add(url(key));
          return Array.from(urls,value=>new Request(value));
        },
        async match(key){
          const record=await perform(db,'get',[name,url(key)]);
          if(record)return new Response(record.bytes,{headers:record.headers});
          return (await previous())?.match(key);
        },
        async put(key,response){
          if(response.status!==200)throw new TypeError('资源响应不完整');
          const bytes=await response.arrayBuffer();
          await perform(db,'put',{bytes,headers:[...response.headers]},[name,url(key)]);
        },
        async delete(key){
          await perform(db,'delete',[name,url(key)]);
          await (await previous())?.delete(key);
          return true;
        }
      };
    },
    async delete(name){
      const db=await database();
      if(db)await perform(db,'delete',all(name));
      const removed=await native.delete(name);
      return !!db||removed;
    }
  };
}
