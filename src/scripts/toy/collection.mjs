import {GLOVES,getGlove} from '../../shared/gloves.js';
import {getSkin} from '../../shared/skins.js';
import {capsuleIds} from './collection-index.mjs';

export const baseGloves=['glove-10038','glove-10048','glove-10033','glove-10066'];
export const glovePrizes=GLOVES.filter(row=>!baseGloves.includes(row.id)).map(row=>row.id);
import {availableMusic,originalKits} from './music-library.mjs';
export const musicIds=availableMusic;
export const rankMaps='de_dust2 de_mirage de_inferno de_nuke de_ancient de_anubis de_cache de_train de_vertigo de_cbble'.split(' ');
export const events=['经典精选','奥斯汀 2025','布达佩斯 2025','科隆 2026','新加坡 2026'];
export const capsules=capsuleIds.map((text,i)=>{
  const raw=atob(text),items=[];
  for(let j=0;j<raw.length;j+=2)items.push(raw.charCodeAt(j)+256*raw.charCodeAt(j+1));
  const event=Math.ceil(i/2),kind=i===0?'精选 100':i%2?'战队':'选手签名';
  return {i,event,kind,name:events[event]+(i?' · '+kind:''),items};
});
export const stickerIds=new Set(capsules.flatMap(x=>x.items));
export const isGlove=id=>typeof id==='string'&&id.startsWith('glove-')&&!!getGlove(id);
export const ownsPrize=(s,id)=>isGlove(id)?s.collection.gloves.has(id):s.owned.has(id);
export const prizes=s=>new Set([...s.owned,...s.collection.gloves]);
export const winsOf=s=>s.collection.wins.reduce((sum,n)=>sum+n,0);
export const fullMusic=c=>musicIds.every(id=>c.music.has(id));
// Weekly bonus keys are persistent. Keep the previous capsule and music keys.
export const GLOVE_BONUS=-2,MUSIC_BONUS=-1;
export const bonusLabel=i=>i===GLOVE_BONUS?'手套武器箱':i===MUSIC_BONUS?'梦魇音乐盒箱':capsules[i].name+'胶囊';
export const missingGloves=c=>glovePrizes.filter(id=>!c.gloves.has(id));
export const missingMusic=c=>musicIds.filter(id=>!c.music.has(id));
export const selfSelect=s=>!!s.starters.length&&!s.collection.legacy&&!s.collection.musicChoice;
export const eligibleForInk=id=>{
  const gun=getSkin(id);
  return !!gun&&!['knife','taser'].includes(gun.weapon);
};
export const validPos=([x,y,r,z])=>Number.isInteger(x)&&x>=0&&x<=1000&&Number.isInteger(y)&&y>=0&&y<=1000
  &&Number.isInteger(r)&&r>=-180&&r<=180&&Number.isInteger(z)&&z>=50&&z<=165;
