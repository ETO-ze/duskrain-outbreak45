import {blockShot,shieldHit,clearControl,resetEffects,hiddenFrom,unmask} from './mutations.mjs';
import {sightHeight} from './siege-motion.mjs';

// Seconds, metres and damage in Toy's 120 Hz simulation. Damage and recharge
// rates are tuned for twelve players and the collision scale of these maps.
export const heroRules=Object.freeze({
  time:45,serum:15,channel:2,escape:1.7,unhurt:12,shell:2.5,
  slash:.51,arc:2.65,lunge:4.15,rush:.24,slashCD:5,
  rounds:6,reload:1.65,shot:.73,charge:1.32,cannonCD:6.5,radius:3.85,
  ray:.74,rayCD:3.8,reach:36
});
const R=heroRules;
const alive=a=>a.hp>0&&!a.respawning;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const yaw=a=>a.i?a.look:a.yaw;
const decay=(t,dt)=>t>dt+1e-7?t-dt:0;
const eye=a=>({x:a.x,y:a.y+sightHeight(a,1.48),z:a.z});
const direction=(a,pitch)=>({x:-Math.sin(yaw(a))*Math.cos(pitch),y:Math.sin(pitch),z:-Math.cos(yaw(a))*Math.cos(pitch)});
const endpoint=(o,d,t)=>({x:o.x+d.x*t,y:o.y+d.y*t,z:o.z+d.z*t});
// Clip a ray (or one projectile step) against a vertical body, up to the
// nearest solid surface. Projecting only on XZ misses targets directly
// below a vent, and can also hit someone crouching below a level shot.
function contact(o,dx,dy,dz,end,b,r,height,floor=0){
  const x=b.x-o.x,z=b.z-o.z,y=b.y-o.y;
  const a=dx*dx+dz*dz,d=x*dx+z*dz,c=x*x+z*z-r*r;
  let enter=0,leave=end;
  if(a>1e-12){
    const det=d*d-a*c;
    if(det<0)return Infinity;
    const k=Math.sqrt(det);
    enter=Math.max(0,(d-k)/a);
    leave=Math.min(leave,(d+k)/a);
  }else if(c>0)return Infinity;
  const top=y+(b.crouch||b.tucked?Math.min(height,1.19):height);
  if(Math.abs(dy)>1e-10){
    const bottom=(y+floor)/dy,lid=top/dy;
    enter=Math.max(enter,Math.min(bottom,lid));
    leave=Math.min(leave,Math.max(bottom,lid));
  }else if(y+floor>0||top<0)return Infinity;
  return enter<=leave&&enter<end?enter:Infinity;
}
function resetWeapon(g){
  g.ordnance.cancel();
  g.p.reloadRemaining=g.p.zoomLevel=g.releaseAt=g.recoil=g.recoverZoom=g.press=g.reloadEnd=0;
  g.nextShot=g.now+230;g.chain=null;g.latched=true;
}
export function cancelHeroInput(p){
  if(p.fighter)p.fighter.charge=0;
  if(p.ray){p.ray=0;p.rayTarget=null;}
  if(p.heavyWind)p.heavyWind=0;
  p.curing=0;
}
export function evolutionAction(bio,a){
  if(!bio?.ultimate||bio.g.done||bio.prep||!alive(a)||a.hero)return '';
  if(a.infected&&!a.mother&&(a.curing||a.serum>0))return a.curing?'停止注射':'注射血清';
  if(!bio.ultimate.open)return '';
  if(!a.infected&&!a.heroUsed)return '变身英雄';
  if(a.mother&&!a.apex)return '终极母体';
  return '';
}
function heroKit(a,mode){
  // The role belongs to the round, never to the player's weapon wheel.
  a.fighter={mode,ammo:mode==='cannon'?R.rounds:0,reload:0,lock:.29,draw:.29,charge:0,dash:0,dashYaw:0,
    slashCD:0,cannonCD:0,swing:0,kick:0,combo:0,hitMask:0};
}
export class Ultimate{
  constructor(bio){
    this.bio=bio;this.g=bio.g;this.open=false;this.shells=[];this.opened=0;this.choosing=false;
    for(const a of bio.players){
      a.fighter=null;a.heroUsed=false;a.elite=false;
      a.serum=a.curing=a.quiet=a.shellHit=0;a.shell=false;
      a.ray=a.rayCD=0;a.ranged=false;a.rayTarget=null;
    }
  }
  start(){
    if(this.open||this.bio.prep||this.bio.clock>R.time+1e-7||this.g.done)return false;
    this.open=true;this.opened=this.g.elapsed;this.bio.phase='ultimate';
    // Outnumbered carriers need to survive the first coordinated volley.
    this.pressure=Math.min(1,Math.max(0,(this.bio.humans-2)/6));
    for(const a of this.bio.players){
      if(a.infected)this.strengthen(a);
      a.decision=this.g.elapsed+.6+((a.i*37)%17)*.32;
    }
    this.g.emit('ultimate');
    return true;
  }
  strengthen(a){
    if(a.elite||a.respawning===Infinity)return;
    a.elite=true;
    const amount=a.mother?580+Math.round(1210*this.pressure):310+Math.round(465*this.pressure);
    a.max+=amount;
    if(alive(a))a.hp=Math.min(a.max,a.hp+amount);
    a.shell=a.quiet>=R.unhurt;
  }
  promote(a){
    if(!this.open||!a.mother||a.apex||!alive(a)||this.g.done)return false;
    a.apex=true;a.jumpWait=0;
    const gain=1410+Math.round(1650*this.pressure);
    a.max+=gain;a.hp=Math.min(a.max,a.hp+gain);
    if(!this.bio.trial||!a.i)a.skill=Math.min(.65,a.skill);
    a.immune=Math.max(a.immune,.7);
    if(a===this.g.p){a.health=a.hp;this.g.emit('apex');}
    return true;
  }
  transform(a,mode){
    const {bio,g}=this;
    if(!this.open||g.done||!alive(a)||a.infected||a.hero||a.heroUsed||
       !['blade','cannon'].includes(mode)||a===g.p&&!this.choosing)return false;
    if(a===g.p)this.choosing=false;
    a.hero=a.heroUsed=bio.heroChosen=true;
    // A newly cured survivor may transform straight away. The escape
    // cloak and speed boost belong to the survivor, never to the hero.
    a.veil=0;
    a.head=null;a.shield=0;a.skill=0;a.immune=1.25;a.extra=a.cool=a.attack=a.blind=0;
    a.hp=a.max=Math.round((bio.humans===1?7000:bio.humans<=3?5100:3450)*(a===g.p?g.bonus.vitality:1))+(a.veteran?300:0);
    clearControl(a);heroKit(a,mode);
    if(a===g.p){
      resetWeapon(g);g.ordnance.missiles.length=g.ordnance.zones.length=0;
      a.health=a.hp;g.emit('hero',true);
    }else if(!g.p.hero&&!g.p.infected&&bio.humans===1)g.emit('hero',false);
    return true;
  }
  use(a=this.g.p){
    const {bio,g}=this;
    if(!evolutionAction(bio,a))return false;
    if(!a.infected){
      if(a!==g.p||this.choosing)return false;
      this.choosing=true;
      return true;
    }
    if(a.mother)return this.promote(a);
    if(a.curing){a.curing=0;return true;}
    // The 15s window limits the start of the channel. The last two
    // seconds are actionable, even when the channel ends after expiry.
    if(!a.serum||a.charge||a.attack||a.heavyWind)return false;
    a.curing=R.channel;
    a.boost=a.guard=a.veil=0;
    if(a===g.p)g.emit('inject');
    return true;
  }
  cure(a){
    const {bio,g}=this;
    resetEffects(a);
    Object.assign(a,{hp:100,max:100,health:100,infected:false,mother:false,apex:false,elite:false,
      head:null,hero:false,fighter:null,run:null,skill:2.5,immune:R.escape,veil:R.escape,serum:0,curing:0,attack:0,quiet:0,
      shell:false,shellHit:0,think:0,aimAt:null,level:0,cool:.35,magazine:bio.rifle.magazine});
    bio.evolution?.reset(a);
    if(a===g.p){
      resetWeapon(g);a.weapon=g.bag.items.primary;g.bag.fill();
      g.emit('equip',a.weapon);g.emit('cured');
    }
    bio.count();
    if(!bio.remaining)g.end('cleared');
  }
  convert(a){
    if(a===this.g.p)this.choosing=false;
    Object.assign(a,{fighter:null,serum:0,curing:0,quiet:0,shellHit:0,shell:false,elite:false,apex:false,
      ranged:false,rayTarget:null,ray:0,rayCD:0});
    if(this.open)this.strengthen(a);
    // A projectile belongs to the faction that fired it.
    this.shells=this.shells.filter(s=>s.owner!==a);
  }
  infection(a){
    if(a.mother)return;
    a.serum=R.serum;
    if(a===this.g.p)this.g.emit('serum');
  }
  hurtHero(a,b,multiplier=1){
    const g=this.g;
    const power=Math.round((a.apex?1680:a.mother?990:760+85*a.level)*multiplier);
    if(this.bio.evolution)return this.bio.evolution.contact(a,b,power);
    const points=Math.min(b.hp,power);
    b.hp-=points;b.immune=.28;b.flash=.16;
    if(a===g.p){this.bio.impact+=points;g.emit('impact',{head:false,amount:points});}
    if(b===g.p){b.health=b.hp;g.emit('hurt',a);}
    if(b.hp<=0)return true;
    // Armour absorbs the contact. The next claw can hurt again after the
    // short recovery, not on every physics substep of one swing.
    return false;
  }
  damaged(a){
    if(a.curing&&a===this.g.p)this.g.emit('interrupted',a.serum>0);
    a.quiet=0;a.curing=0;
    if(a.shell&&!a.shellHit)a.shellHit=R.shell;
  }
  switch(a,action){
    if(a===this.g.p&&this.choosing){
      if(action==='primary')return this.transform(a,'blade');
      if(action==='secondary')return this.transform(a,'cannon');
      return false;
    }
    if(a.apex&&a.infected&&alive(a)&&!this.g.done&&!a.ray&&!a.heavyWind&&!a.curing){
      const ranged=action==='secondary'?true:action==='knife'?false:
        ['nextWeapon','previousWeapon','lastWeapon'].includes(action)?!a.ranged:a.ranged;
      if(ranged===a.ranged)return false;
      a.attack=0;a.ranged=ranged;a.cool=Math.max(a.cool,.22);
      if(a===this.g.p)this.g.emit('apexSwitch',ranged);
      return true;
    }
    return false;
  }
  reload(a){
    const f=a.fighter;
    if(!f||f.mode!=='cannon'||f.reload||f.ammo>=R.rounds||f.charge||this.g.done||!alive(a))return false;
    f.reload=R.reload;if(a===this.g.p)this.g.emit('heroReload');
    return true;
  }
  beginRay(a,target=null){
    if(!alive(a)||!a.apex||!a.ranged||a.ray||a.cool||a.rayCD||a.charge||a.heavyWind||a.immune>.6||a.blind||this.g.done)return false;
    unmask(a);a.guard=a.attack=0;
    a.ray=R.ray;a.rayTarget=target;
    if(target?.i){target.rayThreat=a;target.dodge=null;}
    this.focusRay(a);
    this.g.emit('rayWarning',{actor:a,target});
    return true;
  }
  focusRay(a){
    const t=a.rayTarget;
    if(!t){a.rayDir=direction(a,a.pitch);return;}
    // Commit the bot's aim during the red warning flash. Moving sideways
    // or ducking behind cover after that point makes a real difference.
    if(a.ray<.32)return;
    const v=eye(a),x=t.x+.12*(t.vx||0)-v.x,z=t.z+.12*(t.vz||0)-v.z;
    const y=t.y+(t.crouch?.78:1.18)-v.y,len=Math.hypot(x,y,z)||1;
    a.rayDir={x:x/len,y:y/len,z:z/len};
  }
  discharge(a){
    const {g,bio}=this,start=eye(a),d=a.rayDir;
    a.rayCD=R.rayCD;a.cool=.4;a.rayTarget=null;
    let end=bio.zone.barrier(start.x,start.y,start.z,d.x,d.y,d.z,R.reach);
    let victim=null;
    for(const b of bio.players){
      if(b.infected||!alive(b)||hiddenFrom(b,a))continue;
      const t=contact(start,d.x,d.y,d.z,end,b,.46,1.85);
      if(t<end){victim=b;end=t;}
    }
    g.emit('deathRay',{actor:a,start,end:endpoint(start,d,end),amount:1});
    if(a===g.p)bio.strikes++;
    if(victim)bio.attack(a,victim,1,'ray');
  }
  // The line and the artwork use the same eye and heading as the camera.
  // A damage event only counts once per swing even when sweeping 29 ticks.
  sweep(a,dashing){
    const f=a.fighter,bio=this.bio,face=dashing?f.dashYaw:yaw(a);
    const frontX=-Math.sin(face),frontZ=-Math.cos(face);
    for(const b of bio.players){
      if(!b.infected||!alive(b)||b.immune||(f.hitMask&(1<<b.i)))continue;
      const d=distance(a,b);
      if(d>R.arc||Math.abs(a.y-b.y)>1.58||
         (b.x-a.x)*frontX+(b.z-a.z)*frontZ<d*(dashing?.20:.48)||!bio.zone.sight(a,b))continue;
      const hit=f.hitMask;
      f.hitMask|=1<<b.i;
      const before=b.hp;
      bio.damage(b,dashing?1630:690,false,a);
      if(before>b.hp&&a===this.g.p&&!hit)this.g.stats.hits++;
      if(this.g.done)break;
    }
  }
  launch(a,pitch){
    const f=a.fighter,origin=eye(a),d=direction(a,pitch);
    this.shells.push({...origin,vx:d.x*30,vy:d.y*30,vz:d.z*30,life:2.25,owner:a});
    f.ammo--;f.lock=R.shot;f.kick=.26;a.flashShot=.10;
    this.g.emit('heroShot',{actor:a,origin,d});
    if(!f.ammo)this.reload(a);
  }
  explode(s){
    const {g,bio}=this;
    let landed=false;
    const point={x:s.x,y:s.y,z:s.z};
    g.emit('heroBlast',point);
    for(const b of bio.players){
      if(!b.infected||!alive(b)||b.immune)continue;
      const dx=b.x-s.x,dy=b.y+1.02-s.y,dz=b.z-s.z;
      const d=Math.hypot(dx,dy,dz);
      if(d>=R.radius||bio.zone.barrier(s.x,s.y,s.z,dx,dy,dz,1)<.999)continue;
      const block=blockShot(bio.players,s,{x:dx,y:dy,z:dz},1);
      if(block&&block.owner!==b)continue;
      const amount=985*(1-.83*d/R.radius);
      if(block)shieldHit(bio,b,amount,s.owner);
      else{
        const hp=b.hp;bio.damage(b,amount,false,s.owner,true);
        if(b.hp<hp)landed=true;
      }
      if(g.done)break;
    }
    if(landed&&s.owner===g.p)g.stats.hits++;
  }
  flight(dt){
    const {bio}=this;
    for(let i=this.shells.length-1;i>=0;i--){
      const s=this.shells[i],dx=s.vx*dt,dy=(s.vy-3.2*dt)*dt,dz=s.vz*dt;
      s.vy-=6.4*dt;s.life-=dt;
      let t=bio.zone.barrier(s.x,s.y,s.z,dx,dy,dz,1);
      const length=dx*dx+dy*dy+dz*dz;
      const guard=blockShot(bio.players,s,{x:dx,y:dy,z:dz},t);
      if(guard)t=guard.distance;
      for(const b of bio.players){
        if(!b.infected||!alive(b))continue;
        t=Math.min(t,contact(s,dx,dy,dz,t,b,.39,1.92));
      }
      const end=t<1||s.life<=0;
      // Keep the blast on the near side of the surface, never inside it.
      const k=end?Math.max(0,t-.022/Math.sqrt(length)):t;
      s.x+=k*dx;s.y+=k*dy;s.z+=k*dz;
      if(end){
        this.shells.splice(i,1);this.explode(s);
        if(this.g.done)break;
      }
    }
  }
  beam(a,pitch){
    const {g,bio}=this,f=a.fighter,amount=Math.min(1,f.charge/R.charge);
    const start=eye(a),d=direction(a,pitch);
    let end=bio.zone.barrier(start.x,start.y,start.z,d.x,d.y,d.z,48);
    const guard=blockShot(bio.players,start,d,end);
    if(guard)end=guard.distance;
    const damage=Math.round(380+1940*amount**1.6);
    const targets=[];
    for(const b of bio.players){
      if(!b.infected||!alive(b)||b.immune)continue;
      const t=contact(start,d.x,d.y,d.z,end,b,.36+.17*amount,2.12,-.12);
      if(t<end)targets.push({b,t});
    }
    f.cannonCD=R.cannonCD;f.charge=0;f.lock=.65;f.kick=.35;a.flashShot=.14;
    g.emit('heroBeam',{actor:a,start,end:endpoint(start,d,end),amount});
    if(a===g.p){g.stats.shots++;if(targets.length)g.stats.hits++;}
    targets.sort((u,v)=>u.t-v.t);
    for(let i=0;i<Math.min(4,targets.length)&&!g.done;i++)
      bio.damage(targets[i].b,damage*.84**i,false,a,true);
    if(guard&&!g.done)shieldHit(bio,guard.owner,damage,a);
  }
  command(a,input,dt,pitch=a.pitch){
    const f=a.fighter;
    if(this.g.done||!f||f.lock||f.draw||!alive(a))return;
    const alt=input.alt||input.altTap,trigger=input.fire||input.tap;
    const g=this.g,player=a===g.p;
    if(f.mode==='blade'){
      const slash=alt&&!f.slashCD&&!a.jet;
      if(!slash&&!trigger)return;
      if(slash){
        f.dash=R.rush;f.dashYaw=yaw(a);f.slashCD=R.slashCD;clearControl(a);
      }
      f.lock=slash?.72:R.slash;f.swing=slash?.45:.35;f.combo++;f.hitMask=0;
      if(player)g.stats.shots++;
      g.emit('heroCut',{actor:a,dash:!!slash});this.sweep(a,slash);
      return;
    }
    if(f.reload||a.bind){f.charge=0;return;}
    if(alt&&!f.cannonCD){
      if(!f.charge&&player)g.emit('heroCharge');
      f.charge=Math.min(R.charge,f.charge+dt);
    }else if(f.charge){
      this.beam(a,pitch);
    }else if(trigger&&f.ammo){
      if(player)g.stats.shots++;
      this.launch(a,pitch);
    }
  }
  // Both human roles use the same attacks and animation windows. Bots wait
  // for a clear corridor, lead slower shells, and never dash across a shaft.
  bot(a,target,d,dt){
    const {g,bio}=this,f=a.fighter;
    if(!target||!alive(target)||a.blind||d>40||hiddenFrom(target,a)||
       g.ordnance.blocked(a,target)||!bio.zone.sight(a,target)){
      f.charge=0;return;
    }
    a.look=Math.atan2(a.x-target.x,a.z-target.z);
    const blade=f.mode==='blade';
    const dash=blade&&!a.jet&&a.grounded&&!f.slashCD&&d<5.7&&d>2.15&&Math.abs(target.y-a.y)<.6&&
      (!bio.zone.straight||bio.zone.straight(a,target));
    const lead=blade||f.charge?0:Math.min(.38,d/30);
    const dx=target.x-a.x+(target.vx||0)*lead*.61,dz=target.z-a.z+(target.vz||0)*lead*.61;
    const up=target.y+(f.charge?1.12:.72)+lead*lead*3.2-a.y-sightHeight(a,1.48);
    const aim=Math.atan2(up,d);
    if(!blade)a.look=Math.atan2(-dx,-dz);
    const focus=!blade&&!f.cannonCD&&d>8&&target.mother&&f.charge<R.charge;
    const was=f.lock;
    this.command(a,{alt:dash||focus,fire:blade?d<2.36:d<25},dt,aim);
    // Keep the wind-up and reload from the human weapon. The old AI waited
    // an additional full swing after every completed attack.
    if(!was&&f.lock>0)f.lock+=.065+g.random()*.145;
  }
  tickActor(a,dt){
    const {bio,g}=this;
    if(a.infected){
      if(a.rayCD)a.rayCD=decay(a.rayCD,dt);
      if(a.ray){
        if(a.blind){a.ray=0;a.rayTarget=null;a.rayCD=1;}
        else{
          this.focusRay(a);
          a.ray=decay(a.ray,dt);
          if(!a.ray)this.discharge(a);
        }
      }
      a.quiet+=dt;
      if(a.shellHit){
        a.shellHit=decay(a.shellHit,dt);
        if(!a.shellHit)a.shell=false;
      }
      if(this.open&&!a.shell&&a.quiet>=R.unhurt)a.shell=true;
      if(a.serum)a.serum=decay(a.serum,dt);
      if(a.curing){
        a.curing=decay(a.curing,dt);
        if(!a.curing)this.cure(a);
      }
    }
    if(a.i&&this.open&&g.elapsed>=a.decision&&alive(a)){
      if(a.mother&&!a.apex)this.promote(a);
      if(!a.infected&&!a.hero&&!a.heroUsed){
        const close=a.aimAt&&distance(a,a.aimAt)<6;
        if(close||bio.humans<=3||g.elapsed>a.decision+1+a.i%2)
          this.transform(a,close&&!a.post?.held?'blade':'cannon');
      }
    }
    const f=a.fighter;
    if(!f)return;
    for(const k of ['lock','draw','swing','kick','slashCD','cannonCD'])
      if(f[k])f[k]=decay(f[k],dt);
    if(f.reload){
      f.reload=decay(f.reload,dt);
      if(!f.reload)f.ammo=R.rounds;
    }
    if(f.dash>0){
      const step=R.lunge*Math.min(dt,f.dash)/R.rush;
      const x=a.x,z=a.z;
      bio.zone.walk(a,x-Math.sin(f.dashYaw)*step,z-Math.cos(f.dashYaw)*step);
      f.dash=distance(a,{x,z})<step*.22||a.jet?0:decay(f.dash,dt);
      this.sweep(a,true);
    }
  }
}
