// Standalone Toy has no address book or downloadable equipment. The scene
// reader still hashes each piece and the entire decoded level before spawning.
import manifest from 'virtual:toy-base';
import pack from 'virtual:toy-pack';
import {includedMapFile} from '../../packed-client.mjs';

const base=new URL('./',document.baseURI);
const byPath=new Map(manifest.files.map(file=>[file.path,file]));
const chunks=new Map(Object.values(__TOY_SIEGE_PACKS__).flatMap(set=>set.parts));
export const media={
  base:'',headers:{slow:false},
  async getLocal(){return null;},
  async getPackedMap(){return null;},
  async persist(){return true;}, // immutable, already in this bundle
  async request(_path,{signal,total,detail:hash}){
    if(!chunks.has(hash)||chunks.get(hash)!==total)throw Error('该资源不在地图清单内');
    const r=await fetch(new URL('assets/sectors/'+hash+'.bin',base),{signal,redirect:'error',credentials:'same-origin'});
    if(!r.ok||r.redirected)throw Error('未能载入地图资源');
    return new Uint8Array(await r.arrayBuffer());
  }
};

const settings=Object.freeze({schemaVersion:1,fallbackToGameServer:false});
export const getDownloadOrigin=()=>settings;
export const initDownloadOrigin=async()=>settings;
export const assetDownloadURL=(value,{pageURL=document.baseURI}={})=>new URL(value,pageURL);
export const previewBlob=async()=>null;
export async function fetchAssetDownload(value,{signal,sha256}={}){
  signal?.throwIfAborted();
  const url=new URL(value,base);
  if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname)||url.username||url.password)
    throw Error('资源地址超出当前作品');
  const path=url.pathname.slice(base.pathname.length);
  if(/^assets\/asset-manifest(-mobile)?\.json$/.test(path))
    return new Response(JSON.stringify(manifest),{headers:{'Content-Type':'application/json'}});
  const hash=sha256||byPath.get(path)?.sha256;
  const descriptor=pack.tiles.bootstrap[hash];
  if(!descriptor)throw Error('未收录的装备资源 '+path);
  const bytes=descriptor.raw?.[1]??descriptor.parts.reduce((n,[,size])=>n+size,0);
  const data=await includedMapFile({path,sha256:hash,bytes},signal);
  if(!data||data.byteLength!==bytes)throw Error('动作资源不完整');
  return new Response(data,{headers:{'Content-Length':String(bytes),'Content-Type':'model/gltf-binary'}});
}
