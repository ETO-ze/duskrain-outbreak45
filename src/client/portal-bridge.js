export const embeddedMatch=window.parent!==window&&location.pathname.endsWith('/private.html');
export function notifyPortal(type, details = {}) {
  if(type==='shown')window.dispatchEvent(new Event('toy-started'));
  if (window.parent !== window)
    window.parent.postMessage({ channel: 'duskrain.portal', type, ...details }, location.origin);
}
export function acceptLaunch(runtime) {
  const receive = (event) => {
    if (
      event.origin !== location.origin ||
      event.source !== window.parent ||
      event.data?.channel !== 'duskrain.portal' ||
      event.data.type !== 'launch'
    )
      return;
    window.removeEventListener('message', receive);
    const intent = event.data.intent;
    if (
      !intent ||
      !['join', 'create'].includes(intent.action) ||
      (intent.action === 'join' && !/^[A-Z0-9]{4,12}$/.test(intent.code))
    ) {
      notifyPortal('failure', { message: '房间参数无效，请返回大厅重新选择。' });
      return;
    }
    runtime.startPortalMatch(intent);
    notifyPortal('shown');
  };
  window.addEventListener('message', receive);
  notifyPortal('ready');
}
