// Toy embeds the lobby, which in turn embeds the match. The lobby remembers
// explicit exits. A new request belongs to the document receiving the click.
export const appMode=Symbol.for('duskrain.toy.mobile-viewport');
function gameDocument(doc) {
  const win=doc.defaultView;
  if (win?.location.pathname.endsWith('/private.html') && win.parent!==win) {
    try {
      const lobby=win.parent.document;
      if (lobby?.getElementById('arena') && win.frameElement?.ownerDocument===lobby) return lobby;
    } catch { /* Standalone game in a cross-origin frame. */ }
  }
  return doc;
}

const expanded=doc=>!!(doc.fullscreenElement||doc.webkitFullscreenElement);
export function isGameFullscreen(doc=document) {
  const lobby=gameDocument(doc);
  return expanded(doc)||expanded(lobby)||!!lobby[appMode]?.active();
}

export async function requestGameFullscreen({doc=document,toggle=false}={}) {
  const lobby=gameDocument(doc), preference=lobby.documentElement.dataset;
  const active=isGameFullscreen(doc);
  if (!toggle && (active || preference.toyWindowed)) return {fullscreen:active};
  // Native fullscreen, if active, must always be dismissed first.
  if(!expanded(doc)&&!expanded(lobby)&&lobby[appMode])return lobby[appMode].set(!active);
  // A fullscreen lobby stays expanded while the match opens. When starting in
  // a windowed match, request directly on that frame, not across documents.
  const owner=active && !expanded(doc) ? lobby : doc;
  const root=owner.documentElement;
  const standard=active ? owner.exitFullscreen : root.requestFullscreen;
  const action=standard || (active ? owner.webkitExitFullscreen : root.webkitRequestFullscreen);
  if (!action || (!active && (owner.fullscreenEnabled ?? owner.webkitFullscreenEnabled)===false))
    return {fullscreen:active,reason:'unsupported'};
  try {
    // Invoke the protected operation directly in the click handler.
    if (active) await action.call(owner);
    else if (standard) await standard.call(root,{navigationUI:'hide'});
    else await action.call(root);
    if (active) preference.toyWindowed='1';
    else {
      delete preference.toyWindowed;
      const win=owner.defaultView;
      if (win?.matchMedia?.('(pointer: coarse)').matches && isGameFullscreen(owner)) {
        try { await win.screen?.orientation?.lock?.('landscape'); } catch { /* Optional. */ }
      }
    }
    return {fullscreen:isGameFullscreen(doc)};
  } catch {
    return {fullscreen:isGameFullscreen(doc),reason:'denied'};
  }
}

const expand='M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5';
const shrink='M4 9h5V4m11 5h-5V4M9 20v-5H4m11 5v-5h5';

export function mountFullscreen(button) {
  const doc=button.ownerDocument, owner=gameDocument(doc);
  let wasFull=isGameFullscreen(doc), busy=false, disposed=false, timer;
  button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path/></svg><span></span>';
  const icon=button.querySelector('path'), label=button.querySelector('span');
  const message=doc.createElement('div');
  message.className='toy-screen-notice';
  message.setAttribute('role','status');
  const sync=()=>{
    const full=isGameFullscreen(doc);
    if (wasFull && !full) owner.documentElement.dataset.toyWindowed='1';
    wasFull=full;
    const text=full?'退出全屏':'全屏';
    label.textContent=button.title=text;
    button.setAttribute('aria-label',text);
    button.setAttribute('aria-pressed',String(full));
    icon.setAttribute('d',full?shrink:expand);
    message.remove();
  };
  const click=async()=>{
    if (busy) return;
    busy=true;
    const result=await requestGameFullscreen({doc,toggle:true});
    busy=false;
    if (disposed) return;
    sync();
    if (result.reason&&result.reason!=='busy'&&result.reason!=='disposed') {
      message.textContent=owner[appMode]?'暂时无法切换全屏，请使用 B 站的横屏或返回按钮。':result.fullscreen?'请使用系统返回键或 Esc 退出全屏。':'当前窗口未允许全屏，可使用浏览器的全屏功能。';
      doc.body.append(message);
      clearTimeout(timer);
      timer=setTimeout(()=>message.remove(),3600);
    }
  };
  sync();
  const events=['fullscreenchange','webkitfullscreenchange','toycontainerchange'];
  const documents=new Set([doc,owner]);
  for (const target of documents) for (const name of events) target.addEventListener(name,sync);
  button.addEventListener('click',click);
  return ()=>{
    disposed=true;
    clearTimeout(timer);
    message.remove();
    for (const target of documents) for (const name of events) target.removeEventListener(name,sync);
    button.removeEventListener('click',click);
  };
}
