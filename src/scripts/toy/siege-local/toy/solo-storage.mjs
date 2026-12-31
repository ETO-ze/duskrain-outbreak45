// Two Toys can execute on the same HTTPS origin. Do not read or overwrite
// the parent CS project's XP, loadouts, keybinds or graphics preferences.
// Keep the existing loopback edition's save path when testing on a PC.
const prefix=location.protocol==='https:'?'duskrain.outbreak45.v1.':'';
let native;
try{native=window.localStorage;}catch{/* private webview */}
export const soloStore=!native?null:{
  getItem:key=>native.getItem(prefix+key),
  setItem:(key,value)=>native.setItem(prefix+key,value),
  removeItem:key=>native.removeItem(prefix+key)
};
export function watchSolo(handler){
  if(!native)return;
  window.addEventListener('storage',e=>{
    if(e.storageArea!==native)return;
    if(e.key==null)handler(null);
    else if(e.key.startsWith(prefix))handler(e.key.slice(prefix.length));
  });
}
