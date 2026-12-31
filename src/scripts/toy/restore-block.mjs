// Small reversible filters applied before gzip at build time. The packed
// stream has already passed its SHA-256 check. ToyMedia verifies the final
// release bytes as well, before they can enter a shared cache.
const limit=16*1024*1024;
const invalid=()=>{throw Error('内置数据块损坏');};
const undo=n=>(n>>>1)^-(n&1);
const three=(b,i,n)=>b[i]|b[n+i]<<8|b[2*n+i]<<16;
const four=(b,i,n)=>(three(b,i,n)|b[3*n+i]<<24)>>>0;

function numbers(data,out){
  const counters=new Uint32Array(4);
  let p=0;
  for(let i=0;i<data.length;i++){
    if(data[i]!==255){out[p++]=data[i];continue;}
    const field=data[++i];
    if(!(field<counters.length))invalid();
    let value=0,shift=0;
    do{
      if(++i>=data.length||shift>28)invalid();
      value|=(data[i]&127)<<shift;shift+=7;
    }while(data[i]&128);
    const text=String(counters[field]+=undo(value));
    for(let j=0;j<text.length;j++)out[p++]=text.charCodeAt(j);
  }
  if(p!==out.length)invalid();
}

function words(data,out,method,stride){
  const width=method==='u16'?2:4;
  if(out.length%width||out.byteOffset%width)invalid();
  const view=width===4?new Uint32Array(out.buffer,out.byteOffset,out.length/4):
    new Uint16Array(out.buffer,out.byteOffset,out.length/2);
  const n=view.length;
  if(method==='back'||method==='rank'){
    // Zero means a new word in back-reference mode. In rank mode the
    // literal table is sorted and delta-coded so adjacent floats compress.
    const count=(data.length-3*n)/4;
    if(!Number.isInteger(count)||count<=0||count>n)invalid();
    const literals=data.subarray(3*n);
    if(method==='back'){
      let used=0;
      for(let i=0;i<n;i++){
        const distance=three(data,i,n);
        if(distance>i)invalid();
        view[i]=distance?view[i-distance]:four(literals,used++,count);
      }
      if(used!==count)invalid();
    }else{
      const table=new Uint32Array(count);
      let last=0;
      for(let i=0;i<count;i++)table[i]=last=(last+four(literals,i,count))>>>0;
      for(let i=0;i<n;i++){
        const key=three(data,i,n);
        if(key>=count)invalid();
        view[i]=table[key];
      }
    }
    return;
  }
  if(!['u16','u32'].includes(method)||data.length!==out.length||
      !Number.isInteger(stride)||stride<0||stride>16)invalid();
  for(let i=0;i<n;i++){
    const code=width===4?four(data,i,n):data[i]|data[n+i]<<8;
    view[i]=stride?undo(code)+(i>=stride?view[i-stride]:0):code;
  }
}

export function restoreBlock(block,output){
  if(!(block instanceof Uint8Array)||block.length<5||block.length>limit||
     !(output instanceof Uint8Array)||!output.length||output.length>limit)invalid();
  const bytes=new DataView(block.buffer,block.byteOffset,4).getUint32(0,true);
  if(!bytes||bytes>262144||bytes+4>=block.length)invalid();
  const groups=JSON.parse(new TextDecoder().decode(block.subarray(4,4+bytes)));
  if(!Array.isArray(groups)||groups.length>128)invalid();
  let at=bytes+4;
  const ranges=[];
  for(const [method,stride,size,spans] of groups){
    if(!Number.isSafeInteger(size)||size<1||at+size>block.length||
       !Array.isArray(spans)||!spans.length||spans.length%2)invalid();
    let count=0;
    for(let i=0;i<spans.length;i+=2){
      const start=spans[i],len=spans[i+1];
      if(!Number.isSafeInteger(start)||!Number.isSafeInteger(len)||start<0||len<1||
         start+len>output.length||count+len>output.length)invalid();
      ranges.push([start,len]);count+=len;
    }
    const input=block.subarray(at,at+size);at+=size;
    const single=spans.length===2&&spans[0]%4===0;
    const target=single?output.subarray(spans[0],spans[0]+count):new Uint8Array(count);
    if(method==='raw'){
      if(count!==size)invalid();
      target.set(input);
    }else if(method==='text')numbers(input,target);
    else words(input,target,method,stride);
    if(!single){
      let pos=0;
      for(let i=0;i<spans.length;i+=2){
        const length=spans[i+1];
        output.set(target.subarray(pos,pos+length),spans[i]);pos+=length;
      }
    }
  }
  let end=0;
  for(const [start,len] of ranges.sort((a,b)=>a[0]-b[0])){
    if(start!==end)invalid();
    end+=len;
  }
  if(at!==block.length||end!==output.length)invalid();
  return output;
}

export async function restoreFile(file,parts,read,signal){
  if(!Number.isSafeInteger(file.bytes)||file.bytes<=0||file.bytes>2*limit||!parts?.length)invalid();
  const output=new Uint8Array(file.bytes);
  let at=0;
  for(const [ref,length] of parts){
    signal?.throwIfAborted();
    if(!Number.isSafeInteger(length)||length<1||length>limit||at+length>file.bytes)invalid();
    const block=await read(ref,signal);
    signal?.throwIfAborted();
    restoreBlock(block,output.subarray(at,at+length));
    at+=length;
  }
  if(at!==file.bytes)invalid();
  return output;
}
