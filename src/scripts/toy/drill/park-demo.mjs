import {hiddenFrom} from './mutations.mjs';
import {heroRules} from './ultimate.mjs';

const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const angle=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);
const diff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const cap=(n,r)=>Math.max(-r,Math.min(r,n));

// Local exhibition only. The driver supplies ordinary movement and trigger
// input to the same fixed-step simulation, with no direct health, position
// or ammo changes. Decisions are slower than the camera updates.
export function parkDriver(g){
  let focus=null,next=0,goal=null,tick=0,clear=false,firstContact=0;
  const {zone}=g;
  const target=(a,b)=>a&&a.hp>0&&!a.respawning&&a.infected!==b.infected;
  const post=(i)=>{const [x,z,y]=zone.starts[i];return {x,y,z};};
  const rally=post(5),stand=post(3);
  return function step(dt){
    const p=g.p,t=g.elapsed;
    if(!t){focus=goal=null;next=tick=firstContact=0;clear=false;}
    if(p.respawning)return {};
    if(t>=next||focus&&!target(focus,p)){
      next=t+.119;
      let best=Infinity,chosen=null;
      clear=false;
      for(const a of g.bots){
        if(!target(a,p)||hiddenFrom(a,p))continue;
        const d=distance(p,a);
        const seen=zone.sight(p,a)&&!g.ordnance.blocked(p,a);
        const rank=(seen?d:18+zone.travel(p,a,t))+Math.abs(a.y-p.y)*2+
          Math.abs(diff(angle(p,a),p.yaw))*2.7-(a===focus?4:0);
        if(rank<best){best=rank;chosen=a;clear=seen;}
      }
      if(chosen!==focus)firstContact=t;
      focus=chosen;
    }
    const d=focus?distance(p,focus):Infinity;
    if(g.bio.ultimate?.open){
      if((p.mother&&!p.apex)||(!p.infected&&!p.heroUsed))g.bio.ultimate.use();
      if(g.bio.ultimate.choosing)g.select(clear&&d<6?'primary':'secondary');
    }
    if(t>=tick||!goal){
      tick=t+.104;
      const aim=g.bio.prep?(g.options.role==='mother'?stand:rally):focus;
      goal=aim&&(distance(p,aim)>2.3||Math.abs(p.y-aim.y)>.56)?zone.route(p,aim,t):aim;
    }
    const view=clear?focus:goal;
    let yaw=zone.yaw,pitch=.13;
    if(g.bio.prep){
      yaw=zone.yaw+.41*Math.sin(t*.83);pitch=.14-.18*Math.min(1,t*.27);
    }else if(view){
      yaw=angle(p,view);
      pitch=clear?Math.atan2(view.y+(view.mother?1.44:1.26)-p.y-p.eyeLevel,Math.max(.4,d)):-.06;
    }else yaw=p.yaw+dt*.62;
    const speed=g.bio.prep?4.1:10.6;
    p.yaw+=cap(diff(yaw,p.yaw)*dt*speed,3.48*dt);
    p.pitch+=cap((pitch-p.pitch)*dt*speed,1.9*dt);
    const aligned=Math.abs(diff(yaw,p.yaw))<.08;
    const moving=goal&&distance(p,goal)>.16;
    let forward=0,right=0,fire=false,jump=false;
    if(moving){
      const steer=angle(p,goal)-p.yaw;
      forward=Math.cos(steer);right=-Math.sin(steer);
    }
    if(p.infected){
      if(clear&&d<1.66){forward=right=0;}
      if(clear&&d<2.02&&aligned)fire=true;
      if(p.apex&&g.bio.ultimate){
        if(clear&&!p.rayCD&&d>3.1&&d<heroRules.reach){
          g.select('secondary');fire=aligned;forward=right=0;
        }else g.select('knife');
      }
      if(clear&&d<8&&aligned&&!p.skill&&!p.guard)g.pulse();
      jump=!!(goal&&goal.y>p.y+.58&&p.grounded&&distance(p,goal)<2.2);
      if(clear&&aligned&&d<2.28&&!p.ranged&&(focus.fighter||g.bio.evolution))return {forward,right,jump,alt:true};
    }else if(p.fighter){
      const f=p.fighter;
      if(clear){
        const sword=f.mode==='blade';
        const alt=aligned&&(sword?!f.slashCD&&d<5.7&&d>1.85&&p.grounded&&Math.abs(focus.y-p.y)<.6:
          d>8&&!f.cannonCD&&f.charge<heroRules.charge);
        forward=sword?(d>1.7?1:0):d<6?-1:d>20?.6:0;
        right=sword?0:.25*Math.sin(t*1.9);
        fire=aligned&&(sword?d<2.48:d<30);
        return {forward,right,fire,alt};
      }
    }else if(!g.bio.prep){
      if(clear){
        const retreat=d<5?-1:d>21?.65:0;
        forward=retreat;right=d<13?.33*Math.sin(t*2.1):0;
        if(d<4.3&&!p.skill)g.pulse();
        fire=aligned&&t-firstContact>.17&&d<37&&((t-firstContact)%.83<.54||d<5)&&
          (!p.ammo||g.weapon.automatic||!g.latched);
      }
      if(p.ammo===0&&!p.reserve&&g.weapon.slot===1)g.select('secondary');
      else if(!clear&&p.ammo<g.weapon.magazine*.32&&p.reserve)g.reload();
    }
    return {forward,right,jump,fire};
  };
}