export function createCollection(legacy=false){
  return {legacy,gloves:new Set(baseGloves),music:new Set(legacy?originalKits:[]),musicChoice:null,gloveChoice:null,
    pity:0,opened:0,musicBoxes:0,gloveBoxes:0,gloveOpened:0,swappedMusic:0,swappedGloves:0,capsules:capsules.map(()=>0),stickers:new Map(),placements:new Map(),
    played:0,wins:rankMaps.map(()=>0),redeemed:0,draws:0,musicOpened:0};
}
export function validExtras(a,b){
  return (!b.legacy||a.legacy)&&(!b.gloveChoice||a.gloveChoice===b.gloveChoice)
    &&(!b.musicChoice||a.musicChoice===b.musicChoice)&&[...b.gloves].every(id=>a.gloves.has(id))
    &&[...b.music].every(id=>a.music.has(id))&&a.played>=b.played&&b.wins.every((n,i)=>a.wins[i]>=n)
    &&a.swappedMusic>=b.swappedMusic&&a.swappedGloves>=b.swappedGloves
    &&a.gloveOpened>=b.gloveOpened&&a.opened>=b.opened&&a.redeemed>=b.redeemed&&a.draws>=b.draws&&a.musicOpened>=b.musicOpened;
}
export function selectMusic(c,id){
  if(!musicIds.includes(id)||c.music.has(id))throw Error('请选择尚未拥有的音乐盒');
  c.music.add(id);c.musicChoice=id;
}
export const isCapsule=i=>Number.isInteger(i)&&!!capsules[i];
export function collectionAward(s,cmd,rand){
  const c=s.collection,i=cmd.capsule;
  switch(cmd.kind){
    case 'selectMusic':
      if(!selfSelect(s))throw Error('新手自选音乐盒不可用');
      selectMusic(c,cmd.id);
      return {kind:cmd.kind,id:cmd.id};
    case 'gloveDraw':{
      if(!Number.isSafeInteger(c.gloveBoxes)||c.gloveBoxes<1)throw Error('暂无手套武器箱');
      const list=missingGloves(c);
      if(!list.length)throw Error('手套已集齐，剩余箱子自动转为武器箱');
      const id=list[Math.floor(rand()*list.length)];
      if(!id)throw Error('手套抽取失败，请重试');
      c.gloves.add(id);c.gloveBoxes--;c.gloveOpened++;
      return {kind:cmd.kind,id};
    }
    case 'gloveExchange':
      if(!isCapsule(i)||missingGloves(c).length||c.gloveBoxes<1)throw Error('集齐手套后可兑换一枚胶囊');
      c.gloveBoxes--;c.capsules[i]++;c.redeemed++;
      return {kind:cmd.kind,capsule:i};
    case 'music':
      if(c.musicBoxes<1)throw Error('暂无音乐盒箱');
      if(fullMusic(c))throw Error('音乐盒已集齐，剩余箱子自动转为武器箱');
      if(selfSelect(s)||!s.starters.length)throw Error('请先领取自选音乐盒');
      {
        const list=missingMusic(c);
        const id=list[Math.floor(rand()*list.length)];
        if(!id)throw Error('音乐盒抽取失败，请重试');
        c.music.add(id);c.musicBoxes--;c.musicOpened++;
        return {kind:cmd.kind,id};
      }
    case 'exchange':
      if(!isCapsule(i)||!fullMusic(c)||c.musicBoxes<1)throw Error('集齐音乐盒后可兑换一枚胶囊');
      c.musicBoxes--;c.capsules[i]++;c.redeemed++;
      return {kind:cmd.kind,capsule:i};
    case 'capsule':{
      if(!isCapsule(i)||c.capsules[i]<1)throw Error('暂无该类胶囊');
      const list=capsules[i].items;
      const id=list[Math.floor(rand()*list.length)];
      c.capsules[i]--;c.stickers.set(id,(c.stickers.get(id)||0)+1);c.draws++;
      return {kind:'capsule',capsule:i,id};
    }
    case 'place':
    case 'detach':{
      const {skin,id,slot,pos}=cmd,items=c.placements.get(skin)||[];
      if(!s.owned.has(skin)||!eligibleForInk(skin)||!stickerIds.has(id))throw Error('请检查枪械和印花');
      if(cmd.kind==='place'){
        const quantity=c.stickers.get(id)||0;
        if(items.length>=5||!quantity||!Array.isArray(pos)||pos.length!==4||!validPos(pos))throw Error('请检查印花数量和位置');
        if(quantity===1)c.stickers.delete(id);else c.stickers.set(id,quantity-1);
        c.placements.set(skin,[...items,[id,...pos]]);
      }else{
        if(!Number.isInteger(slot)||items[slot]?.[0]!==id)throw Error('这枚印花已被移动');
        c.stickers.set(id,(c.stickers.get(id)||0)+1);
        if(items.length===1)c.placements.delete(skin);else c.placements.set(skin,items.filter((_,n)=>n!==slot));
      }
      return {kind:cmd.kind,skin,id};
    }
  }
}
