import {WEAPON_ORDER,PRIMARY_WEAPONS,getWeapon} from '../../../shared/weapons.js';
import {canCarryUtility,UTILITY_IDS} from '../../../shared/equipment.js';

export const primaries=PRIMARY_WEAPONS.filter(id=>id!=='taser');
export const sidearms=WEAPON_ORDER.filter(id=>getWeapon(id).slot===2);
export const blades={'default-ct-vanilla':'CT 匕首','default-t-vanilla':'T 匕首'};
export const defaultPack={primary:'ak47',secondary:'usp',knife:'knife',blade:'default-ct-vanilla',
  grenades:['hegrenade','flashbang','smokegrenade','molotov']};
export const courses={
  speed:['步法','移动速度',4],
  jump:['弹跳','起跳速度',4],
  vitality:['体魄','震荡范围与变异生命',8],
  cooldown:['恢复','缩短技能冷却',7],
  power:['火力','枪械与刀伤害',8],
  capacity:['扩容','弹匣容量',10],
  loading:['快换','缩短换弹时间',8],
  steady:['控枪','减少后坐力',6]
};
export const skillKeys=Object.keys(courses);
export const maxRank=3,basePoints=2,experienceStep=100,cap=(maxRank*skillKeys.length-basePoints)*experienceStep;
const bound=(value,limit)=>Number.isFinite(value)?Math.min(limit,Math.max(0,Math.floor(value))):0;
export const level=xp=>Math.floor(bound(xp,cap)/experienceStep)+1;
export const points=p=>level(p.xp)-1+basePoints-skillKeys.reduce((a,k)=>a+(p.skills[k]||0),0);
export const counts=items=>{
  const out={};
  for(const id of items)if(canCarryUtility(id,out))out[id]=(out[id]||0)+1;
  return out;
};
export function pack(input){
  const g=Array.isArray(input?.grenades)?input.grenades:defaultPack.grenades;
  const grenades=[];
  for(let i=0;i<4;i++)grenades.push(canCarryUtility(g[i],counts(grenades))?g[i]:'');
  return {primary:primaries.includes(input?.primary)?input.primary:'ak47',
    secondary:sidearms.includes(input?.secondary)?input.secondary:'usp',knife:'knife',
    blade:typeof input?.blade==='string'&&Object.hasOwn(blades,input.blade)?input.blade:defaultPack.blade,grenades};
}
// Slots are local to infection play. The active pack is kept as an alias
// for existing HUD, round, and v1 persistence consumers. Never accept
// arbitrary multipliers from storage.
export const presets=[
  {title:'突击',pack:defaultPack},
  {title:'守点',pack:{primary:'m249',secondary:'deagle',blade:'default-t-vanilla',
    grenades:['hegrenade','molotov','flashbang','flashbang']}},
  {title:'机动',pack:{primary:'mp9',secondary:'p250',blade:'default-ct-vanilla',
    grenades:['flashbang','smokegrenade','decoy','hegrenade']}}
];
export const tunings={
  standard:{title:'标准',detail:'使用当前角色加成'},
  heavy:{title:'强装药',detail:'伤害 +12%　后坐力 +16%',power:1.12,steady:1.16},
  feed:{title:'长弹匣',detail:'弹量 +25%　换弹时间 +12%',capacity:1.25,loading:1.12},
  brake:{title:'制退器',detail:'后坐力 −24%　伤害 −6%',power:.94,steady:.76},
  fast:{title:'快拆弹匣',detail:'换弹时间 −20%　弹量 −10%',loading:.80,capacity:.9}
};
const valid=id=>typeof id==='string'&&Object.hasOwn(tunings,id)?id:'standard';
export function profile(value={}){
  const xp=bound(value?.xp,cap),skills={};
  let left=level(xp)-1+basePoints;
  for(const k of skillKeys){
    skills[k]=Math.min(left,bound(value?.skills?.[k],maxRank));left-=skills[k];
  }
  const active=bound(value?.active,presets.length-1);
  const kits=presets.map((preset,i)=>{
    const cfg=value?.kits?.[i];
    const items=(i===active?value?.pack:null)??cfg?.pack??preset.pack;
    return {pack:pack(items),primary:valid(cfg?.primary),secondary:valid(cfg?.secondary)};
  });
  return {version:2,xp,rounds:bound(value?.rounds,999999),skills,active,kits,pack:kits[active].pack};
}
export function chooseKit(value,i){
  const next=profile(value);
  next.active=bound(i,next.kits.length-1);next.pack=next.kits[next.active].pack;
  return next;
}
export function changesCombat(value,other){
  const active=p=>JSON.stringify([p.skills,p.kits[p.active]]);
  return active(value)!==active(other);
}
export function attributes(s){
  const out={};
  for(const key of skillKeys){
    const sign=['loading','steady','cooldown'].includes(key)?-1:1;
    out[key]=1+sign*courses[key][2]*bound(s?.[key],maxRank)*.01;
  }
  return out;
}
export function awardRound(record,g){
  if(!g?.siege||!['held','cleared','spread'].includes(g.done)||g.bio.reward||g.bio.trial)return null;
  const p=profile(record);
  const win=(g.done==='spread')===g.p.infected;
  const earned=50+(win?30:0)+Math.min(60,Math.floor(g.bio.impact/160)+g.stats.kills*6+g.bio.mutations*12);
  const xp=Math.min(earned,cap-p.xp);
  const before=level(p.xp);p.xp+=xp;p.rounds=Math.min(999999,p.rounds+1);
  const result={record:p,earned:xp,levels:level(p.xp)-before,win};
  g.bio.reward=result;
  return result;
}

