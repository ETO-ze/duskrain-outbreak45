
import {getWeapon} from '../../../shared/weapons.js';
import {laneMemory} from './station-tactics.mjs';
import {assignPosts,defend,pursuePost,pursueLedge,jumpVelocity,evadeRay} from './defense.mjs';
import {combatReport,clearRun} from './combat-report.mjs';
import {survey} from './survey.mjs';
import {sightHeight} from './siege-motion.mjs';
import {Ultimate,heroRules} from './ultimate.mjs';
import {Evolution} from './evolution.mjs';
import {claw,clearStrike,startHeavy,advanceHeavy,strikeTarget} from './claw-strike.mjs';
import {strains,formOf,resetEffects,clearControl,unmask,blockShot,shieldHit,hiddenFrom,
  usePower,considerPower,advancePower,tickSpores,moveScale,lowerShield} from './mutations.mjs';

export const prepSeconds=8,roundSeconds=100;
const dist=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const towards=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const spacing=(a,b)=>Math.abs(a.y-b.y)<1.68&&Math.hypot(a.x-b.x,a.z-b.z,(a.y-b.y)*.79)<1.78;
const alive=a=>a.hp>0&&!a.respawning;
const chance=(rng,n)=>Math.min(n-1,Math.floor(rng()*n));
function shuffle(values,rng){
  const list=[...values];
  for(let i=list.length-1;i;i--){
    const j=chance(rng,i+1);[list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
function spawn(b,pt,zone){
  clearStrike(b);clearRun(b);
  b.x=pt[0];b.z=pt[1];b.y=pt[2]??zone.ground(b.x,b.z);
  b.post=b.hunt=b.leap=null;
  if(b.i)b.rayThreat=b.dodge=null;
  if(b.i)zone.squad?.resetOrders(b);
  if(b.i){b.crouch=b.tucked=false;b.eyeLevel=1.48;}
  b.safe=b.trail=b.plan=b.jet=b.landing=null;b.downedAt=null;b.stalled=0;
  b.stepOffset=b.stepVelocity=0;
  b.vx=b.vy=b.vz=0;b.grounded=true;b.respawning=0;b.attack=0;
  b.kx=b.kz=0;b.blind=0;b.flash=0;b.immune=0;b.swing=0;b.boost=0;
}
function separate(b,others,{walk}){
  // The slash already sweeps the player hull against the static level.
  // Don't let the ordinary crowd spacing cancel a hit halfway through it.
  if(b.fighter?.dash)return;
  for(const o of others){
    if(o===b||o.fighter?.dash||!alive(o)||Math.abs(o.y-b.y)>1.6)continue;
    const x=b.x-o.x,z=b.z-o.z,d=x*x+z*z;
    if(d>=.54**2||d<.00001)continue;
    const push=(.54-Math.sqrt(d))*.48/Math.sqrt(d);
    walk(b,b.x+x*push,b.z+z*push);
  }
}
export class Infection{
  constructor(game){
    this.g=game;this.random=game.random;this.zone=game.zone;
    this.wind=this.zone.id==='wind'&&!!this.zone.motion;
    this.rifle=getWeapon(game.bag?.items.primary||'ak47');
    const {starts,holds}=this.zone;
    if(this.zone.travel&&game.options.rule!=='roam')this.lanes=laneMemory();
    this.prep=prepSeconds;this.clock=roundSeconds;this.airdrop=18;
    this.phase='prep';this.heroChosen=false;this.humans=starts.length;this.infected=0;this.remaining=0;
    this.spores=[];this.sequence=0;this.mutations=0;this.strikes=0;this.impact=0;
    const posts=shuffle(holds,this.random),routes=shuffle(starts.slice(1),this.random);
    this.players=game.options.rule==='roam'?[game.p]:[game.p,...routes.map(()=>({}))];
    for(let i=0;i<this.players.length;i++){
      const a=this.players[i],hold=posts[i];
      spawn(a,i===0?starts[0]:routes[i-1],this.zone);
      if(i&&this.zone.motion)a.magazine=this.rifle.magazine;
      resetEffects(a);
      Object.assign(a,{i,strain:i?strains[i%strains.length]:game.options.strain,infected:false,mother:false,hero:false,shield:0,hp:100,max:100,
        aimAt:null,hold:{x:hold[0],z:hold[1],y:hold[2]??this.zone.ground(hold[0],hold[1])},think:0,look:0,attack:0,cool:0,
        skill:0,energy:0,pause:0,heat:0,speed:0,jumpWait:0,level:0,healing:0});
    }
    game.bots=this.players.slice(1);game.p.yaw=this.zone.yaw??0;game.p.pitch=this.zone.pitch??0;
    this.evolution=game.options.rule==='evolution'?new Evolution(this):null;
    game.p.reserve=game.weapon.magazine*game.bag.reserveMags;game.p.extra=0;
    this.heroMode=game.options.rule==='hero'||!!this.evolution;
    this.park=!!this.zone.motion&&(this.zone.extra===true||['map34','wind'].includes(this.zone.id));
    this.ultimate=this.heroMode&&this.park?new Ultimate(this):null;
    if(game.options.rule==='roam')this.measure=survey(this);
    else if(this.park)(this.zone.assignPosts||assignPosts)(this);
  }
  get human(){return !this.g.p.infected;}
  count(){
    this.humans=this.players.filter(a=>!a.infected&&alive(a)).length;
    this.infected=this.players.length-this.humans;
    this.remaining=this.players.filter(a=>a.infected&&a.respawning!==Infinity).length;
    this.active=this.players.filter(a=>a.infected&&alive(a)).length;
  }
  awaken(){
    const role=this.g.options.role;
    const order=shuffle(role==='random'?this.players:this.g.bots,this.random);
    const pair=this.zone.squad?.outbreakPair(this,order,role);
    const first=pair?.[0]??(role==='mother'?this.g.p:role==='human'&&this.zone.outbreak?
      this.zone.outbreak(order,this.g.p,this.g.elapsed):order[0]);
    if(order.includes(first))order.splice(order.indexOf(first),1);
    const second=pair?.[1]||order.find(b=>dist(first,b)>14)||order[0];
    this.phase='active';this.prep=0;
    this.sequence=first.i?first.i%strains.length:strains.indexOf(first.strain);
    this.convert(first,true);this.convert(second,true);
    for(const a of this.g.bots)if(!a.infected)a.skill=this.park?.45+this.random()*1.45:2+this.random()*4;
    this.count();this.g.emit('outbreak');
  }
  convert(a,mother=false){
    resetEffects(a);
    clearStrike(a);clearRun(a);
    if(a.i)a.strain=strains[this.sequence%strains.length];
    this.sequence++;
    a.head=null;a.lash=0;a.infected=true;a.mother=mother;a.hero=false;a.shield=0;
    // Two imported arenas share a base pool across game modes. Respawning
    // must not halve a carrier's starting life. Keep legacy arenas intact.
    const base=this.park?(mother?4000:1500):this.heroMode?(mother?1420:715):(mother?2680:1310);
    a.hp=a.max=Math.round(base*formOf(a).health*(a===this.g.p?this.g.bonus.vitality:1));
    if(a.i){a.post=a.hunt=a.plan=a.trail=null;this.zone.squad?.resetOrders(a);}
    a.immune=mother?1.25:1.05;a.cool=mother?.75:1.05;a.attack=a.energy=a.skill=0;
    a.think=a.pause=0;a.aimAt=null;
    this.evolution?.reset(a);
    this.ultimate?.convert(a);
    if(a===this.g.p){
      a.health=a.hp;a.zoomLevel=0;a.reloadRemaining=0;
      this.g.chain=null;this.g.reloadEnd=this.g.recoverZoom=this.g.recoil=0;
      this.g.press=this.g.releaseAt=0;this.g.ordnance.cancel();
      // A converted carrier cannot score against their new team.
      this.g.ordnance.missiles.length=this.g.ordnance.zones.length=0;
      this.g.emit('transformed',mother);
    }
  }
  hero(){
    const g=this.g;
    const b=this.players.find(a=>!a.infected&&alive(a));if(!b)return;
    if(this.ultimate){
      if(this.clock>heroRules.time)return false;
      this.ultimate.start();
      for(const a of this.players)if(a.mother)this.ultimate.promote(a);
      return b===g.p?this.ultimate.use():this.ultimate.transform(b,'blade');
    }
    this.heroChosen=true;b.hero=true;b.shield=2;b.immune=1.7;b.skill=0;
    if(b.i&&this.zone.motion){b.cool=0;b.magazine=this.rifle.magazine;}
    clearControl(b);
    // The hero can finish the round by clearing all surviving carriers.
    // Mothers receive their last evolution once, even when regenerating.
    for(const a of this.players){
      if(!a.infected||!a.mother||a.respawning===Infinity)continue;
      a.apex=true;a.max+=215;a.jumpWait=0;
      if(!a.respawning)a.hp=Math.min(a.max,a.hp+215);
      a.skill=Math.min(1.2,a.skill);
    }
    if(b===g.p)g.bag.fill(5);
    g.emit('hero',b===g.p);
  }
  attack(a,victim,multiplier=1,source=multiplier>1?'heavy':'claw'){
    if(this.g.done||a.curing||a.immune>.6||victim.infected||victim.immune||!alive(victim)||!alive(a))return;
    unmask(a);
    if(victim.fighter){
      if(!this.ultimate.hurtHero(a,victim,multiplier))return;
    }else if(this.evolution&&!this.evolution.contact(a,victim,(a.apex?86:a.mother?56:38+a.level*4)*multiplier))return;
    if(victim.shield){
      victim.shield--;victim.immune=1.45;
      this.blast(victim);
      if(victim===this.g.p)this.g.emit('shield',victim.shield);
      return;
    }
    this.convert(victim);
    this.ultimate?.infection(a);
    if(this.park)combatReport(this,a,victim,'tag',source);
    if(a===this.g.p){this.mutations++;this.g.emit('capture');}
    else if(victim!==this.g.p)this.g.emit('loss',victim.i);
    if(a.level<3){a.level++;a.max+=165;}
    a.hp=Math.min(a.max,a.hp+300);
    a.skill=Math.max(0,a.skill-3);
    this.count();
    if(!this.humans)this.g.end('spread');
    else if(!this.ultimate&&this.humans===1&&this.heroMode&&!this.heroChosen)this.hero();
  }
  damage(victim,amount,head,attacker,rayChecked=false,impulse=1,source){
    if(this.g.done)return;
    if(!rayChecked&&victim?.infected&&alive(victim)){
      const origin={x:attacker.x,y:attacker.y+sightHeight(attacker),z:attacker.z};
      const dir={x:victim.x-origin.x,y:victim.y+(head?1.62:1.21)-origin.y,z:victim.z-origin.z};
      const block=blockShot(this.players,origin,dir,1);
      if(block){shieldHit(this,block.owner,head?amount*.32:amount,attacker);return;}
    }
    if(!victim?.infected||victim.immune>0||!alive(victim))return;
    unmask(victim);
    this.ultimate?.damaged(victim);
    const morale=this.evolution?1+attacker.momentum*.0025:1;
    const points=Math.min(Math.ceil(victim.hp),Math.round(amount*morale*(attacker.fighter?1:attacker.hero?2.15:attacker.extra>0?1.45:1)));
    this.lanes?.hit(victim,points,this.g.elapsed);
    victim.hp=Math.max(0,victim.hp-points);victim.flash=.12;victim.healing=3.2;
    this.evolution?.damage(attacker,victim,points);
    const d=dist(attacker,victim)||1;
    // Increased displacement from rifle fire does not make weak hits able
    // to interrupt a mother's wind-up. Pellets retain their mode bonus.
    const bullet=!source&&!attacker.fighter&&(attacker!==this.g.p||!(this.g.weapon?.pellets>1));
    const force=(this.park&&this.heroMode&&!this.evolution&&bullet) ? .085 : .052;
    const resistance=victim.shell?0:(victim.mother?.57:1)*(victim.boost>0?.5:1);
    const knock=Math.min(6.5,points*force*impulse)*resistance;
    victim.kx=clamp(victim.kx+(victim.x-attacker.x)/d*knock,-7,7);
    victim.kz=clamp(victim.kz+(victim.z-attacker.z)/d*knock,-7,7);
    if(head&&Math.min(6.5,points*.052*impulse)*resistance>3.5){
      if(victim.heavyWind&&victim===this.g.p&&victim.hp>0)this.g.emit('stagger','head');
      victim.attack=victim.heavyWind=0;
    }
    const g=this.g;
    if(attacker===g.p){
      this.impact+=points;g.emit('impact',{head,amount:points});
    }
    if(victim===g.p){g.p.health=victim.hp;g.emit('hurt',attacker);}
    if(victim.hp)return;
    if(this.park)combatReport(this,attacker,victim,head?'head':'kill',source);
    victim.attack=0;victim.downedAt=g.elapsed;victim.lash=0;victim.flash=0;victim.speed=0;resetEffects(victim);clearStrike(victim);
    if(this.ultimate){
      victim.shell=false;victim.quiet=victim.shellHit=victim.curing=victim.serum=victim.ray=0;
      victim.rayTarget=null;
    }
    if(attacker===g.p){
      const s=g.stats;s.kills++;s.heads+=Number(head);s.streak++;s.best=Math.max(s.best,s.streak);
      g.emit('kill',{head,mother:victim.mother});
    }
    if(this.heroMode&&!attacker.hero){
      victim.respawning=3.5;
      if(victim===g.p)g.emit('recover');
    }else{
      victim.respawning=Infinity;
      if(victim===g.p){g.p.alive=false;g.emit('spectate');}
    }
    this.count();
    if(!this.remaining)g.end('cleared');
  }
  respawn(a){
    const living=this.players.filter(p=>!p.infected);
    const {starts}=this.zone;
    const choices=starts.filter(([x,z])=>living.every(b=>Math.hypot(b.x-x,b.z-z)>11));
    let spots=choices.length?choices:starts;
    if((this.wind||this.zone.squad)&&living.length){
      // Prefer a safe route to the fight over a random trip around the
      // shaft. Keep several options so a wave cannot spawn as a stack.
      const cost=([x,z,y])=>{
        const p={x,z,y};let seen=false,near=Infinity;
        for(const b of living){
          if(!seen&&this.zone.sight(p,b))seen=true;
          near=Math.min(near,this.zone.travel(p,b,this.g.elapsed));
        }
        const busy=this.players.some(b=>alive(b)&&b!==a&&dist(b,p)<3);
        return near+(seen?13:0)+(busy?7:0);
      };
      spots=spots.map(pt=>[pt,cost(pt)]).sort((a,b)=>a[1]-b[1]).slice(0,5).map(([p])=>p);
    }
    resetEffects(a);
    spawn(a,spots[chance(this.random,spots.length)],this.zone);a.hp=a.max;a.immune=1.25;
    a.think=a.pause=0;a.aimAt=null;a.cool=.42;
    if(a===this.g.p){a.health=a.hp;a.pitch=0;a.yaw=this.zone.id?towards(a,living.reduce((v,b)=>dist(b,a)<dist(v,a)?b:v,living[0]||{x:0,z:0})):towards(a,{x:0,z:0});this.g.emit('returned');}
    this.count();
  }
  blast(a){
    clearControl(a);
    const radius=a===this.g.p?7*this.g.bonus.vitality:7;
    for(const b of this.players){
      const d=dist(a,b);
      if(!b.infected||!alive(b)||b.shell||d>=radius||!this.zone.sight(a,b))continue;
      b.kx=(b.x-a.x)/Math.max(.01,d)*22;b.kz=(b.z-a.z)/Math.max(.01,d)*22;
      if(b.heavyWind&&b===this.g.p)this.g.emit('stagger','pulse');
      if(this.zone.squad)b.repelledUntil=this.g.elapsed+.85;
      b.attack=b.heavyWind=0;b.cool=.9;unmask(b);b.charge=0;b.chargeAim=null;
    }
    if(a===this.g.p)this.g.emit('pulse',radius);
  }
  skill(){
    const a=this.g.p;
    if(this.g.done||this.prep||!alive(a)||a.curing||a.ray||a.heavyWind||this.ultimate?.choosing)return;
    if(lowerShield(a)){this.g.emit('lowered');return;}
    if(a.skill)return;
    if(a.infected)usePower(this,a);
    else{this.blast(a);a.skill=a.hero?8:22;}
    a.skill*=this.g.bonus.cooldown;
  }
  swipe(){
    const a=this.g.p;
    if(a.cool>0||!alive(a)||!a.infected||a.curing||a.heavyWind||a.ray)return;
    if(a.apex&&a.ranged){this.ultimate.beginRay(a);return;}
    unmask(a);a.cool=claw.light;a.swing=.32;this.strikes++;this.g.emit('swipe');
    const target=strikeTarget(this,a,false);
    if(target)this.attack(a,target);
  }
  intercept(dir,range,contact){
    const p=this.g.p;
    return this.zone.barrier(p.x,p.y+sightHeight(p),p.z,dir.x,dir.y,dir.z,range,contact);
  }
  ai(b,dt){
    const g=this.g,{walk,ground,route,inside}=this.zone;
    b.think-=dt;
    const blind=b.blind>0;
    if(blind){b.aimAt=null;b.attack=0;b.think=.02;}
    if(b.think<=0||b.aimAt&&(!alive(b.aimAt)||b.aimAt.infected===b.infected||b.infected&&hiddenFrom(b.aimAt,b))){
      b.think=.12+this.random()*.1;
      const previous=b.aimAt;
      let best=Infinity;b.aimAt=null;
      if(!this.prep)for(const t of this.players){
        if(t.infected===b.infected||!alive(t)||hiddenFrom(t,b))continue;
        const d=dist(t,b);
        if(d>1.8&&g.ordnance.blocked(t,b))continue;
        const visible=this.zone.sight(t,b);
        if(!b.infected&&!visible)continue;
        // Keep chasing around corners instead of oscillating between two
        // decks every time line-of-sight briefly changes.
        const priority=b.infected&&previous===t?(b.hunt?.target===t?14:5):0;
        // A hidden stalker prefers a survivor whose back is turned, even
        // when the survivor next to them is a little closer.
        const flank=b.infected&&b.strain==='mist'&&Math.cos((t.yaw??t.look)-towards(t,b))<-.2?3:0;
        const path=b.infected&&this.zone.travel&&(!visible||Math.abs(b.y-t.y)>1||d>4)?
          this.zone.travel(b,t,g.elapsed):d;
        let cost=.8*path+.2*d+Math.abs(b.y-t.y)*1.3+(visible?0:3)-priority-flank;
        if(this.evolution&&b.infected&&visible&&d<13)cost-=3.1*(1-t.hp/t.max);
        if(this.zone.motion&&b.infected&&path>3&&this.humans>1){
          let pursuing=0;
          for(const ally of this.players)if(ally!==b&&ally.infected&&alive(ally)&&ally.aimAt===t)pursuing++;
          cost+=Math.max(0,pursuing-1)*6;
        }
        // Cover an ally during an infected lunge. Don't abandon a more
        // urgent threat at arm's length for an unrelated firefight.
        if(this.park&&!b.infected&&t.aimAt&&!t.aimAt.infected&&d>3.5&&dist(t,t.aimAt)<4.2)cost-=4.2;
        if(this.zone.squad)cost+=this.zone.squad.targetBias(this,b,t,d,previous,visible);
        if(cost<best){best=cost;b.aimAt=t;}
      }
      if(this.zone.squad&&b.aimAt!==previous)this.zone.squad.acquire(g,b);
    }
    const target=b.aimAt,near=target&&dist(b,target)<=1.8;
    const lure=b.infected&&!blind&&!near?g.ordnance.lure(b):null;
    const enemy=lure||target&&!near&&g.ordnance.blocked(b,target)?null:target,d=enemy?dist(b,enemy):Infinity;
    if(!enemy)b.attack=0;
    if(this.zone.motion&&!b.infected&&!b.fighter&&!b.cool&&!enemy&&b.magazine<=.4*this.rifle.magazine&&
       (!this.zone.squad||this.zone.squad.canTopUp(this,b))){
      b.cool=this.rifle.reloadTime;b.magazine=this.rifle.magazine;
    }
    const defense=this.park?defend(b,this.zone,g.elapsed):null;
    const chase=b.infected&&this.park?pursuePost(b,this.zone,enemy,g.elapsed):null;
    let dest=b.infected?lure||chase||enemy:defense||b.hold;
    if(this.zone.squad)dest=this.zone.squad.formation(this,b,enemy,d,dest);
    else if(!b.infected&&!this.prep&&enemy&&d<5.4&&(!defense||b.post.held&&Math.abs(b.y-enemy.y)<.65&&d<2.25)){
      // Retreat along the deck instead of abandoning the firing lane.
      const x=b.x+(b.x-enemy.x)*3/(d||1),z=b.z+(b.z-enemy.z)*3/(d||1);
      const y=ground(x,z,.24,b.y);
      if(inside(x,z)&&Math.abs(y-b.y)<=.45&&(!this.zone.straight||this.zone.straight(b,{x,z,y})))dest={x,z,y};
          else {
            const side=b.i%2?1:-1;
            for(const sign of [side,-side]){
              const sx=b.x-(z-b.z)*sign,sz=b.z+(x-b.x)*sign,sy=ground(sx,sz,.24,b.y);
              if(inside(sx,sz)&&Math.abs(sy-b.y)<=.45&&(!this.zone.straight||this.zone.straight(b,{x:sx,z:sz,y:sy}))){dest={x:sx,z:sz,y:sy};break;}
            }
          }
    }
    if(b.fighter){
      this.ultimate.bot(b,enemy,d,dt);
      if(g.done)return;
      if(enemy&&b.fighter.mode==='blade')dest=d>1.9?enemy:null;
      if(b.fighter.charge)dest=null;
    }else if(b.infected&&enemy&&!this.prep){
      if(b.apex&&this.ultimate&&!b.ray&&!b.heavyWind){
        const ready=d>2.25&&d<heroRules.reach&&!b.rayCD&&!b.charge&&!b.blind&&this.zone.sight(b,enemy);
        if(ready){b.ranged=true;this.ultimate.beginRay(b,enemy);}
        else b.ranged=false;
      }
      if(b.guard&&d<1.86)lowerShield(b);
      if(!b.ray&&!b.heavyWind)considerPower(this,b,enemy,d);
      if(b.ray||b.heavyWind){b.attack=0;dest=null;}
      else if(b.attack>0){
        b.attack=Math.max(0,b.attack-dt);
        if(!b.attack&&spacing(b,enemy)&&this.zone.sight(b,enemy)){
          b.cool=.76;b.lash=.32;this.attack(b,enemy);return;
        }
      }else if(!b.cool&&this.zone.createHud&&(enemy.fighter||this.evolution)&&
               d<2.18&&d>1.22&&Math.abs(enemy.y-b.y)<1.2&&this.zone.sight(b,enemy)&&
               (!this.zone.squad||this.zone.squad.heavyInReach(b,enemy,d))&&startHeavy(this,b,enemy)){
        dest=null;
      }else if(!b.cool&&spacing(b,enemy)&&this.zone.sight(b,enemy)){
        unmask(b);b.attack=.38;
        if(this.zone.squad){
          b.windX=(enemy.x-b.x)/Math.max(.35,d);b.windZ=(enemy.z-b.z)/Math.max(.35,d);
        }
        if(enemy===g.p)g.emit('windup',b);
      }
    }else if(enemy&&!b.infected&&(!b.cool||this.zone.motion&&!b.skill&&d<6)&&d<29&&!hiddenFrom(enemy,b)&&this.zone.sight(b,enemy)){
      // The pulse uses its own cooldown, even when a survivor is reloading.
      if((b.hero||b.i%3!==0||this.heroMode&&this.zone.motion&&d<2.55)&&!b.skill&&
          (!this.zone.squad||this.zone.squad.canPulse(this,b,enemy,d))&&
          (d<(b.hero?4.6:3.5)||b.bind&&d<6||this.park&&d<5.7&&enemy.aimAt&&dist(enemy,enemy.aimAt)<2.5)){
        this.blast(b);b.skill=b.hero?7:24;
      }
      if(!b.bind&&!b.cool&&!(b.readyAt>g.elapsed)&&(!this.zone.squad||this.zone.squad.onTarget(b,enemy,d))){
        // Track a real magazine and the difficulty of tracking a moving
        // target through a wind column. Gameplay shots keep their own data.
        const airborne=this.wind&&(b.jet||enemy.jet);
        const accuracy=this.zone.squad?this.zone.squad.precision(b,enemy,g.elapsed):airborne?(b.jet ? .49 : .88):1;
        const cover=this.park&&b.grounded&&!b.blind;
        const falloff=this.wind&&this.heroMode&&b.y>enemy.y+2 ? .009 : .014;
        const targeted=this.random()<(cover?clamp(.91-d*falloff,.39,.88):clamp(.875-d*.021,.24,.86))*accuracy;
        const criticalRate=cover&&this.heroMode&&!this.evolution&&d<19 ? .228 : .165;
        const head=this.random()<criticalRate*accuracy;
        if(targeted){
          const eye=b.y+sightHeight(b);
          const y=enemy.y+sightHeight(enemy,head?1.62:1.21);
          if(!this.zone.squad||this.zone.barrier(b.x,eye,b.z,enemy.x-b.x,y-eye,enemy.z-b.z,1)>.999)
            this.damage(enemy,head?117:34,head,b);
        }
        if(b.hp>0){b.flashShot=.048;g.emit('remoteShot',b);this.zone.squad?.report(this,b,enemy);}
        b.cool=(this.heroMode?.116:.157)+this.random()*.087;
        if(b.hero&&this.zone.motion)b.cool*=.81;
        else if(this.park&&this.heroMode&&b.grounded)b.cool*=this.evolution?.89:.74;
        if(this.zone.motion){
          b.cool=Math.max(b.cool,this.rifle.fireInterval);
          if(--b.magazine<=0){
            b.cool+=this.rifle.reloadTime;b.magazine=this.rifle.magazine;
          }
        }
        if(d<9&&enemy===g.p&&this.random()<.24)g.emit('incoming');
      }
    }
    const dodge=b.rayThreat&&evadeRay(b,this.zone);
    if(dodge)dest=dodge;
    const running=b.post?.approach&&!b.post.held;
    const rifleSpeed=running?(d<8?4.45:5.95):this.prep?4.45:3.72;
    const speed=moveScale(b)*(dodge?5.7:b.infected?((b.mother?5.88:5.6)+b.level*.18)*(b.boost>0?1.36:1):
      b.fighter?.mode==='blade'?4.94:rifleSpeed);
    // After the first take-off the nearest walk node is often on a different
    // deck. Steer to the measured foothold, braking before a narrow landing.
    const marked=dest&&(dest===chase?b.hunt:dest===defense&&b.post?.approach?b.post:
      this.zone.squad&&b.runUp?.point===dest?b.runUp:null);
    const guiding=marked&&marked.index>0;
    const stop=marked ? .075 : b.infected ? .96 : defense ? .21 : .56;
    let vx=0,vz=0;
    if(dest&&!b.leap&&(dist(b,dest)>stop||Math.abs((dest.y??b.y)-b.y)>1.25||this.zone.id&&!this.zone.sight(b,dest))&&!b.attack){
      const goal=guiding||dist(b,dest)<2.5&&this.zone.sight(b,dest)&&Math.abs(b.y-(dest.y??ground(dest.x,dest.z)))<.57&&
        (!this.zone.straight||this.zone.straight(b,dest))?dest:route(b,dest,g.elapsed,this.lanes);
      const len=dist(b,goal)||1;
      const pace=marked&&goal===dest?Math.min(speed,len*8):speed;
      vx=(goal.x-b.x)/len*pace;vz=(goal.z-b.z)/len*pace;
      if(!this.park&&b.infected&&b.grounded&&b.jumpWait===0&&enemy&&enemy.y-b.y>.75&&enemy.y-b.y<1.98&&d<3.15){
        b.vy=(b.apex?10.36:9.2)*(b.haste||1);b.grounded=false;b.jumpWait=b.apex?2.65:3.5;
        vx=(enemy.x-b.x)/(d||1)*5.5;vz=(enemy.z-b.z)/(d||1)*5.5;
      }
    }
    // In evolution the first hit rarely infects. Follow a retreating
    // target briefly, then commit to the last part of the claw animation.
    // No bonus reach, no corner cutting and no steering across a vent.
    if(this.zone.squad&&b.infected&&b.attack>.105&&b.grounded&&enemy&&d>.87&&d<3&&
       this.zone.straight(b,{x:b.x+b.windX*.72,z:b.z+b.windZ*.72,y:b.y})){
      // Commit the first stride of the swing to the original bearing.
      // A side step still evades it and contact is tested again at impact.
      vx=b.windX*speed*.66;vz=b.windZ*speed*.66;
    }else if(this.evolution&&b.infected&&b.attack>.19&&b.grounded&&enemy&&d>1.18&&d<2.46&&
       Math.abs(enemy.y-b.y)<.42&&this.zone.straight?.(b,enemy)){
      vx=(enemy.x-b.x)/d*speed*.29;vz=(enemy.z-b.z)/d*speed*.29;
    }
    // On a flat lane the quicker forms can avoid running straight down
    // the line of fire. At a ramp lip or bridge keep both feet on the path.
    if(!chase&&b.infected&&enemy&&b.grounded&&!b.attack&&d>2.5&&d<11&&
        (b.strain==='mist'||b.strain==='rush')&&this.zone.sight(b,enemy)){
      const side=b.strain==='mist'?(b.i%2?.45:-.45):Math.sin(g.elapsed*5+b.i)*.265;
      const nx=vx-vz*side,nz=vz+vx*side;
      if(Math.abs(ground(b.x+nx*.19,b.z+nz*.19,.26,b.y)-b.y)<.2){
        const inv=1/Math.hypot(1,side);vx=nx*inv;vz=nz*inv;
      }
    }
    if(!guiding&&!b.landing&&b.grounded&&b.evade>0){b.evade-=dt;const side=b.i%2?1:-1,x=vx;vx=vz*side;vz=-x*side;}
    // Ground steering must not cancel a ballistic transfer to a high deck.
    if(this.zone.squad)this.zone.squad.unstick(b,this.zone,dest,g.elapsed);
    if(this.park&&b.infected&&enemy&&!chase&&!this.prep)pursueLedge(b,this.zone,enemy,d);
    if(b.leap)jumpVelocity(b,this.zone,dt);
    else if(!b.jet){
      b.vx+=(vx-b.vx)*Math.min(1,dt*16);b.vz+=(vz-b.vz)*Math.min(1,dt*16);
    }else if(this.zone.vents&&b.landing){
      // Correct drift with finite air acceleration. No snap to the target,
      // and a strong blast can still knock a carrier off the intended ledge.
      const {gravity,run}=this.zone.motion,dy=b.landing.y-b.y;
      const eta=(b.vy+Math.sqrt(Math.max(0,b.vy*b.vy-2*gravity*dy)))/gravity;
      if(eta>.08){
        const dx=(b.landing.x-b.x)/eta-b.vx,dz=(b.landing.z-b.z)/eta-b.vz;
        const gain=Math.min(1,dt*run*2.4/(Math.hypot(dx,dz)||1));
        b.vx+=dx*gain;b.vz+=dz*gain;
      }
    }
    b.speed=Math.hypot(b.vx,b.vz);
    if(b.heavyWind)b.look=b.heavyYaw;
    else if(this.zone.squad&&!b.infected&&!b.fighter){
      const watch=b.post?.held?b.post.yaw+(b.post.sweep??.37)*Math.sin(g.elapsed*.91+b.i):
        b.speed>.2?Math.atan2(-b.vx,-b.vz):b.look;
      this.zone.squad.watch(b,enemy&&!hiddenFrom(enemy,b)&&this.zone.sight(b,enemy)?enemy:null,g.elapsed,dt,watch);
    }else if(enemy&&this.zone.sight(b,enemy))b.look=towards(b,enemy);
    else if(b.post?.held)b.look=b.post.yaw+(b.post.sweep??.37)*Math.sin(g.elapsed*.91+b.i);
    else if(b.speed>.2)b.look=Math.atan2(-b.vx,-b.vz);
    else b.look=towards(b,{x:0,z:0});
    if(!b.grounded){
      const gravity=this.zone.motion?.gravity??20.32;
      b.vy-=gravity*dt;b.y+=(b.vy+(this.zone.motion?gravity*dt*.5:0))*dt;
    }
    const prevX=b.x,prevZ=b.z;
    walk(b,b.x+dt*(b.vx+b.kx),b.z+dt*(b.vz+b.kz));
    const blocked=!guiding&&b.speed>1&&Math.hypot(b.x-prevX,b.z-prevZ)<dt*.45&&b.grounded;
    b.stuckSec=blocked?(b.stuckSec||0)+dt:0;
    if(b.stuckSec>.35){b.evade=.34;b.stuckSec=0;}
    if(blocked){
      // Centre the hull before entering a narrow diagonal ramp junction.
      const x=this.zone.nearest?.(b).x??Math.floor(b.x)+.5,z=this.zone.nearest?.(b).z??Math.floor(b.z)+.5;
      walk(b,b.x+clamp(x-b.x,-dt*2,dt*2),b.z+clamp(z-b.z,-dt*2,dt*2));
    }
    separate(b,this.players,this.zone);
  }
  supply(dt){
    const g=this.g;
    this.airdrop-=dt;
    if(this.airdrop<=0){
      const {boxes,ground}=this.zone;
      const pool=this.zone.id?boxes.slice().sort(([x,z],[a,b])=>Math.hypot(x-g.p.x,z-g.p.z)-Math.hypot(a-g.p.x,b-g.p.z)).slice(0,3):boxes;
      const [x,z,y]=pool[chance(this.random,pool.length)];
      g.drops=[{x,z,y:y??ground(x,z),life:18}];this.airdrop=22;
      if(!g.p.infected)g.emit('supply');
    }
    const d=g.drops[0];if(!d)return;
    d.life-=dt;
    if(d.life<=0){g.drops=[];return;}
    const a=g.p;
    if(!a.infected&&Math.abs(a.y-d.y)<1.6&&dist(a,d)<1.65){
      if(a.fighter){
        if(a.fighter.mode==='cannon')a.fighter.ammo=heroRules.rounds;
        a.fighter.reload=0;
        a.fighter.slashCD=a.fighter.cannonCD=0;
      }else{g.bag.fill();a.extra=14;}
      a.skill=0;
      g.drops=[];g.emit('pickup');
    }
  }
  update(dt,input){
    const g=this.g,p=g.p;
    if(this.measure){
      this.measure();
      tickSpores(this,dt);
    }else if(this.prep){
      this.prep=Math.max(0,this.prep-dt);
      if(this.prep<1e-6)this.awaken();
    }else{
      this.clock=Math.max(0,this.clock-dt);
      if(this.clock<1e-6){this.clock=0;g.end('held');return;}
      if(this.ultimate){
        if(!this.ultimate.open&&this.clock<=heroRules.time+1e-7)this.ultimate.start();
        this.ultimate.flight(dt);
        if(g.done)return;
      }
      this.supply(dt);tickSpores(this,dt);
    }
    for(const a of this.players){
      if(a.respawning){
        a.respawning=Math.max(0,a.respawning-dt);
        if(!a.respawning)this.respawn(a);
        continue;
      }
      this.ultimate?.tickActor(a,dt);
      if(g.done)break;
      advancePower(this,a,dt);
      for(const key of ['cool','blind','flash','immune','swing','lash','heavySwing','skill','healing','jumpWait','extra','flashShot'])
        if(a[key]>0)a[key]=Math.max(0,a[key]-dt);
      if(a.heavyWind)advanceHeavy(this,a,dt);
      if(g.done)break;
      if(a.infected&&!a.healing&&a.hp<a.max)a.hp=Math.min(a.max,a.hp+42*dt);
      a.kx*=1-7*dt;a.kz*=1-7*dt;
      if(a!==p)this.ai(a,dt);
      else{
        if(a.kx||a.kz)this.zone.walk(a,a.x+a.kx*dt,a.z+a.kz*dt);
        separate(a,this.players,this.zone);
        if(p.infected&&(input.altTap||input.alt))startHeavy(this,p);
        else if(p.infected&&(input.tap||input.fire))this.swipe();
        else if(p.fighter)this.ultimate.command(p,input,dt);
      }
      if(g.done)break;
    }
    p.health=Math.ceil(p.hp);
  }
}
