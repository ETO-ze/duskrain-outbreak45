import pack from 'virtual:toy-pack';
import {packagePart} from './packed-data.mjs';
import {mapSheetReader} from './map-sheets.mjs';
import {transformIndices} from './mesh-indices.mjs';
import {restoreBlock} from './restore-block.mjs';
import {decodeBook} from './track-block.mjs';

export async function readTraining(id,signal){
  if(!Object.hasOwn(pack.rounds,id))throw Error('无法读取本地图的职业回合');
  const data=await packagePart(pack.rounds[id],signal);
  const book=decodeBook(data);
  if(book.map!==id||!(book.rounds?.length||(id==='de_cbble'&&book.kind==='live-nav'&&book.rounds?.length===0&&book.routes?.map===id&&book.tactics?.signature===book.routes.signature)))throw Error('职业录像与地图不匹配');
  return book;
}
export const includedMapFile=mapSheetReader(pack.tiles,packagePart);
export async function sceneModel(id,loader){
  const bytes=await packagePart(pack.sceneModels[id]);
  return loader.parseAsync(bytes.buffer,'');
}
// A display-only fallback, never saved with the original art's hash.
const sheets=new Map();
export async function miniCard(hash){
  const i=pack.cardIndices[hash.slice(0,16)];
  if(!Number.isInteger(i))return null;
  const page=Math.floor(i/64);
  let ready=sheets.get(page);
  if(!ready){
    ready=packagePart(pack.cardPacks[page]).catch(e=>{sheets.delete(page);throw e;});
    sheets.set(page,ready);
    if(sheets.size>5)sheets.delete(sheets.keys().next().value);
  }
  const data=await ready,offsets=new DataView(data.buffer,data.byteOffset,data.length);
  const at=i%64*4,start=offsets.getUint32(at,true),end=offsets.getUint32(at+4,true);
  if(start>=end||end>data.length)throw Error('内置外观索引损坏');
  return new Blob([data.subarray(start,end)],{type:'image/webp'});
}
// Only the two package parts are reconstructed here. Decoded scenes and
// their lifecycle belong to the caller's frame.
export async function displayModel(id,signal){
  if(!Object.hasOwn(pack.studio,id))return null;
  const [head,meshRef]=pack.studio[id];
  const [headers,body]=await Promise.all([packagePart(head,signal),packagePart(meshRef,signal)]);
  signal?.throwIfAborted();
  const [,,begin=0,end=headers.length]=head;
  if(!Number.isInteger(begin)||!Number.isInteger(end)||begin<0||end<=begin||end>headers.length)
    throw Error('内置外观索引无效');
  const prefix=headers.subarray(begin,end);
  const [,,ranges,length]=meshRef;
  if(!Number.isSafeInteger(length)||length<=0||length>16*1024**2)throw Error('内置模型大小错误');
  const whole=new Uint8Array(prefix.length+length);
  whole.set(prefix);
  const mesh=restoreBlock(body,whole.subarray(prefix.length));
  transformIndices(mesh,ranges);
  return whole.buffer;
}