// Keep the camera in front of walls. When there is no room behind the
// character the renderer can immediately switch to the regular eye camera.
export function followCamera(g,view){
  const p=g.p;
  if(p.respawning||!p.alive)return null;
  const yaw=view.yaw,tilt=cap(view.pitch-.235,.64),ct=Math.cos(tilt);
  const dx=Math.sin(yaw)*ct,dy=-Math.sin(tilt),dz=Math.cos(yaw)*ct,y=p.y+1.36;
  const length=Math.min(4.1,g.zone.barrier(p.x,y,p.z,dx,dy,dz,4.38)-.28);
  if(length<.93)return null;
  return {x:p.x+dx*length,y:y+dy*length,z:p.z+dz*length,yaw,pitch:tilt};
}

// A separate late-round preset for previewing the hero without playing a
// complete round. Never used by interactive matches or progression.
export function heroFinale(g){
  if(!g.bio.heroMode||g.options.role!=='human'||!g.bio.prep||g.elapsed!==0)return false;
  const {bio,p,bots}=g;
  bio.awaken();
  const pack=bots.filter(a=>!a.infected).sort((a,b)=>distance(b,p)-distance(a,p));
  for(const [i,a] of pack.entries()){
    bio.convert(a);
    if(i>=2){a.hp=0;a.respawning=Infinity;}
  }
  bio.count();bio.clock=40;bio.hero();
  if(bio.ultimate?.choosing)g.select('primary');
  return true;
}

// Only loaded by the local build. Leave the decision and controls to the
// player, using a real late-round state. Trial rounds never award progress.
export function heroTrial(g){
  const {bio,p,zone}=g;
  if(!bio.ultimate||!bio.prep||g.elapsed!==0)return false;
  bio.awaken();
  const away=(a,b)=>distance(b,p)-distance(a,p);
  const survivors=g.bots.filter(a=>!a.infected).sort(away);
  // The trial starts during a respawn wave. Stagger the waves to leave
  // room to learn the two actions without changing normal match strength.
  if(!p.infected){
    for(const a of survivors.slice(0,-2))bio.convert(a);
    const wave=g.bots.filter(a=>a.infected).sort(away);
    let visible=0,reinforcements=0;
    for(const a of wave){
      if(distance(a,p)>10&&zone.sight(p,a)&&visible<3){
        // Only the opening practice wave holds crowd control. Give a new
        // player time for a full charge and release without changing PvE.
        if(a.strain==='spore'||a.strain==='howl')a.skill=Math.max(a.skill,5);
        visible++;continue;
      }
      a.hp=0;a.respawning=6+1.85*reinforcements++;
    }
  }else{
    for(const a of survivors.slice(0,-5))bio.convert(a);
    // Give the player time for one ray + heavy combination before the
    // opening practice wave can shoot, transform, or cancel the wind-up.
    for(const a of survivors.slice(-5))a.skill=a.cool=4;
  }
  const target=g.bots.filter(a=>a.hp>0&&a.infected!==p.infected&&zone.sight(p,a)).sort(away).pop();
  if(target){
    p.yaw=angle(p,target);
    p.pitch=Math.atan2(target.y+1.13-p.y-p.eyeLevel,distance(p,target));
  }
  bio.count();bio.clock=heroRules.time;
  bio.trial=true;
  const opened=bio.ultimate.start();
  if(p.infected)for(const a of survivors.slice(-5))a.decision=Math.max(4,a.decision);
  return opened;
}

