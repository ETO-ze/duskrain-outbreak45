import {getWeapon,weaponSpeedScale} from '../../../shared/weapons.js';
import {accuracyForShot,sampleShotDirection,aimPitch} from '../../../shared/aim.js';
import {advanceEyes,STAND,eyeLevel} from '../stance.mjs';
import {advanceChain,chainKick,visualKick,classicAccuracy,FEEL_REVISION} from '../handling.mjs';

import {strains,blockShot,shieldHit,bodyWidth,moveScale} from './mutations.mjs';
import {surveySites} from './survey.mjs';
import {startMatch,closeRound,nextRound} from './rounds.mjs';
import {tuck,airControl,followGround,sightHeight} from './siege-motion.mjs';
import {Infection} from './infection.mjs';
import {profile,attributes,Rucksack} from './bio-kit.mjs';
import {Ordnance} from './ordnance.mjs';
import * as terminal from './port-zone.mjs';

export const guns=['ak47','m4a1','m4a4','deagle','awp','mp9','galilar','usp','mac10'];
export const tasks=['static','strafe','time','race','wall'];
export const WALL=-16.5;
export const STEP=1/120;
export const maxBots=16;
const tau=Math.PI*2;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const emptyStats=()=>({kills:0,heads:0,shots:0,hits:0,streak:0,best:0});
const ratios=s=>({accuracy:s.shots?Math.round(s.hits*100/s.shots):0,
  hs:s.kills?Math.round(s.heads*100/s.kills):0});