export function gunStats(id,bonus,tuning='standard'){
  const w=getWeapon(id);
  if(w.slot>2)return w;
  const mod=tunings[valid(tuning)];
  const recoilScale=bonus.steady*(mod.steady??1);
  return {...w,damage:w.damage*bonus.power*(mod.power??1),
    reloadTime:w.reloadTime*bonus.loading*(mod.loading??1),
    magazine:Math.max(1,Math.round(w.magazine*bonus.capacity*(mod.capacity??1))),
    recoil:w.recoil*recoilScale,recoilScale};
}
export function kitStats(p,slot){
  return gunStats(p.pack[slot],attributes(p.skills),p.kits[p.active][slot]);
}
export class Rucksack{
  constructor(game,loadout){
    this.g=game;this.items=pack(loadout);
    this.guns=[this.items.primary,this.items.secondary];
    this.types=[...new Set(this.items.grenades.filter(Boolean))];
    this.magazines={};this.last=this.items.secondary;this.returnGun=this.items.primary;
    this.stats=Object.fromEntries(this.guns.map((id,i)=>[id,gunStats(id,game.bonus,game.profile.kits[game.profile.active][i?'secondary':'primary'])]));
    this.reserveMags=game.options?.rule==='evolution'?8:4;
    this.fill();
  }
  fill(n=this.reserveMags){
    const p=this.g.p;
    for(const id of this.guns){
      const mag=this.stats[id].magazine;
      this.magazines[id]={ammo:mag,reserve:mag*n};
    }
    this.stock=counts(this.items.grenades);
    if(this.magazines[p.weapon])Object.assign(p,this.magazines[p.weapon]);
    else if(p.weapon==='knife'){p.ammo=0;p.reserve=0;}
    else if(UTILITY_IDS.includes(p.weapon)){p.ammo=this.stock[p.weapon]||0;p.reserve=0;}
    this.g.reloadEnd=p.reloadRemaining=0;
  }
  get available(){
    return [...this.guns,'knife',...this.types.filter(id=>this.stock[id]>0)];
  }
  get slots(){return this.types.some(t=>this.stock[t])?[1,2,3,4]:[1,2,3];}
  get weapon(){return this.stats[this.g.p.weapon]||getWeapon(this.g.p.weapon);}
  pick(action,id){
    const {p}=this.g,all=this.available;
    if(action==='utility'){
      const types=all.slice(3);
      if(id)return types.includes(id)?id:null;
      return types[(types.indexOf(p.weapon)+1)%types.length]||null;
    }
    if(action==='lastWeapon')return all.includes(this.last)?this.last:this.returnGun;
    if(action==='previousWeapon'||action==='nextWeapon')
      return all[(all.indexOf(p.weapon)+(action==='nextWeapon'?1:-1)+all.length)%all.length];
    return ['primary','secondary','knife'].includes(action)?this.items[action]:null;
  }
  equip(id,automatic=false){
    const g=this.g,p=g.p;
    if(p.infected||p.fighter||g.done||!p.alive||!this.available.includes(id)||id===p.weapon||p.grenadeState&&!automatic)return false;
    if(this.magazines[p.weapon]){
      this.magazines[p.weapon]={ammo:p.ammo,reserve:p.reserve};
      this.returnGun=p.weapon;
    }
    if(this.available.includes(p.weapon))this.last=p.weapon;
    p.weapon=id;
    Object.assign(p,this.magazines[id]||{ammo:this.stock[id]||0,reserve:0});
    p.grenadeState=null;
    g.releaseAt=0;g.press=g.reloadEnd=p.reloadRemaining=p.zoomLevel=g.recoverZoom=g.recoil=g.number=0;
    g.nextShot=g.now+(getWeapon(id).slot>=3?215:320);g.chain=null;g.latched=true;g.series++;
    g.emit('equip',id);return true;
  }
}
