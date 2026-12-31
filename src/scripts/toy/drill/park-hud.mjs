import {uiIconUrl} from '../../../client/ui-icons.js';
import {formOf} from './mutations.mjs';
import {heroRules as R,evolutionAction} from './ultimate.mjs';
import {claw} from './claw-strike.mjs';
import {describeReport} from './combat-report.mjs';
import {combatMedal} from './combat-medal.mjs';
import {portraits} from './strain-portraits.mjs';
import './park-hud.css';

// Single-colour marks stay legible at HUD scale. No extra icon downloads.
const paths={
  blade:'M27 3 24 13 14 22 10 18 19 7 27 3ZM6 14 18 26M10 22 4 28M4 25 7 28M14 18 23 9',
  cannon:'M4 10H22V21H4ZM22 12H29V19H22M6 21 4 27H10L13 21M7 10V6H15V10M12 12V19M17 12V19M3 14H1',
  ray:'M3 16Q16 1 29 16Q16 31 3 16ZM13 16a3 3 0 1 0 6 0 3 3 0 1 0-6 0M16 1V6M16 26V31M3 4 7 8M25 24 29 28',
  serum:'M7 21 19 9 23 13 11 25ZM14 8 24 18M20 12 26 6M23 3 29 9M3 29 9 23M10 18 14 22',
  hero:'M16 2 29 7v9L25 24 16 30 7 24 3 16V7L16 2Zm0 5 2.5 5 6 .8-4.4 4 .9 5-5-2.5-5 2.5 .9-5-4.4-4 6-.8 2.5-5Z',
  human:'M4 17v-4a12 12 0 0 1 24 0v4l-4 2v6l-8 5-8-5v-6l-4-2Zm1-5h22M9 16l2 4 5-1 5 1 2-4H9Zm5 9v2m4-2v2',
  claw:'M4 26 9 9l5-5-4 17-6 5Zm9 2 6-20 4-4-4 18-6 6Zm9-3 4-14 4-4-3 13-5 5Z',
  rush:'M3 25 17 5h5L11 21h7l-1 6L29 9h-6M4 15l6-8M2 20l3-4',
  guard:'M16 3 28 8l-2 13-10 8-10-8L4 8l12-5Zm0 5v16m-7-9h14',
  mist:'M2 16Q16-3 30 16 16 35 2 16Zm9 0a5 5 0 1 0 10 0 5 5 0 1 0-10 0Zm-6 12L27 4',
  howl:'M13 11V5L5 13H2v7h3l8 7v-7M18 10q6 6 0 12m5-16q10 10 0 20M12 16h5',
  spore:'M16 3v8m0 10v8M3 16h8m10 0h8M6 6l6 6m8 8 6 6M6 26l6-6m8-8 6-6M11 16a5 5 0 1 0 10 0 5 5 0 1 0-10 0M4 4h4v4m16 0V4h4M4 28h4v-4m16 0v4h4',
  pulse:'M3 16a13 13 0 0 1 26 0M3 19a13 13 0 0 0 26 0M1 17h9l4-9 5 16 3-7h9',
  pounce:'M3 24Q8 5 27 8l-6-5m6 5-6 6M3 29q7-12 19-11m-11 9 6-3',
  plus:'M12 3h8v9h9v8h-9v9h-8v-9H3v-8h9Z',
  target:'M16 1v9m0 12v9M1 16h9m12 0h9M5 16a11 11 0 1 0 22 0 11 11 0 1 0-22 0',
  pack:'M7 10V6h5V3h8v3h5v4l3 4v14H4V14l3-4Zm0 0h18M9 26v-8h14v8m-12-5h10'
};
const icon=id=>'<svg aria-hidden="true" viewBox="0 0 32 32" stroke="currentColor" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="'+paths[id]+'"/></svg>';
const set=(node,v)=>{const s=String(v);if(node.textContent!==s)node.textContent=s;};
const pct=v=>Math.round(Math.max(0,Math.min(1,v))*100);
const css=(el,k,n)=>{const next=n+'%';if(el.style.getPropertyValue(k)!==next)el.style.setProperty(k,next);};
function command(){
  return '<div class="bio-command"><i></i><div><b></b><small></small></div><kbd></kbd></div>';
}
export function installParkHud(root,g){
  root.classList.add('park');
  const find=s=>root.querySelector(s),hud=find('.hud'),score=find('.tally');
  const [left,clock,right]=score.children;
  left.insertAdjacentHTML('afterbegin',icon('human'));
  right.insertAdjacentHTML('afterbegin',icon('claw'));
  const strip=document.createElement('div');strip.className='bio-balance';
  for(let i=0;i<g.bio.players.length;i++)strip.append(document.createElement('i'));
  const converted=strip.cloneNode(true);
  converted.classList.add('foes');score.append(strip,converted);
  const phase=clock.querySelector('span');
  const status=find('.condition'),clip=find('.clip'),gauge=find('.gauge');
  status.insertAdjacentHTML('afterbegin','<div class="bio-identity"><i>'+icon('human')+'</i><b></b><em></em></div>');
  gauge.insertAdjacentHTML('beforebegin','<div class="bio-hp">'+icon('plus')+'<b></b><small></small></div>');
  gauge.insertAdjacentHTML('afterbegin','<span class="bio-loss"></span>');
  const trail=find('.bio-loss');
  gauge.insertAdjacentHTML('afterend','<div class="bio-momentum" hidden><b></b><i></i><small></small></div>');
  const meter=find('.bio-momentum'),[meterLabel,meterBar,meterValue]=meter.children;
  clip.insertAdjacentHTML('afterbegin','<img class="bio-weapon" alt="" draggable="false"/>');
  clip.insertAdjacentHTML('beforeend','<div class="bio-mag"><i></i></div><i class="bio-tool" hidden></i>');
  hud.insertAdjacentHTML('beforeend','<div class="bio-skills">'+command()+command()+'</div>'+
    '<div class="bio-bearing" hidden></div><div class="bio-hurt" hidden></div>'+
    '<div class="bio-log" aria-hidden="true"></div>');
  hud.insertAdjacentHTML('beforeend',
    '<button class="bio-evolve" type="button" data-action="returnSite" hidden><i></i><kbd></kbd><b></b><small></small><span></span></button>'+
    '<div class="bio-focus" hidden><div><i></i></div><b></b></div>'+
    '<div class="bio-stage" hidden></div><div class="bio-damage" hidden></div>');
  const evolve=find('.bio-evolve'),focus=find('.bio-focus'),stage=find('.bio-stage'),tool=find('.bio-tool'),damage=find('.bio-damage');
  const [emblem,shortcut,prompt,timer]=evolve.children,progress=focus.querySelector('i');
  let oldMark='',oldTool='',prevHP=-1,delay=0,loss=0,prevTime=0,lastHit=-Infinity,amount=0;
  const title=find('.heading small');
  const tag=find('.bio-identity b'),rank=find('.bio-identity em'),badge=find('.bio-identity i');
  const hp=find('.bio-hp b'),total=find('.bio-hp small'),image=find('.bio-weapon'),mag=find('.bio-mag');
  image.onerror=()=>{image.hidden=true;};
  const skills=Array.from(root.querySelectorAll('.bio-command'),el=>({
    el,mark:el.querySelector('i'),name:el.querySelector('b'),key:el.querySelector('kbd'),note:el.querySelector('small')
  }));
  const bearing=find('.bio-bearing'),hurt=find('.bio-hurt'),log=find('.bio-log');
  let lastGun='',lastSide='',lastScore='',lastGear='',hitFrom=0,until=0,gearEnd=0;
  const slots=find('.drill-slots');
  const shields=document.createElement('div');
  shields.className='bio-shields';shields.innerHTML='<i></i><i></i>';shields.hidden=true;
  gauge.after(shields);
  const arc=document.createElement('div');arc.className='bio-deflect';arc.hidden=true;hud.append(arc);
  let deflect=0;
  function skill(index,id,label,hotkey,remain=0,length=1,note='就绪'){
    const s=skills[index];
    if(s.id!==id){s.id=id;s.mark.innerHTML=icon(id);}
    set(s.name,label);set(s.key,hotkey);
    set(s.note,remain>0?(remain>3?Math.ceil(remain):remain.toFixed(1))+' s':note);
    css(s.el,'--ready',pct(1-remain/length));
    s.el.classList.toggle('recovering',remain>0);
  }
  function update(touch,key){
    const {p,bio,weapon:w}=g,f=formOf(p),z=p.infected,roam=bio.survey;
    const side=z?p.strain:p.hero?'hero':'human';
    const onDeck=p.respawning>0;
    const kit=p.fighter,blade=kit?.mode==='blade',apex=p.apex&&bio.ultimate;
    const late=!!bio.ultimate?.open;
    root.classList.toggle('ultimate',late);
    root.classList.toggle('champion',!!kit);
    root.classList.toggle('apex',!!apex);
    if(lastSide!==side){
      lastSide=side;badge.innerHTML=icon(side);
      root.style.setProperty('--team',z?'#ff987b':p.hero?'#ffda83':'#9bdfff');
      root.style.setProperty('--signal',z?f.color:p.hero?'#ffda83':'#a4ebff');
    }
    const count=bio.players.length,alive=bio.humans,active=bio.remaining;
    const keyScore=count*1000+alive*20+active+(roam?100000:0);
    if(keyScore!==lastScore){
      lastScore=keyScore;
      for(const line of [strip,converted]){
        while(line.children.length<count)line.append(document.createElement('i'));
        for(let i=0;i<line.children.length;i++){
          const e=line.children[i];e.hidden=i>=count;
          e.className=line===strip?(i<alive?'alive':''):(i<active?'turned':'');
        }
        line.hidden=!!roam;
      }score.classList.toggle('solo',!!roam);
    }
    score.classList.toggle('critical',!roam&&!bio.prep&&bio.clock<=10);
    set(phase,roam?'用时':'第 '+g.match.round+' / 12 局');
    stage.hidden=!(bio.ultimate&&!bio.prep&&!g.done&&(late||bio.clock<=R.time+5));
    if(!stage.hidden)set(stage,late?'终极时刻':'进化倒计时  '+Math.ceil(bio.clock-R.time));
    const use=evolutionAction(bio,p);
    evolve.hidden=!use||root.classList.contains('observing')||!!bio.ultimate?.choosing;
    if(!evolve.hidden){
      const mark=p.mother?'claw':z?'serum':'hero';
      if(oldMark!==mark){oldMark=mark;emblem.innerHTML=icon(mark);}
      set(shortcut,touch?'点按':key('interact'));set(prompt,use);
      const time=p.curing||p.serum||bio.clock;
      set(timer,(p.curing?time.toFixed(1):Math.ceil(time))+' s');
      css(evolve,'--window',pct(time/(p.curing?R.channel:p.serum?R.serum:R.time)));
    }
    const charge=p.heavyWind?1-p.heavyWind/claw.wind:p.curing?1-p.curing/R.channel:p.ray?1-p.ray/R.ray:kit?.charge?kit.charge/R.charge:0;
    focus.hidden=!(p.heavyWind||p.curing||p.ray||kit?.charge)||onDeck||!!g.done;
    if(!focus.hidden){
      css(progress,'--power',pct(charge));
      set(focus.lastChild,p.heavyWind?'重击':p.curing?'注射血清':p.ray?'死亡射线':charge>=1?'蓄力完成 · 松开发射':'英雄炮  '+pct(charge)+'%');
    }
    if(!damage.hidden){
      const age=g.now-lastHit;
      damage.hidden=age>=670;
      damage.style.opacity=String(Math.min(1,Math.max(0,(670-age)/280)));
      damage.style.transform='translateY('+(-age*.002)+'em)';
    }
    root.classList.toggle('carrier',z);root.classList.toggle('park-roam',!!roam);
    set(title,roam?'单人跑图':bio.evolution?'变异进化':g.options.rule==='hero'?'终极变异':'经典感染');
    const shell=p.shellHit?'外壳 '+p.shellHit.toFixed(1)+'s':'能量外壳';
    set(tag,z?touch&&p.shell?shell:p.apex?'终极母体':f.name+(p.mother?' · 母体':''):kit?blade?'近战英雄':'远程英雄':p.hero?'人类英雄':'幸存者');
    set(rank,z?p.shell?shell:'进化 '+p.level+' / 3':kit?blade?'英雄斩':'英雄炮':p.hero?'护盾 × '+p.shield:p.extra?'强化 '+Math.ceil(p.extra)+'s':'');
    meter.hidden=!bio.evolution;
    if(!meter.hidden){
      const value=Math.floor(p.momentum);
      meter.classList.toggle('veteran',p.veteran);
      set(meterLabel,p.veteran?'精英':z?'怒气':'士气');
      css(meterBar,'--value',value);
      set(meterValue,p.veteran?(z?'伤害 +20%':'伤害 +25%'):value+'%');
    }
    shields.hidden=!p.hero||!!kit;
    if(!shields.hidden){
      for(let i=0;i<2;i++)shields.children[i].classList.toggle('spent',p.shield<=i);
    }
    arc.hidden=!p.hero||g.now>=deflect;
    if(!arc.hidden)arc.style.opacity=String(Math.min(1,(deflect-g.now)/540));
    set(hp,Math.ceil(p.hp));set(total,z||kit||bio.evolution?'/ '+p.max:'HP');
    const hpRatio=p.hp/p.max;
    if(prevHP<0||g.now<prevTime||hpRatio>prevHP)loss=hpRatio;
    if(prevHP>hpRatio+1e-6){loss=Math.max(prevHP,loss);delay=g.now+235;}
    if(g.now>=delay)loss=Math.max(hpRatio,loss-(g.now-prevTime)*.0011);
    css(trail,'--trail',pct(loss));prevHP=hpRatio;prevTime=g.now;
    status.classList.toggle('weak',p.hp<p.max*.27);
    clip.hidden=z&&!apex||onDeck;
    tool.hidden=!(kit||apex);
    if(kit||apex){
      image.hidden=true;lastGun='';
      const id=kit?kit.mode:p.ranged?'ray':'claw';
      if(id!==oldTool){tool.innerHTML=icon(id);oldTool=id;}
      slots.classList.add('recent');
      clip.classList.toggle('empty',!!kit&&!blade&&!kit.ammo);
      mag.hidden=false;
      mag.classList.toggle('rounds',!!kit&&!blade&&!kit.reload);
      mag.classList.toggle('loading',!!kit?.reload);
      css(mag,'--fill',pct(kit?blade?1-kit.slashCD/R.slashCD:kit.reload?1-kit.reload/R.reload:kit.ammo/R.rounds:
        p.ranged?1-p.rayCD/R.rayCD:1-p.cool/.49));
    }else if(!z){
      mag.classList.remove('rounds');
      const gun=w.slot===3?'knife':w.id;
      if(lastGun!==gun){lastGun=gun;image.hidden=false;image.src=uiIconUrl(gun);}
      const state=g.bag.guns.join('/')+g.bag.items.blade+gun+g.bag.stock[gun];
      if(lastGear!==state){lastGear=state;gearEnd=g.now+2880;}
      slots.classList.toggle('recent',g.now<gearEnd||!!bio.prep);
      clip.classList.toggle('empty',!p.reloadRemaining&&w.slot<3&&p.ammo<=w.magazine*.22);
      mag.hidden=w.slot>=3;
      mag.classList.toggle('loading',!!p.reloadRemaining);
      if(w.slot<3)css(mag,'--fill',pct(p.reloadRemaining?1-p.reloadRemaining/p.reloadDuration:p.ammo/w.magazine));
    }
    const cooldown=g.bonus.cooldown;
    if(bio.prep){
      skill(0,'pack','背包',key('buy'),0,1,'调整配装');
      skill(1,'pulse','震荡',key('drop'),bio.prep,8);
    }else if(kit){
      skill(0,'pulse','震荡',key('drop'),p.skill,8*cooldown);
      if(blade)skill(1,'blade','英雄斩',key('altFire'),kit.slashCD,R.slashCD,'突刺');
      else skill(1,'cannon','英雄炮',key('altFire'),kit.cannonCD,R.cannonCD,p.bind?'受缚':kit.reload?'装填中':kit.charge?'松开发射':'按住蓄力');
    }else if(z){
      skill(0,p.strain,p.guard?'收盾':f.skill,key('drop'),p.guard?0:p.skill,f.cd*cooldown,p.guard?'盾 '+Math.ceil(p.guard):'就绪');
      skill(1,'claw','重击',key('altFire'),p.heavyWind?0:p.cool,p.heavySwing||p.cool>claw.light?claw.recover:claw.light,
        p.heavyWind?'挥击中':p.guard?'先收盾':p.ray||p.curing||p.charge?'施放中':'就绪');
    }else{
      skill(0,'pulse','震荡',key('drop'),p.skill,(p.hero?8:22)*cooldown);
      if(roam)skill(1,'target','复位',key('interact'),0,1,'回到起点');
      else if(w.slot===3)skill(1,'claw','重刀',key('altFire'),0,1,'近战');
      else if(w.slot===4)skill(1,'target','近投',key('altFire'),0,1,'松开投出');
      else skill(1,'pack',p.reloadRemaining?'换弹中':'换弹',key('reload'),p.reloadRemaining,p.reloadDuration||1,p.ammo===w.magazine?'满弹匣':p.reserve?'备弹 '+p.reserve:'无备弹');
    }
    root.classList.toggle('awaiting',onDeck);
    if(g.now>until)hurt.hidden=true;
    if(!hurt.hidden)hurt.style.transform='rotate('+(hitFrom+p.yaw)+'rad)';
    while(log.firstChild&&log.firstChild.until<g.now)log.firstChild.remove();
    medal.step(g.now);
  }
  const medal=combatMedal(hud);
  const name=a=>a===g.p?'你':a.infected?formOf(a).name+' '+String(a.i).padStart(2,'0'):'队员 '+String(a.i).padStart(2,'0');
  function event(type,data){
    if(type==='reset'){
      medal.clear();
      lastHit=-Infinity;damage.hidden=focus.hidden=evolve.hidden=true;prevHP=-1;
      lastScore=lastGear='';gearEnd=deflect=until=0;hurt.hidden=arc.hidden=true;log.replaceChildren();
    }
    if(type==='shield'||type==='hero'&&data)deflect=g.now+720;
    if(type==='impact'&&data.amount>0){
      amount=(g.now-lastHit<238?amount:0)+Math.round(data.amount);lastHit=g.now;
      set(damage,amount);damage.classList.toggle('critical',!!data.head||amount>=1000);damage.hidden=false;
    }
    if(type==='hurt'&&data){
      hitFrom=Math.atan2(data.x-g.p.x,g.p.z-data.z);
      until=g.now+520;hurt.hidden=false;
    }
    if(type==='parkEvent'){
      const {attacker,victim,kind}=data;
      const target=kind==='tag'&&victim!==g.p?'队员 '+String(victim.i).padStart(2,'0'):name(victim);
      const {action}=describeReport(data);
      if(attacker===g.p&&victim!==attacker)medal.award(data,target,g.now);
      if(victim===g.p)medal.clear();
      const row=document.createElement('div');
      row.classList.toggle('mine',attacker===g.p||victim===g.p);
      row.classList.toggle('frag-critical',kind==='head'||data.first||data.finish);
      for(const [a,label] of [[attacker,name(attacker)],[null,action],[victim,target]]){
        const e=document.createElement(a?'strong':'small');
        e.textContent=label;
        if(a){
          e.className=(a===victim&&kind==='tag')||!a.infected?'ally':'foe';
          if(a.infected&&!(a===victim&&kind==='tag')&&portraits[a.strain]){
            const img=document.createElement('img');img.alt='';img.src=portraits[a.strain];
            img.className='feed-face';img.onerror=()=>img.remove();row.append(img);
          }
        }else{
          const key=data.source==='heavy'?'claw':data.source;
          e.className='feed-symbol';
          if(paths[key])e.insertAdjacentHTML('afterbegin',icon(key));
          else if(key){
            const img=document.createElement('img');img.alt='';img.onerror=()=>img.remove();
            img.src=uiIconUrl(key);e.prepend(img);
          }
        }
        row.append(e);
      }
      if(data.chain>1||data.first){
        const bonus=document.createElement('small');bonus.className='feed-bonus';
        bonus.textContent=data.first?'首杀':'×'+data.chain;row.append(bonus);
      }
      row.until=g.now+3700;log.append(row);
      if(log.children.length>3)log.firstChild.remove();
    }
  }
  function direction(label,angle,tint){
    bearing.hidden=!label;
    if(label){set(bearing,label);bearing.style.color=tint;bearing.style.setProperty('--turn',angle+'rad');}
  }
  return {update,event,direction};
}
