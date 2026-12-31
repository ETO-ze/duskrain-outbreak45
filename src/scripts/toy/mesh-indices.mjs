// Reversible delta coding of unsigned triangle indices before gzip.
// Vertices, animation data and material bytes never pass through this filter.
export function indexRanges(doc,offset){
  const ranges=[],seen=new Set();
  for(const mesh of doc.meshes||[])for(const p of mesh.primitives||[]){
    const a=doc.accessors[p.indices];
    if(!a||seen.has(a.bufferView)||a.type!=='SCALAR'||a.sparse||a.byteOffset)continue;
    const size=a.componentType===5125?4:a.componentType===5123?2:0;
    const v=doc.bufferViews[a.bufferView];
    if(!size||!v||v.byteStride||v.byteLength!==a.count*size||v.byteLength<256)continue;
    ranges.push([v.byteOffset-offset,a.count,size]);
    seen.add(a.bufferView);
  }
  return ranges.sort((a,b)=>a[0]-b[0]);
}

export function transformIndices(buffer,ranges,encode=false){
  let last=0;
  for(const [start,count,step] of ranges){
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(count)||count<=0||
       (step!==2&&step!==4)||start<last||start%step||start+count*step>buffer.byteLength)
      throw Error('模型索引范围错误');
    last=start+count*step;
    const values=new (step===2?Uint16Array:Uint32Array)(buffer.buffer,buffer.byteOffset+start,count);
    let previous=0;
    for(let i=0;i<count;i++){
      if(encode){
        const current=values[i];
        const difference=step===2?((current-previous)<<16)>>16:(current-previous)|0;
        values[i]=(difference<<1)^(difference>>31);
        previous=current;
      }else{
        const code=values[i];
        values[i]=previous+((code>>>1)^-(code&1));
        previous=values[i];
      }
    }
  }
  return buffer;
}
