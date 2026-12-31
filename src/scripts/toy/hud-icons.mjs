// Each source SVG stays byte-for-byte intact. Only decode the silhouettes
// that this document uses, once, and let the document own the object URLs.
import {gunzipSync} from 'three/addons/libs/fflate.module.js';

export function hudIcons(entries){
  const icons=Object.create(null);
  for(const [id,compressed] of Object.entries(entries)){
    let url;
    Object.defineProperty(icons,id,{enumerable:true,get(){
      if(!url){
        const data=Uint8Array.from(atob(compressed),c=>c.charCodeAt(0));
        url=URL.createObjectURL(new Blob([gunzipSync(data)],{type:'image/svg+xml'}));
      }
      return url;
    }});
  }
  return Object.freeze(icons);
}