export const metrics=ratios;
export const headHeight=1.64;
export const headRadius=.148;
export const aimHeight=t=>(t.head?.y??(t.mother?1.115:1)*headHeight)+(t.y||0);
function move(p,input,dt,zone,bonus){
  const limit=5.75;
  const f=input.forward||0,r=input.right||0;
  const norm=Math.max(1,Math.hypot(f,r));
  const x=(-Math.sin(p.yaw)*f+Math.cos(p.yaw)*r)/norm;
  const z=(-Math.cos(p.yaw)*f-Math.sin(p.yaw)*r)/norm;
  const physics=zone?.motion;
  const tuckAtTakeoff=physics&&p.grounded&&input.jump&&!p.jumpHeld&&input.duck&&!p.crouch;
  if(physics)tuck(p,!!input.duck&&!tuckAtTakeoff,zone);
  else p.crouch=!!input.duck||!!(p.crouch&&zone?.allows&&!zone.allows(p.x,p.z,p.y));
  const speed=bonus.speed*moveScale(p)*(physics?
    (p.crouch?physics.crawl:input.walk?physics.walk:physics.run)*(p.infected?(p.boost>0?1.48:1):p.fighter?(p.fighter.mode==='blade'?1.05:p.fighter.charge?.64:.91):weaponSpeedScale(p.weapon,p.zoomLevel)):
    p.infected?(p.crouch?2.6:6.25)*(p.boost>0?1.48:1):(p.crouch?2.15:input.walk?2.7:6)*weaponSpeedScale(p.weapon,p.zoomLevel));
  if(p.grounded&&input.jump&&!p.jumpHeld&&!p.curing){p.vy=bonus.jump*(p.elite?1.055:1)*(p.haste||1)*(physics?.jump??(p.infected?9.55:301.993378*.0254));p.grounded=false;}
  if(tuckAtTakeoff)tuck(p,true,zone);
  p.jumpHeld=!!input.jump;
  if(p.grounded){
    const t=Math.min(1,12*dt);
    p.vx+=(x*speed-p.vx)*t;p.vz+=(z*speed-p.vz)*t;
  }else{
    const k=Math.hypot(x,z);
    if(physics)airControl(p,x,z,speed,dt,physics);
    else if(k){
      const wished=(p.vx*x+p.vz*z)/k;
      const push=clamp(Math.min(.762,6*k)-wished,0,12*speed*k*dt);
      p.vx+=push*x/k;p.vz+=push*z/k;
    }
    const gravity=physics?.gravity??20.32;
    p.y+=(p.vy-gravity*dt*.5)*dt;p.vy-=gravity*dt;
    if(p.y<=0){p.y=0;p.vy=0;p.grounded=true;}
  }
  if(zone){
    zone.walk(p,p.x+p.vx*dt,p.z+p.vz*dt);
    advanceEyes(p,dt,physics&&((q,height)=>zone.allows(q.x,q.z,q.y,physics.radius,height,.002)));
    return;
  }
  p.x+=p.vx*dt;p.z+=p.vz*dt;
  const dist=Math.hypot(p.x,p.z);
  if(dist>limit){
    const dx=p.x/dist,dz=p.z/dist,k=Math.max(0,p.vx*dx+p.vz*dz);
    p.x=dx*limit;p.z=dz*limit;p.vx-=k*dx;p.vz-=k*dz;
  }
  advanceEyes(p,dt);
}
// Ray versus upright torso / spherical head. Choose the first intersection,
// including for two targets directly behind one another.
export function trace(p,d,bots,range){
  const y=p.y+sightHeight(p,eyeLevel(p));
  let distance=range,hit=null,head=false;
  for(const b of bots){
    if(b.hp<=0||b.respawning)continue;
    const k=b.mother?1.115:1,h=aimHeight(b),dx=b.x-p.x,dz=b.z-p.z,dy=h-y;
    const hx=dx+(b.head?.x||0),hz=dz+(b.head?.z||0);
    const dot=dx*d.x+dz*d.z;
    const t=hx*d.x+hz*d.z+dy*d.y,disc=(headRadius*k)**2-hx*hx-dy*dy-hz*hz+t*t;
    if(disc>=0&&t>0){
      const a=t-Math.sqrt(disc);
      if(a>0&&a<distance){distance=a;hit=b;head=true;}
    }
    const a=d.x*d.x+d.z*d.z;
    const cone=dot*dot-a*(dx*dx+dz*dz-(bodyWidth(b)*k)**2);
    if(cone>=0&&a>1e-8){
      const r=(dot-Math.sqrt(cone))/a;
      if(r>0&&r<distance&&y+d.y*r>=(b.y||0)&&y+d.y*r<h-.13*k){distance=r;hit=b;head=false;}
    }
  }
  return {distance,hit,head,x:p.x+d.x*distance,y:y+d.y*distance,z:p.z+d.z*distance};
}
export class Drill {
  constructor(mode,settings={},emit=()=>{},random=Math.random){
    this.siege=mode==='siege';this.zone=this.siege?(settings.zone||terminal):null;this.emit=emit;this.random=random;
    this.options={task:'static',count:7,arc:90,headOnly:false,classic:false,precise:false,weapon:'ak47',role:'random',rule:'hero',strain:'rush'};
    this.configure(settings);
  }
  configure(update={},keepScore=false){
    const o=this.options;
    const carry=keepScore&&this.match&&!this.match.result&&(!update.rule||update.rule===o.rule);
    if(carry&&this.done)nextRound(this.match);
    if(tasks.includes(update.task))o.task=update.task;
    if([1,3,5,7,9,12].includes(update.count))o.count=update.count;
    if([90,180,360].includes(update.arc))o.arc=update.arc;
    if(guns.includes(update.weapon))o.weapon=update.weapon;
    for(const f of ['headOnly','classic','precise'])if(typeof update[f]==='boolean')o[f]=update[f];
    if(strains.includes(update.strain))o.strain=update.strain;
    if(['random','human','mother'].includes(update.role))o.role=update.role;
    const sites=this.zone?.sites||(this.zone?.id==='vega'?surveySites:null);
    if(['classic','hero'].includes(update.rule)||update.rule==='roam'&&sites)o.rule=update.rule;
    if(update.rule==='evolution'&&this.siege&&this.zone?.motion&&(this.zone.extra===true||['map34','wind'].includes(this.zone.id)))o.rule=update.rule;
    if(sites){
      if(Object.hasOwn(sites,update.site))o.site=update.site;
      else if(!Object.hasOwn(sites,o.site))o.site=Object.keys(sites)[0];
      if(o.rule==='roam'&&o.role==='random')o.role='human';
    }
    this.profile=profile(update.profile??this.profile??{pack:{primary:o.weapon}});
    this.bonus=attributes(this.siege?this.profile.skills:null);
    if(this.siege)Object.assign(o,{task:'siege',headOnly:false,precise:false,weapon:this.profile.pack.primary});
    if(!carry)this.match=this.siege&&o.rule!=='roam'?startMatch():null;
    this.reset();
  }
  advance(profileState){
    if(!this.done||!nextRound(this.match))return false;
    this.profile=profile(profileState??this.profile);
    this.bonus=attributes(this.profile.skills);
    this.options.weapon=this.profile.pack.primary;
    this.reset();
    return true;
  }
  setUniform({team,agentId,gloveId}){
    if(!this.siege)return;
    this.uniform={team,agentId,gloveId};
    Object.assign(this.p,this.uniform);
  }
  reset(){
    const w=getWeapon(this.options.weapon);
    this.now=0;this.elapsed=0;this.started=false;this.done='';this.stats=emptyStats();this.marks=[];this.series=this.number=0;
    this.chain=null;this.nextShot=0;this.reloadEnd=0;this.latched=false;this.recoil=0;this.recoverZoom=0;
    this.p={x:0,y:0,z:0,vx:0,vy:0,vz:0,yaw:0,pitch:0,crouch:false,grounded:true,eyeLevel:STAND,
      eyeVelocity:0,jumpHeld:false,weapon:w.id,alive:true,health:100,zoomLevel:0,ammo:w.magazine,
      reloadRemaining:0,team:'CT',agentId:'ct-sas',...this.uniform};
    this.drops=[];this.bots=[];this.press=0;
    this.releaseAt=0;
    if(this.siege){
      this.bag=new Rucksack(this,this.profile.pack);
      this.ordnance=new Ordnance(this);
      this.bio=new Infection(this);
    }
    else if(!this.wall)for(let i=0;i<this.options.count;i++)this.spawn(i,true);
    this.emit('reset');
  }
  get wall(){return this.options.task==='wall';}
  get weapon(){return this.bag?.weapon??getWeapon(this.p.weapon);}
  get remaining(){return this.options.task==='time'?Math.max(0,60-this.elapsed):this.elapsed;}
  get timed(){return this.options.task==='time'||this.options.task==='race';}
  spawn(i,initial=false){
    const o=this.options,arc=o.arc*Math.PI/180;
    const side=i%2?1:-1;
    const slot=i===0?0:side*Math.ceil(i/2);
    const step=arc/(o.count+(o.count%2?0:1));
    let angle=slot*step,r=i===0?11:9+3.45*((i+1)%3);
    if(!initial){
      const position=()=>[(this.random()-.5)*arc,8.8+this.random()*8.2];
      for(let pass=0;pass<12;pass++){
        [angle,r]=position();
        if(this.bots.every(b=>!b||b.i===i||b.hp<=0||Math.hypot(b.x-Math.sin(angle)*r,b.z+Math.cos(angle)*r)>1.85))break;
      }
    }
    const b={i,hp:100,max:100,infected:false,angle,r,phase:this.random()*tau,
      x:Math.sin(angle)*r,z:-Math.cos(angle)*r,yaw:-angle,flash:0,gait:0,speed:0};
    this.bots[i]=b;
  }
  end(reason){
    if(this.done)return;
    this.done=reason;this.p.zoomLevel=0;
    if(this.bio?.ultimate)this.bio.ultimate.choosing=false;
    closeRound(this.match,reason,this);
    this.emit('done',reason);
  }
  select(action,id){
    if(this.bio?.ultimate?.choosing||this.p.fighter||this.p.apex&&this.bio?.ultimate)return this.bio.ultimate.switch(this.p,action);
    if(!this.bag||this.releaseAt)return false;
    const item=this.bag.pick(action,id);
    if(this.p.bind>0&&this.bag.guns.includes(item))return false;
    return this.bag.equip(item);
  }
  switchGun(id){
    if(this.p.fighter||this.bio?.ultimate?.choosing)return false;
    if(this.siege)return this.bag.guns.includes(id)&&this.bag.equip(id);
    if(this.done||!guns.includes(id)||id===this.p.weapon)return;
    const p=this.p;
    this.options.weapon=p.weapon=id;this.series++;this.number=0;
    p.ammo=getWeapon(id).magazine;
    p.zoomLevel=this.recoverZoom=0;
    this.reloadEnd=p.reloadRemaining=0;this.nextShot=this.now+400;
    this.chain=null;this.recoil=0;this.emit('equip',id);
  }
  zoom(){
    if(this.done||this.reloadEnd||this.p.fighter||this.p.infected||this.bio?.ultimate?.choosing)return;
    this.recoverZoom=0;
    this.p.zoomLevel=(this.p.zoomLevel+1)%this.weapon.zoomFovs.length;
  }
  reload(){
    if(this.bio?.ultimate?.choosing)return false;
    const w=this.weapon,p=this.p;
    if(p.fighter)return this.bio.ultimate.reload(p);
    if(this.done||w.slot>2||p.infected||p.ammo>=w.magazine||this.reloadEnd||this.siege&&p.reserve<=0)return;
    this.reloadEnd=this.now+w.reloadTime*1000;this.series++;this.number=0;
    this.recoverZoom=p.zoomLevel=0;p.reloadDuration=p.reloadRemaining=w.reloadTime;p.reloadEmpty=!p.ammo;
    this.emit('reload',w.id);
  }
  kick(){
    const k=chainKick(this.weapon,this.chain,this.now,this.p);
    const scale=this.weapon.recoilScale??this.bonus.steady;
    if(!k||scale===1)return k;
    return {...k,yaw:k.yaw*scale,pitch:k.pitch*scale};
  }
  view(){
    const p=this.p;
    if(p.respawning===Infinity){
      const follow=this.bots.find(b=>b.infected&&b.hp>0);
      if(follow)return {yaw:follow.look,pitch:-.15,x:follow.x,y:follow.y+1.68,z:follow.z};
    }
    const v=this.options.classic&&this.weapon.slot<3?visualKick(this.kick()):{pitch:this.recoil,yaw:0};
    return {yaw:p.yaw+v.yaw,pitch:aimPitch(p.pitch,v.pitch),x:p.x,y:p.y+sightHeight(p),z:p.z};
  }
  hit(b,head,amount){
    const s=this.stats;
    b.hp=Math.max(0,b.hp-amount);b.flash=.09;
    if(!b.hp){
      s.kills++;s.heads+=Number(head);s.streak++;s.best=Math.max(s.best,s.streak);
      b.respawn=this.now+(this.timed?125:310);
      this.emit('kill',{x:b.x,z:b.z,head,elite:b.elite});
    }
    if(this.options.task==='race'&&s.kills>=100)this.end('complete');
  }
  pulse(){this.bio?.skill();}
  shoot(){
    if(this.bio?.ultimate?.choosing)return;
    const p=this.p,w=this.weapon,s=this.stats,o=this.options;
    if(w.slot>2||p.infected||p.fighter||p.bind>0||!p.alive||this.done||p.ammo<=0||this.reloadEnd)return;
    const kick=o.classic?this.kick():null;
    const base=accuracyForShot(w,p,p.zoomLevel);
    const accuracy=kick?classicAccuracy(base,kick):base;
    this.started=true;
    p.ammo--;s.shots++;this.number++;
    const targets=this.siege?this.bots.filter(b=>b.infected):this.bots;
    let landed=false;
    for(let pellet=0;pellet<(w.pellets||1)&&!this.done;pellet++){
      const dir=sampleShotDirection(p.yaw+(kick?.yaw||0),aimPitch(p.pitch,kick?.pitch||0),
        o.precise?{inaccuracy:0,spread:0}:accuracy,this.random);
      if(this.projectile(dir,targets,pellet))landed=true;
    }
    if(landed)s.hits++;else s.streak=0;
    this.recoverAfterShot(w,p,o);
  }
  projectile(dir,targets,pellet){
    const p=this.p,w=this.weapon,o=this.options;
    const contact=this.zone?.sweep?{}:null;
    const end=this.siege?this.bio.intercept(dir,w.range,contact):w.range;
    const ray=trace(p,dir,targets,end);
    if(this.wall&&dir.z<0){
      const t=(WALL-p.z)/dir.z;
      const x=p.x+dir.x*t,y=p.y+sightHeight(p)+dir.y*t;
      if(Math.abs(x)<=7.75&&y>=0&&y<7.6){
        const mark={x,y,n:this.number,series:this.series,weapon:w.id,classic:o.classic};
        this.marks.push(mark);if(this.marks.length>200)this.marks.shift();
        this.emit('mark',mark);
      }
    }
    const blocked=this.siege&&blockShot(this.bio.players,{x:p.x,y:p.y+sightHeight(p),z:p.z},dir,ray.distance);
    if(blocked){
      ray.distance=blocked.distance;ray.hit=null;ray.head=false;
      ray.x=p.x+dir.x*ray.distance;ray.y=p.y+sightHeight(p)+dir.y*ray.distance;ray.z=p.z+dir.z*ray.distance;
    }
    const {hit,head,distance}=ray;
    if(!pellet)this.emit('shot',{w,dir,ray});
    if(!blocked&&!hit&&contact&&end<w.range&&Number.isFinite(contact.ny))
      this.emit('strikeSurface',{...contact,x:ray.x,y:ray.y,z:ray.z,pellet});
    if(blocked){
      shieldHit(this.bio,blocked.owner,w.damage,p);
    }else if(hit&&(!o.headOnly||head)){
      const amount=Math.max(1,Math.floor(w.damage*(head?w.headMultiplier:1)*Math.pow(w.rangeModifier??.98,distance/12.7)));
      if(this.siege){
        const evolution=this.bio.evolution;
        this.bio.damage(hit,amount,head,p,true,evolution&&w.pellets>1?2.25:1);
        if(evolution&&w.zoomStyle==='scope'&&!this.done){
          // Continue the original ray at most twice. Its world limit stays
          // fixed; an intervening shield can still stop the rest of a shot.
          const passed=new Set([hit]);
          const origin={x:p.x,y:p.y+sightHeight(p),z:p.z};
          for(let n=1;n<=2&&!this.done;n++){
            const next=trace(p,dir,targets.filter(a=>!passed.has(a)),end);
            const guard=blockShot(this.bio.players,origin,dir,next.distance);
            const power=w.damage*.75**n;
            if(guard){shieldHit(this.bio,guard.owner,power,p);break;}
            if(!next.hit)break;
            passed.add(next.hit);
            this.bio.damage(next.hit,Math.floor(power*(next.head?w.headMultiplier:1)*
              Math.pow(w.rangeModifier??.98,next.distance/12.7)),next.head,p,true);
          }
        }
      }
      else{this.emit('impact',{head,amount,ray});this.hit(hit,head,amount);}
      return true;
    }
    if(hit&&!pellet)this.emit('body');
    return false;
  }
  recoverAfterShot(w,p,o){
    if(o.classic)this.chain=advanceChain(w,this.chain,this.now,FEEL_REVISION,p,p.zoomLevel);
    else{
      this.recoil=Math.min(.1,this.recoil+w.recoil*.55);
      p.pitch=aimPitch(p.pitch,w.recoil*.35);
    }
    // Only carry fractional overshoot between adjacent shots. Starting
    // a new burst one entire tick in the past awards an extra shot.
    const adjacent=this.nextShot>0&&this.now-this.nextShot<STEP*1000-1e-6;
    this.nextShot=(adjacent?this.nextShot:this.now)+w.fireInterval*1000;
    if(w.unzoomsAfterShot){this.recoverZoom=p.zoomLevel;p.zoomLevel=0;}
    if(!p.ammo)this.reload();
  }
  tickBots(dt){
    for(const b of this.bots){
      if(b.hp<=0){
        if(this.now>=b.respawn)this.spawn(b.i);
        continue;
      }
      b.flash=Math.max(0,b.flash-dt);
      if(this.options.task==='strafe'){
        const phase=this.elapsed*(1.45+.16*(b.i%4))+b.phase;
        const swing=Math.min(1.8,b.r*this.options.arc*Math.PI/180/(this.options.count+1)*.62);
        const angle=b.angle+swing/b.r*Math.sin(phase);
        const x=Math.sin(angle)*b.r,z=-Math.cos(angle)*b.r;
        b.gait+=Math.hypot(x-b.x,z-b.z)*5;
        b.x=x;b.z=z;b.speed=Math.cos(phase)*swing;
      }
      b.yaw=Math.atan2(this.p.x-b.x,this.p.z-b.z);
    }
  }
  tick(input={},dt=STEP){
    if(this.done||this.bio?.trial&&!this.elapsed&&!this.p.fighter&&!this.p.apex)return;
    if(this.bio?.ultimate?.choosing)input={};
    this.now+=dt*1000;
    if(!this.timed||this.started)this.elapsed+=dt;
    if(this.options.task==='time'&&this.elapsed>=60-1e-8){this.elapsed=60;this.end('complete');return;}
    const p=this.p,oldY=p.y,grounded=p.grounded&&!p.respawning;
    if(!p.respawning)move(p,input,dt,this.zone,this.bonus);
    if(this.reloadEnd){
      p.reloadRemaining=Math.max(0,(this.reloadEnd-this.now)/1000);
      if(!p.reloadRemaining){
        const amount=Math.min(this.weapon.magazine-p.ammo,p.reserve??Infinity);
        p.ammo+=amount;if(this.siege)p.reserve-=amount;
        this.reloadEnd=0;this.chain=null;this.emit('loaded');
      }
    }
    this.recoil=Math.max(0,this.recoil-dt*.15);
    if(this.recoverZoom&&this.now>=this.nextShot){p.zoomLevel=this.recoverZoom;this.recoverZoom=0;}
    if(this.siege){
      this.bio.update(dt,input);
      if(this.zone.motion)followGround(p,this.zone,grounded,oldY,dt);
      if(!this.done)this.ordnance.update(dt);
    }else this.tickBots(dt);
    if(this.done||p.infected||p.fighter)return;
    if(p.bind>0&&this.weapon.slot<3){this.ordnance?.cancel();this.press=0;this.latched=!!input.fire;return;}
    if(this.weapon.slot>=3){this.ordnance?.trigger(input);return;}
    if(input.tap)this.press=this.now+90;
    const trigger=this.press>this.now||input.fire&&(!this.latched||this.weapon.automatic);
    if(trigger&&this.now+1e-6>=this.nextShot&&!this.reloadEnd&&p.ammo>0){
      this.press=0;this.shoot();
    }
    this.latched=!!input.fire;
  }
}