// Follow an actual assigned bot without moving it, changing its target or
// advancing the simulation. Only the local spectator has these controls.
function postView(g){
  let subject,heading=0,arm=3.9,pitch=-.28,last=0,side=0;
  const angles=[0,1.3,-1.3,Math.PI];
  const available=a=>a?.post?.approach&&!a.infected&&a.hp>0;
  function next(){
    const rows=g.bots.filter(available);
    if(!rows.length){subject=null;return;}
    if(!subject||!g.bots.includes(subject)){
      const first=g.zone.id==='wind'?'stairs':'bridge';
      subject=rows.find(a=>a.post.approach===first)||rows[0];
    }else subject=rows[(rows.indexOf(subject)+1)%rows.length];
    side=0;
    heading=subject.speed>.1||subject.post.held?subject.look:angle(subject,subject.post.steps[0]);
    pitch=-.28;arm=3.9;last=g.elapsed;
  }
  function frame(){
    if(!available(subject)||!g.bots.includes(subject))next();
    const a=subject;
    if(!a)return null;
    const dt=Math.max(0,Math.min(.12,g.elapsed-last));last=g.elapsed;
    const aim=a.post.held||a.speed<.35?a.look:Math.atan2(-a.vx,-a.vz);
    heading+=cap(diff(aim,heading),dt*3.6);
    const target=a.post.held?cap(a.post.pitch-.18,.62):-.28;
    pitch+=(target-pitch)*(1-Math.exp(-dt*5));
    // Retract before hitting a wall. When a defender is backed right up
    // against a wall, take a side view instead of looking through the model.
    const y=a.y+(a.crouch ? .88 : 1.23),ct=Math.cos(pitch),dy=-Math.sin(pitch);
    const previous=side;
    let best=-Infinity,distance=.1;
    for(const offset of angles){
      const yaw=heading+offset,dx=Math.sin(yaw)*ct,dz=Math.cos(yaw)*ct;
      const reach=g.zone.barrier(a.x,y,a.z,dx,dy,dz,4.18)-.28;
      // Retain the current side in a tight corner until the trailing shot
      // is clear, rather than repeatedly cutting at the same wall edge.
      const score=Math.min(2.8,reach)+(offset===0 ? .64 : 0)+(offset===previous ? .47 : 0);
      if(score>best){best=score;distance=reach;side=offset;}
      if(!offset&&reach>=2.8)break;
    }
    const yaw=heading+side;
    arm=Math.min(arm+dt*5,Math.max(.35,distance));
    return {x:a.x+Math.sin(yaw)*ct*arm,y:y+dy*arm,z:a.z+Math.cos(yaw)*ct*arm,yaw,pitch};
  }
  return {frame,next,current:()=>subject};
}

export function exhibition(g,app,leave,finale=false,watchPosts=false){
  const events=new AbortController();
  const on=(element,type,fn)=>element.addEventListener(type,fn,{signal:events.signal});
  const bar=document.createElement('div');
  bar.className='park-director';
  bar.innerHTML='<strong>实战演示</strong><button type="button" data-camera>切换跟拍</button><button type="button" data-play>自己玩</button>';
  app.append(bar);app.classList.add('observing');
  const title=bar.querySelector('strong'),camera=bar.querySelector('[data-camera]');
  const label=finale?'英雄演示':'实战演示';
  title.textContent=label;
  let chase=finale,endTime=0;
  if(finale)camera.textContent='第一人称';
  const swap=document.createElement('button');
  swap.type='button';swap.textContent=finale?'看全局':'看英雄';
  camera.after(swap);
  on(swap,'click',()=>leave(finale?'watch':'final'));
  const posts=postView(g);
  let watching=false;
  const guard=document.createElement('button');
  guard.type='button';guard.dataset.post='';
  function toggle(enabled){
    watching=enabled;
    guard.textContent=enabled?'下一处':'守点跟拍';
    camera.textContent=enabled||chase?'第一人称':'切换跟拍';
    app.classList.toggle('post-view',enabled);
    if(!enabled)title.textContent=label;
  }
  if(!finale){
    title.after(guard);
    on(guard,'click',()=>{posts.next();toggle(true);});
    toggle(watchPosts);
  }
  const drive=parkDriver(g);
  on(camera,'click',()=>{
    chase=!watching&&!chase;
    toggle(false);
  });
  on(bar.querySelector('[data-play]'),'click',()=>leave('play'));
  if(finale){
    const trial=document.createElement('button');
    trial.type='button';trial.textContent='试英雄';
    trial.dataset.trial='';swap.after(trial);
    on(trial,'click',()=>leave('trial'));
  }
  const back=document.createElement('button');
  back.type='button';back.textContent='配置';back.dataset.setup='';
  bar.append(back);on(back,'click',()=>leave('setup'));
  function update(dt){
    if(!g.done){
      if(finale&&g.bio.prep&&!g.elapsed)heroFinale(g);
      endTime=0;return;
    }
    endTime+=dt;
    const text=(g.done==='spread'?'感染者胜利':'人类胜利')+' · '+Math.max(1,Math.ceil(3-endTime));
    if(title.textContent!==text)title.textContent=text;
    if(endTime<3)return;
    const role=!finale&&g.options.role==='human'?'mother':'human';
    g.configure({role});
    if(finale)heroFinale(g);
    title.textContent=label;endTime=0;guard.disabled=false;
  }
  function view(){
    if(watching){
      const frame=posts.frame(),bot=posts.current();
      if(frame&&bot){
        const caption=(bot.post.held?'驻守':'前往')+' · '+bot.post.name;
        if(!g.done&&title.textContent!==caption)title.textContent=caption;
        return frame;
      }
      toggle(false);guard.disabled=!bot;
    }
    return chase?followCamera(g,g.view()):null;
  }
  return {drive,update,camera:view,dispose(){
    events.abort();bar.remove();app.classList.remove('observing','following','post-view');
  }};
}
