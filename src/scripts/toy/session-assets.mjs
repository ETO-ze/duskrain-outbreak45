// A small, per-frame LRU for validated gear and audio if Cache Storage is
// disabled or full. Never expose these entries as offline installations.
import {devicePolicy} from './device-policy.mjs';
const MB=1024*1024;

export class SessionAssets{
  constructor(limit){
    this.limit=limit;
    this.items=new Map();
    this.bytes=0;
    this.hits=0;
    this.reused=0;
  }
  remember(hash,body,headers){
    const size=body.size??body.byteLength;
    if(!size||size>Math.min(8*MB,this.limit)||this.items.has(hash)||
      !/^[0-9a-f]{64}$/.test(hash)||headers.get('x-dust2-sha256')!==hash||
      Number(headers.get('x-dust2-bytes'))!==size)return body;
    while(this.bytes+size>this.limit){
      const [key,item]=this.items.entries().next().value;
      this.items.delete(key);
      this.bytes-=item.blob.size;
    }
    const blob=body instanceof Blob?body:new Blob([body],{type:headers.get('content-type')||'application/octet-stream'});
    this.items.set(hash,{blob,headers:new Headers(headers)});
    this.bytes+=size;
    return blob;
  }
  read(hash,bytes){
    const hit=this.items.get(hash);
    if(!hit||(bytes!==undefined&&bytes!==hit.blob.size))return null;
    this.items.delete(hash);
    this.items.set(hash,hit);
    this.hits++;
    this.reused+=hit.blob.size;
    return new Response(hit.blob,{headers:hit.headers});
  }
  stats(){return {bytes:this.bytes,hits:this.hits,reused:this.reused,limit:this.limit};}
}
export const sessionAssets=new SessionAssets((devicePolicy().lean?32:48)*MB);
