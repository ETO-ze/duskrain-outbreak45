function timeout(task,ms=8000){
  let timer;
  return Promise.race([Promise.resolve(task),new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(Error('B 站连接超时，请稍后重试')),ms);
  })]).finally(()=>clearTimeout(timer));
}
export async function supports(sdk,name){
  if(typeof sdk?.[name]!=='function')return false;
  try{return typeof sdk.isSupport!=='function'||await timeout(sdk.isSupport(name),3000)===true;}
  catch{return false;}
}