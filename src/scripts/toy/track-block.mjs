// The recorded rows already have a fixed precision. Store successive
// differences by column so idle poses, ticks and line-of-sight ids compress
// together. The builder checks the entire book after round-tripping it.
const scale=[100,100,100,100,10,10,1,1,1];
export function encodeBook(book){
  const columns=scale.map(()=>[]);
  const rounds=book.rounds.map(round=>{
    const tracks=Object.fromEntries(Object.entries(round.tracks).map(([name,rows])=>{
      const previous=new Int32Array(scale.length);
      for(const row of rows){
        if(row.length!==scale.length)throw Error('Unexpected recording row');
        for(let i=0;i<scale.length;i++){
          const column=columns[i];
          if(row[i]===null){column.push(0);continue;}
          const value=Math.round(row[i]*scale[i]),diff=value-previous[i];
          if(value/scale[i]!==row[i]||Math.abs(diff)>0x1fffffff)throw Error('Non-reversible recording row');
          previous[i]=value;
          let code=1+((diff<<1)^(diff>>31));
          while(code>=128){column.push((code&127)|128);code>>>=7;}
          column.push(code);
        }
      }
      return [name,rows.length];
    }));
    return {...round,tracks};
  });
  const header=new TextEncoder().encode(JSON.stringify({...book,rounds}));
  const bytes=new Uint8Array(8+header.length+columns.reduce((n,col)=>n+col.length,0));
  bytes.set([84,82,75,1]);
  new DataView(bytes.buffer).setUint32(4,header.length,true);
  bytes.set(header,8);
  let offset=8+header.length;
  for(const col of columns){bytes.set(col,offset);offset+=col.length;}
  return bytes;
}
export function decodeBook(bytes){
  if(bytes[0]===123)return JSON.parse(new TextDecoder().decode(bytes));
  if(bytes.length<8||bytes[0]!==84||bytes[1]!==82||bytes[2]!==75||bytes[3]!==1)throw Error('职业回合格式错误');
  let offset=8+new DataView(bytes.buffer,bytes.byteOffset).getUint32(4,true);
  const book=JSON.parse(new TextDecoder().decode(bytes.subarray(8,offset)));
  const tracks=[];
  let available=Math.floor((bytes.length-offset)/scale.length);
  for(const round of book.rounds){
    for(const [name,n] of Object.entries(round.tracks)){
      if(!Number.isSafeInteger(n)||n<0||n>available)throw Error('职业回合长度错误');
      available-=n;
      const rows=Array.from({length:n},()=>[]);
      round.tracks[name]=rows;
      tracks.push(rows);
    }
  }
  for(const factor of scale){
    for(const rows of tracks){
      let previous=0;
      for(const row of rows){
        let code=0,shift=0,b;
        do{
          if(shift>28||offset>=bytes.length)throw Error('职业回合数据不完整');
          b=bytes[offset++];code|=(b&127)<<shift;shift+=7;
        }while(b&128);
        if(code===0){row.push(null);continue;}
        code--;
        previous+=(code>>>1)^-(code&1);
        row.push(previous/factor);
      }
    }
  }
  if(offset!==bytes.length)throw Error('职业回合数据不匹配');
  return book;
}
