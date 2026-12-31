// The only free-text fields in the standalone game are the two import boxes.
// A submission is a snapshot. Its result cannot outlive an edit or a closed UI.
export function codeImport({input,button,scene,notice,apply}){
  let pending=null;
  function cancel(){
    if(!pending)return;
    const token=pending;
    token.cancelled=true;
    pending=null;
    button.disabled=false;
    input.removeAttribute('aria-busy');
    notice('');
    token.stop(null);
  }
  input.addEventListener('input',cancel);
  window.addEventListener('pagehide',cancel);
  async function submit(){
    if(pending||!input.isConnected||input.closest('[hidden]'))return;
    const raw=input.value,text=raw.trim();
    if(!text){notice('请先粘贴代码',true);return;}
    if(new TextEncoder().encode(text).length>16384){notice('代码过长，请检查后重试',true);return;}
    const token={};
    const stop=new Promise(done=>{token.stop=done;});
    pending=token;
    button.disabled=true;
    input.setAttribute('aria-busy','true');
    notice('正在检测代码…');
    const timer=setTimeout(()=>token.stop(null),5500);
    let reply,reason='检测不可用，请稍后重试';
    try{
      // The signed Toy SDK is loaded by the document embedded by Bilibili.
      // An absent bridge or an inaccessible parent must not authorize an import.
      reply=await Promise.race([window.parent.checkSiegeImport(window,scene,text),stop]);
    }catch(error){
      if(Number(error?.code)===307044)reason='操作频繁，请稍后重试';
      else if(error?.type==='not_login'||Number(error?.code)===-101)reason='登录 B 站后可导入代码';
    }finally{
      clearTimeout(timer);
      if(token===pending){
        pending=null;
        button.disabled=false;
        input.removeAttribute('aria-busy');
      }
    }
    if(token.cancelled||input.value!==raw||!input.isConnected||input.closest('[hidden]'))return;
    if(reply?.status==='ok'&&reply.passed===true){
      apply(text);
    }else{
      notice(reply?.status==='rejected'?'检测未通过，请更换代码':reason,true);
    }
  }
  button.onclick=submit;
  return {submit,cancel};
}
