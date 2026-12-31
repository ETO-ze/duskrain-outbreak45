// Separate from the GLB cache. Include only motions that the match's
// common rig does not already provide. Durations and key times are exact.
import {AnimationClip,QuaternionKeyframeTrack,VectorKeyframeTrack,PropertyBinding} from 'three';

export function weaponClips(bytes){
  const head=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const offset=head.getUint32(0,true);
  const {bones,clips,times,count,wide=[]}=JSON.parse(new TextDecoder().decode(bytes.subarray(4,offset)));
  let cursor=offset,extra=0;
  function channel(n){
    const start=cursor;
    let at=0;
    cursor+=2*n;
    if(!Number.isSafeInteger(n)||n<0||cursor>bytes.length)throw Error('武器动作长度错误');
    return ()=>{
      if(at>=n)throw Error('武器动作索引错误');
      const i=start+at++;
      return (bytes[i]<<16|bytes[i+n]<<24)>>16;
    };
  }
  const length=channel(bones.length*clips.length*3),stamp=channel(count);
  const components=[channel(count),channel(count),channel(count),channel((bytes.length-cursor)/2)];
  const result=clips.map(name=>{
    const tracks=[];
    for(const bone of bones){
      for(const path of ['quaternion','position','scale']){
        const rotation=path==='quaternion',width=rotation?4:3;
        const n=length(),previous=new Int16Array(width);
        if(n<1||n>times.length)throw Error('武器动作长度错误');
        const frames=new Float32Array(n),data=new Float32Array(n*width);
        let time=0;
        for(let i=0;i<n;i++){
          time+=stamp();
          frames[i]=times[time];
          let sum=0;
          for(let j=0;j<width;j++){
            previous[j]+=components[j]();
            const x=previous[j]===-32768?wide[extra++]:previous[j]/32767;
            if(!Number.isFinite(x))throw Error('武器动作采样错误');
            data[i*width+j]=x;
            sum+=x*x;
          }
          if(rotation){
            const length=Math.sqrt(sum);
            for(let j=0;j<width;j++)data[i*width+j]/=length;
          }
        }
        const Track=rotation?QuaternionKeyframeTrack:VectorKeyframeTrack;
        tracks.push(new Track(PropertyBinding.sanitizeNodeName(bone)+'.'+path,frames,data));
      }
    }
    return new AnimationClip(name,-1,tracks);
  });
  if(extra!==wide.length)throw Error('武器动作采样数量不一致');
  return result;
}

export function viewClips(bytes){
  const header=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const animations=[];
  for(let at=0;at<bytes.length;){
    if(at+4>bytes.length)throw Error('武器动作库不完整');
    const length=header.getUint32(at,true);
    at+=4;
    if(!length||at+length>bytes.length)throw Error('武器动作库长度不符');
    animations.push(...weaponClips(bytes.subarray(at,at+length)));
    at+=length;
  }
  if(!animations.length||new Set(animations.map(c=>c.name)).size!==animations.length)
    throw Error('武器动作列表错误');
  return {animations};
}
