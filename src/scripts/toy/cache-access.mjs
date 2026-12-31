// A third-party frame can see a throwing caches getter or a backend that
// never answers. Keep that failure local to this frame. Never delete saves,
// replace window.caches, or store unverified data in another cache.
import {binaryStorage,prefersDatabase} from './binary-cache.mjs';
export function storageView(read,waitMs=2500){
  let storage;
  try{storage=read();}catch{return null;}
  if(!storage)return null;
  let unavailable=false;
  const failure=()=>new DOMException('本次无法访问浏览器缓存','TimeoutError');
  async function run(target,method,args){
    if(unavailable)throw failure();
    let timer;
    const timeout=new Promise((_,reject)=>{
      timer=setTimeout(()=>{unavailable=true;reject(failure());},method==='put'?waitMs*4:waitMs);
    });
    try{return await Promise.race([timeout,target[method](...args)]);}
    finally{clearTimeout(timer);}
  }
  return {
    async open(name){
      const source=await run(storage,'open',[name]);
      return Object.fromEntries(['keys','match','put','delete'].map(method=>[
        method,(...args)=>run(source,method,args)
      ]));
    },
    delete:name=>run(storage,'delete',[name]),
    get unavailable(){return unavailable;}
  };
}
export const toyCaches=storageView(()=>{
  const native=globalThis.caches;
  if(native&&prefersDatabase(globalThis.navigator?.userAgent)){
    try{
      if(globalThis.indexedDB&&globalThis.IDBKeyRange)
        return binaryStorage(native,globalThis.indexedDB,globalThis.IDBKeyRange);
    }catch{} // A denied IDB getter must not break an available cache.
  }
  return native;
});
