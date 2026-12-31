import pack from 'virtual:toy-pack';
import {media} from './assets.mjs';
import {detailList,applyDetail} from './detail-format.mjs';
import {fetchDetails} from './detail-loader.mjs';
import {packagePart} from './packed-data.mjs';
import {boundedRead} from '../../client/io-timeout.js';

let index;
function getIndex(signal){
  if(!index)index=boundedRead(signal,15000,s=>packagePart(pack.details,s)).then(detailList)
    .catch(e=>{index=null;throw e;});
  return index;
}
export async function materialModel(file,template,signal,online,quick){
  const entry=(await getIndex(signal)).get(file.sha256.slice(0,16));
  if(!entry)throw Error('高清材质目录不匹配');
  const {header,pictures}=await fetchDetails(media,entry,file,{signal,online,quick});
  signal.throwIfAborted();
  const input=await template();
  signal.throwIfAborted();
  return applyDetail(input,header,pictures);
}
