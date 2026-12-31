// A Response built from a TypedArray makes a full copy in the browser.
// A one-chunk stream can transfer the application-owned view directly.
// A subarray of a shared texture sheet must never cross that boundary.
const owned=new WeakSet();
let reused=0,files=0;
export function payload(bytes){
  if(bytes.byteOffset||bytes.buffer.byteLength!==bytes.length||typeof ReadableStream!=='function')return bytes;
  owned.add(bytes);
  return new ReadableStream({start(stream){stream.enqueue(bytes);stream.close();}});
}

// Retain the reader's size limits, digest checks and cancellation logic.
// Foreign streams and split chunks always take the normal bounded-copy path.
export function appendBytes(buffer,chunk,total,offset){
  if(!Number.isSafeInteger(total)||total<1||offset<0||offset+chunk.byteLength>total)
    throw Error('资源长度超出清单');
  if(!buffer&&!offset&&chunk.byteLength===total&&owned.delete(chunk)){
    reused+=total;files++;
    return chunk;
  }
  buffer??=new Uint8Array(total);
  buffer.set(chunk,offset);
  return buffer;
}
export const handoffStats=()=>({files,bytes:reused});
