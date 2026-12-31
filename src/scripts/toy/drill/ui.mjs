import {soloStore,watchSolo} from 'virtual:outbreak-storage';
import {roundTitle,scoreLine,matchLimit} from './rounds.mjs';
import './rounds.css';
import {getSkin} from '../../../shared/skins.js';
import {getWeapon} from '../../../shared/weapons.js';
import {surveySites} from './survey.mjs';
import {instruments} from './instruments.mjs';
import {level,points,blades,attributes} from './bio-kit.mjs';
import {guns,metrics,tasks} from './sim.mjs';

import {formOf,hiddenFrom,armor,frenzy} from './mutations.mjs';
import {heroRules} from './ultimate.mjs';
import {heroChoice} from './hero-choice.mjs';
import {sectorName,sectorIds} from './sector-info.mjs';
import {readyRoom} from './ready-room.mjs';
import {lineup,refreshLineup} from './selection.mjs';
import {createPreferenceStore} from '../../../client/persistence.js';
import {readTrainingHistory,summarizeTraining} from '../../../shared/training-history.js';
import {observed} from '../feel-data.mjs';

const taskNames=['静止靶','横移靶','限时 60 秒','百杀计时','弹道墙'];
const descriptions=[
  '靶倒下后随机补位，练习急停和转点。',
  '跟住左右变速的靶子，练习连续命中。',
  '第一枪开始计时，在 60 秒里尽可能多地击倒目标。',
  '从第一枪开始计时，累计击倒 100 个目标。',
  '蓝色为标准，橙色为加强。切换手感时保留两组弹孔。'
];
const icons={
  settings:'M4 6h7m4 0h5M4 12h2m4 0h10M4 18h10m4 0h2M11 4v4h4V4zM6 10v4h4v-4zM14 16v4h4v-4z',pause:'M8 5v14M16 5v14',close:'M6 6l12 12M18 6L6 18',
  play:'M7 4l12 8-12 8z',back:'M20 12H4m7-7-7 7 7 7',
  full:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  mark:'M3 12h6m6 0h6M12 3v6m0 6v6M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0',
  reset:'M4 5v6h6M4 11a8 8 0 1 1 2 6',bolt:'M14 2 4 14h7l-1 8 10-12h-7z',
  fire:'M3 12h5m8 0h5M12 3v5m0 8v5M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0M11 12h2'
};
export const icon=id=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[id]+'"/></svg>';
const options=(list,func=String)=>list.map((t,i)=>'<option value="'+t+'">'+func(t,i)+'</option>').join('');
const choose=(id,label,list,func)=>'<label>'+label+'<select name="'+id+'">'+options(list,func)+'</select></label>';
const check=(id,label)=>'<label>'+label+'<input type="checkbox" role="switch" name="'+id+'"></label>';
const btn=(id,label,path)=>'<button type="button" data-action="'+id+'" aria-label="'+label+'" title="'+label+'">'+(path?icon(path):label)+'</button>';
const fmt=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
const taskLabel=g=>g.siege?g.bio.prep?'准备阶段':g.p.infected?(g.p.apex?'终极母体':g.p.mother?'变异母体':'感染者'):g.p.hero?'人类英雄':'人类':taskNames[tasks.indexOf(g.options.task)];
const levelLabel=g=>g.siege?'变异模式':'折光靶场';
export function createUI(root,g){
  const siege=g.siege,wind=g.zone?.id==='wind',playground=g.zone?.id==='map34'||!!g.zone?.extra,winter=g.zone?.id==='winter',station=g.zone?.id==='vega'||winter||playground||wind;
  const includePark=typeof __TOY_MAP34__!=='undefined'&&__TOY_MAP34__;
  const sites=g.zone?.sites||surveySites;
  root.className='drill initializing'+(siege?' night':'');
  root.innerHTML=`
    <canvas class="yard" tabindex="0" aria-label="${levelLabel(g)}"></canvas>
    <section class="hud">
      <canvas width="360" height="320" class="scope-display" hidden></canvas>
      <div class="edge"></div><div class="optic" hidden></div>
      <div class="heading"><i>${icon(siege?'bolt':'mark')}</i><div><small>D U S K R A I N</small><strong data-value="mode"></strong></div></div>
      <div class="tally">${['kills','timer','hits'].map((id,i)=>'<div><strong data-value="'+id+'"></strong><span>'+[siege?'人类':'击杀',siege?'剩余时间':'用时',siege?'感染者':'命中率'][i]+'</span></div>').join('')}</div>
      <div class="topkeys">${btn('full','全屏','full')}${btn('pause','暂停与设置','pause')}</div>
      <div class="cross"></div><div class="banner"></div><div class="hit"></div><div class="callout"></div>
      <div class="notice" aria-live="polite" hidden></div>
      ${siege?'<div hidden class="round-outcome" role="status"><strong></strong><b></b><small></small></div>':''}
      <div class="condition"><div data-value="hint"></div>
        <strong data-value="level"></strong><div class="gauge"><i></i></div>
      </div>
      <div class="help"></div>
      <div class="clip"><small data-value="weapon"></small><strong data-value="ammo"></strong><span data-value="reserve"></span></div>
      ${siege?'<div class="focus-enemy" hidden><strong></strong><i></i></div>':''}
      <div class="threat" hidden><i></i></div>
      ${siege?'<div class="drill-slots"></div>':''}
    </section>
    ${siege?lineup(g.zone.id):''}
    <aside class="panel" aria-label="${levelLabel(g)}设置">
      <div class="title"><small>${siege?(wind?'28　/　风洞训练室':playground?g.zone.id.slice(3)+'　/　'+sectorName(g.zone.id):winter?'雪夜钟楼　/　冬日广场':g.zone.id?'13　/　科研站':'09　/　TERMINAL'):'01　/　BALLISTICS'}</small>
        <div class="panel-nav"><button type="button" data-action="settings">${icon('settings')} 设置</button>
        <button type="button" data-action="leave">${icon('back')} 返回大厅</button></div></div>
      <h1>${levelLabel(g)}</h1>
      <p class="summary"></p>
      <div class="result" hidden></div>
      <div class="controls">
        ${includePark&&station?'<label>对战地图<select data-sector aria-label="对战地图">'+sectorIds.map(id=>'<option value="'+id+'" '+(g.zone.id===id?'selected':'')+'>'+sectorName(id)+'</option>').join('')+'</select></label>':''}
        ${siege?'<input type="hidden" name="strain" value="rush">'+choose('rule',g.zone?.id?'玩法规则':'九号港',playground||wind?['hero','evolution','classic','roam']:station?['hero','classic','roam']:['hero','classic'],v=>({hero:'终极变异',evolution:'变异进化',classic:'经典感染',roam:'单人跑图'})[v])+
          (station?choose('site','跑图起点',Object.keys(sites),id=>sites[id].title):'')+
          choose('role','开局身份',['random','human','mother'],v=>({random:'随机分配',human:'人类',mother:'母体'})[v]):choose('task','训练项目',tasks,(_,i)=>taskNames[i])}
        ${siege?'<button class="kit-summary" type="button" data-action="bag"><strong>背包与成长</strong><b></b><small></small></button>':choose('weapon','手持武器',guns,id=>getWeapon(id).name)}
        ${siege?'':'<div class="targets">'+choose('count','靶数',[1,3,5,7,9,12])+choose('arc','角度',[90,180,360],n=>n+'°')+check('headOnly','仅爆头')+'</div>'}
        ${check('classic','经典手感 · 加强版')}
        ${siege?'':check('precise','关闭随机散布')}
        <div class="about"></div>
        ${check('sound','游戏音效')}
        ${siege?'':'<details class="archive" hidden><summary>旧训练记录</summary><p></p></details>'}
      </div>
      <div class="panel-end">
        <div class="legend"></div>
        <div class="actions"><button class="start" type="button" data-action="start">${icon('play')}<span>开始</span></button>
          ${btn('restart','重新开始','reset')}</div>
      </div>
    </aside>
  `;
  const find=s=>root.querySelector(s);
  if(!siege){
    try{
      const old=readTrainingHistory(createPreferenceStore(soloStore));
      if(old.length){
        const m=summarizeTraining(old);
        find('.archive').hidden=false;
        find('.archive p').textContent=old.length+' 次旧版训练'+(m.accuracy!=null?'　命中率 '+m.accuracy.toFixed(1)+'%':'')+
          (m.reaction!=null?'　反应 '+Math.round(m.reaction)+' ms':'');
      }
    }catch{/* Training is available even if browser storage is disabled. */}
  }
  const refs=Object.fromEntries([...root.querySelectorAll('[data-value]')].map(n=>[n.dataset.value,n]));
  const hud=g.zone?.createHud?.(root,g);
  const choice=hud?heroChoice(root,g):null;
  const instrumentsDraw=instruments(root,g,hud),banner=find('.banner');
  const slots=find('.drill-slots'),outcome=find('.round-outcome');
  const fields=Object.fromEntries([...root.querySelectorAll('[name]')].map(n=>[n.name,n]));
  const room=hud&&includePark?readyRoom(root,fields,icon):null;
  const panel=find('.panel'),canvas=find('.yard'),notice=find('.notice'),help=find('.help'),cross=find('.cross');
  const callout=find('.callout'),edge=find('.edge'),hit=find('.hit'),gauge=find('.gauge i'),threat=find('.threat');
  const result=find('.result'),legend=find('.legend'),tally=root.querySelectorAll('.tally span');
  const target=find('.focus-enemy'),name=target?.querySelector('strong'),bar=target?.querySelector('i');
  const optic=find('.optic');
  let key=k=>k,shownPack=g.profile.pack,cooldown=g.bonus.cooldown;
  function refreshForm(){if(siege)refreshLineup(root,fields,key('drop'),cooldown);}
  const keys=fn=>{key=fn;refreshForm();describe(root.classList.contains('touch'));for(const el of root.querySelectorAll('[data-hotkey]'))el.textContent=fn(el.dataset.hotkey);};
  function describe(mobile){
    legend.textContent=mobile?'左手移动 · 右手滑动瞄准 · 点设置可调整按钮位置':
      siege?key('buy')+' 背包　'+key('drop')+' 技能　'+key('altFire')+' 重击　'+key('menu')+' 暂停':
      key('buy')+' 选枪　'+key('crouch')+' 蹲下　'+key('interact')+' 手感　'+key('drop')+' 重置';
  }
  const bladeLabel=fallback=>getSkin(g.equippedBlade)?.name?.split(' · ')[0]||blades[fallback];
  function summary(record){
    if(!siege)return;
    const {pack}=record;shownPack=pack;cooldown=attributes(record.skills).cooldown;refreshForm();
    set(find('.kit-summary strong'),'背包 0'+(record.active+1)+' · 成长');
    set(find('.kit-summary b'),'Lv. '+level(record.xp)+'　'+points(record)+' 点　›');
    set(find('.kit-summary small'),getWeapon(pack.primary).name+' / '+getWeapon(pack.secondary).name+' / '+bladeLabel(pack.blade)+' / '+pack.grenades.filter(Boolean).length+' 枚');
  }
  let lastSlots='';
  function gear(){
    const {bag,p}=g;
    slots.hidden=!!p.fighter||!!p.infected&&!(p.apex&&g.bio.ultimate);
    if(slots.hidden)return;
    if(p.apex&&g.bio.ultimate){
      const labels=[[key('knife'),'利爪'],[key('secondary'),'死亡射线']];
      const current=+!!p.ranged;
      const tag=labels.join('|')+current;
      if(tag!==lastSlots){
        lastSlots=tag;
        slots.replaceChildren(...labels.map(([k,value],i)=>{
          const line=document.createElement('div');line.textContent=k+'　'+value;
          line.classList.toggle('on',i===current);return line;
        }));
      }
      return;
    }
    const n=Object.values(bag.stock).reduce((x,y)=>x+y,0);
    const names=[getWeapon(bag.guns[0]).name,getWeapon(bag.guns[1]).name,bladeLabel(bag.items.blade),g.weapon.slot===4?g.weapon.name+' × '+p.ammo:'投掷物 × '+n];
    const labels=['primary','secondary','knife','utility'].map((act,i)=>key(act)+'　'+names[i]);
    const tag=labels.join('|')+g.weapon.slot;
    if(tag!==lastSlots){
      lastSlots=tag;
      slots.replaceChildren(...labels.map((value,i)=>{
        const line=document.createElement('div');line.textContent=value;line.classList.toggle('on',g.weapon.slot===i+1);
        if(i===3&&!n)line.style.opacity='.42';
        return line;
      }));
    }
  }
  let noticeEnd=0,impact=0,damage=0;
  const set=(node,value)=>{const text=String(value);if(node.textContent!==text)node.textContent=text;};
  function toast(text,time=1700){
    notice.textContent=text;notice.hidden=false;noticeEnd=g.now+time;
  }
  function guide(){
    refreshForm();
    const task=fields.task?.value,wall=task==='wall';
    const detail=observed[fields.weapon?.value??shownPack.primary];
    if(fields.task)find('.targets').hidden=wall;
    const roam=fields.rule?.value==='roam';
    if(station){
      fields.site.closest('label').hidden=!roam;
      const random=fields.role.querySelector('[value="random"]');
      random.hidden=random.disabled=roam;
      if(roam&&fields.role.value==='random')fields.role.value='human';
    }
    if(room){
      room.refresh();
      const touch=root.classList.contains('touch'),use=touch?'点进化':'按 '+key('interact');
      const text={
        roam:'单人练习，不结算经验。'+(touch?'点复位':'按 '+key('interact'))+' 返回起点并补满装备。',
        hero:'守住 100 秒。最后 45 秒'+use+'，人类可选近战或远程英雄，击杀可阻止复活。',
        evolution:'血量归零才感染。士气或怒气满值后晋升精英，最后 45 秒可进化。',
        classic:'近身命中即可感染。人类守住 100 秒，或消灭全部变异体即可获胜。'
      };
      find('.summary').textContent=text[fields.rule.value];
      return;
    }
    find('.summary').textContent=roam?'无限时单人练习，可选人类或母体。'+
      (root.classList.contains('touch')?'点复位':'按 '+key('interact'))+' 回到起点并补满装备。跑图不结算经验。':siege?('12 局先赢 7 局，6∶6 平局。8 秒后出现母体，人类坚守 100 秒。'+
      (fields.rule.value==='evolution'?'血量归零才会感染。士气或怒气满时晋升精英，最后 45 秒可进化。':
       fields.rule.value==='hero'?playground||wind?'最后 45 秒'+(root.classList.contains('touch')?'点进化键':'按 '+key('interact'))+' 变身。英雄击杀可阻止复活。':'最后一人成为英雄，击杀可阻止复活。':'感染者近身抓人。消灭所有感染者也能获胜。')):descriptions[tasks.indexOf(task)];
    find('.about').textContent=wind?'走入风口升至检修台。'+(root.classList.contains('touch')?'蹲下':'按住 '+key('crouch'))+' 可从下层穿过。':playground?
      '跳上高箱时，先起跳再'+(root.classList.contains('touch')?'点蹲下。':'按 '+key('crouch')+' 收腿。'):fields.classic.checked?(detail?'前 '+(1+detail.length/2)+' 发参考比赛录像，后段用参数近似。':'按本地武器参数计算后坐与恢复。'):
      '标准手感与普通对战一致。';
  }
  function startLabel(paused){
    const {match}=g;
    if(g.done){
      if(g.bio?.trial)return '再练一次';
      if(!match)return '再来一局';
      return match.result?'再来一场':'进入第 '+(match.round+1)+' 局';
    }
    if(paused)return '继续';
    if(!siege)return '开始训练';
    return '进入'+(room?g.zone.name:winter?'雪夜钟楼':g.zone?.id?'科研站':'九号港');
  }
  function open(paused,mobile,record){
    root.classList.add('editing');panel.hidden=false;
    for(const [k,v] of Object.entries(g.options)){
      if(!fields[k])continue;
      if(fields[k].type==='checkbox')fields[k].checked=v;else fields[k].value=v;
    }
    find('h1').textContent=g.done?({complete:'挑战完成',spread:'感染者胜利',held:'人类胜利',down:'你被消灭了',cleared:'人类胜利'})[g.done]:levelLabel(g);
    result.hidden=!g.done;
    if(g.done)result.textContent=siege?g.stats.kills+' 击杀　'+g.bio.mutations+' 感染　'+g.bio.impact+' 伤害'+(g.bio.reward?'　+'+g.bio.reward.earned+' XP'+(g.bio.reward.levels?'　升级 +'+g.bio.reward.levels+' 点':''):''):g.stats.kills+' 击杀　'+metrics(g.stats).accuracy+'% 命中　'+g.elapsed.toFixed(1)+' 秒'+(record?'　｜　'+record:'');
    guide();
    describe(mobile);
    const match=g.match;
    if(g.done&&match?.last){
      find('h1').textContent=roundTitle(match);
      result.textContent=scoreLine(match)+'　·　第 '+match.round+' 局\n'+
        match.kills+' 击杀　'+match.conversions+' 感染　'+match.damage+' 伤害　+'+match.xp+' XP';
    }
    if(!room&&siege&&paused&&!g.done&&!g.bio.prep&&!g.bio.survey)find('.summary').textContent='更换形态或对战设置会重新开始本局。';
    find('.start span').textContent=startLabel(paused);
    find('[data-action="restart"]').hidden=!paused||!!g.done;
    notice.hidden=true;
    panel.scrollTop=0;
  }
  function hide(){
    root.classList.remove('editing');panel.hidden=true;
    root.classList.toggle('board',g.wall);
  }
  function update(touch,locked,breakTime=0){
    const {p,weapon:w,stats:s,options:o}=g,ratio=metrics(s);
    const isScoped=!!p.zoomLevel;
    instrumentsDraw();
    if(!siege){
      set(refs.mode,taskLabel(g)+(o.classic?' · 加强':' · 标准'));
    set(refs.kills,o.task==='race'?s.kills+'/100':s.kills);
    set(refs.timer,fmt(g.remaining));
    set(refs.hits,g.wall?String(g.marks.length):ratio.accuracy+'%');
    set(refs.hint,g.wall?'弹孔记录':'爆头率 '+ratio.hs+'%');
    set(refs.level,g.wall?s.shots+' 发':s.streak+' 连杀');
    const percent=g.wall?Math.min(100,s.shots/w.magazine*100):ratio.hs;
    gauge.style.width=percent+'%';
    set(refs.weapon,w.name);set(refs.ammo,p.ammo);set(refs.reserve,p.reloadRemaining?' / '+p.reloadRemaining.toFixed(1)+'s':' / '+w.magazine);
    set(help,g.timed&&!g.started?'第一枪开始计时':p.reloadRemaining?'正在换弹':touch?'':
      !locked?'按住鼠标拖动瞄准　'+key('menu')+' 设置':
      key('drop')+' 重置　'+key('interact')+' 切换手感　'+key('menu')+' 设置');
      const titles=tally;
      set(titles[0],g.wall?'发射':'击杀');set(titles[1],o.task==='time'?'倒计时':'用时');
      set(titles[2],g.wall?'上靶':'命中率');if(g.wall)set(refs.kills,s.shots);
    }else{
      const bio=g.bio,z=p.infected,prep=bio.prep>0;
      const form=formOf(p);
      root.classList.toggle('final-duel',bio.heroChosen);
      set(refs.mode,hud?g.zone.label(p):z?form.name+' · '+taskLabel(g):(g.zone.label?.(p)||'九号港')+' · '+taskLabel(g));
      const roam=bio.survey;
      const m=g.match;
      set(tally[0],roam?'速度 m/s':'人类 '+bio.humans+'人');
      if(!hud)set(tally[1],roam?'用时':('第 '+m.round+' / '+matchLimit+' 局'));
      set(tally[2],roam?'落地次数':'变异 '+bio.remaining+'人');
      set(refs.kills,roam?Math.hypot(p.vx,p.vz).toFixed(1):m.human);
      set(refs.timer,fmt(roam?g.elapsed:Math.ceil(prep?bio.prep:bio.clock)));
      set(refs.hits,roam?roam.jumps:m.infected);
      const between=breakTime>0&&!!m?.last;
      root.classList.toggle('intermission',between);
      outcome.hidden=!between;
      if(between){
        outcome.dataset.side=m.last;
        set(outcome.children[0],roundTitle(m));
        set(outcome.children[1],scoreLine(m));
        set(outcome.children[2],Math.ceil(breakTime)+' 秒后进入第 '+(m.round+1)+' 局　·　+'+(bio.reward?.earned||0)+' XP');
      }
      set(refs.hint,roam?roam.jumps?'上次落点 '+(roam.rise>=0?'+':'')+roam.rise.toFixed(2)+' 米':'起点 · '+roam.title:frenzy(p)>.024?'残血加速 +'+Math.round(20*frenzy(p))+'%':z?'感染 '+bio.mutations+(hud?'':('　进化 '+p.level)):'击杀 '+s.kills+'　伤害 '+bio.impact);
      set(refs.level,roam?'跳高 '+roam.peak.toFixed(2)+' m':z||p.fighter?Math.ceil(p.hp)+' HP':p.hero?'英雄护盾 × '+p.shield:
        p.extra>0?'火力强化 '+Math.ceil(p.extra)+'s':prep?'寻找守点':'生存中');
      gauge.style.width=100*p.hp/p.max+'%';
      gear();
      const skin=!z&&getSkin(p.skinId);
      const name=w.slot===3?bladeLabel(g.bag.items.blade):skin&&!skin.isDefault&&w.slot<3?w.name+' · '+skin.name:w.name;
      const kit=p.fighter;
      if(kit||p.apex&&bio.ultimate){
        const blade=kit?.mode==='blade';
        set(refs.weapon,kit?blade?'英雄刃':'榴弹炮':p.ranged?'死亡射线':'终极利爪');
        set(refs.ammo,kit?blade?'∞':kit.ammo:p.ranged?(p.rayCD?p.rayCD.toFixed(1):'1'):'∞');
        set(refs.reserve,kit?blade?'近战':kit.reload?' / '+kit.reload.toFixed(1)+'s':' / '+heroRules.rounds:p.ranged?p.rayCD?' s':' / 1':'近战');
      }else{
        set(refs.weapon,z?form.name+' · '+form.skill:name);
        set(refs.ammo,z?p.heavyWind||p.heavySwing?'重击':p.swing?'轻击':'近战':w.slot===3?'近战':w.slot===4?p.grenadeState?'准备':g.releaseAt?'已投出':'× '+p.ammo:p.ammo);
        set(refs.reserve,z||w.slot>=3?'':p.reloadRemaining?' / '+p.reloadRemaining.toFixed(1)+'s':' / '+p.reserve);
      }
      set(banner,p.respawning===Infinity?'本回合已淘汰 · 观战中':p.respawning?'正在复活　'+Math.ceil(p.respawning):
        prep?'寻找守点　'+Math.ceil(bio.prep)+' 秒后出现母体':
        p.bind||p.slow?(p.bind?kit?.mode==='cannon'?'英雄炮受缚 ':kit?'受到缠绕 ':'主副武器受缚 ':'移速降低 ')+Math.max(p.bind,p.slow).toFixed(1)+'s'+(p.skill?'':touch?' · 点震荡解除':' · 按 '+key('drop')+' 解除'):
        p.jet?'风洞升力　'+(p.jet.label||'上升中'):p.guard?'盾墙 '+p.guard+'　'+p.barrierTime.toFixed(1)+'s':p.charge?form.skill+'蓄力':
        !z&&p.veil?'隐身加速 '+p.veil.toFixed(1)+'s':
        p.boost||p.veil?form.skill+' '+Math.max(p.boost,p.veil).toFixed(1)+'s':
        p.grenadeState?'松开投出 · '+({full:'远投',lob:'中投',drop:'近投'})[p.grenadeState.mode]:!z&&!kit&&w.slot<3&&!p.ammo&&!p.reserve?'弹药耗尽 · 换枪或前往绿色补给点':p.immune>0?'短暂无敌':'');
      const skill=z?form.skill:'震荡';
      const label=p.guard?'收盾':p.skill>0?skill+' '+Math.ceil(p.skill)+'s':skill+'就绪';
      const tip=z?key('fire')+(p.ranged?' 射线　':' 轻击　')+key('altFire')+' 重击':kit?key('altFire')+(kit.mode==='cannon'?' 蓄力炮':' 英雄斩'):w.slot===3?key('fire')+' 轻刀　'+key('altFire')+' 重刀':
        w.slot===4?key('fire')+' 远投　'+key('altFire')+' 近投':key('reload')+' 换弹';
      set(help,touch?'':roam?key('interact')+' 复位　'+key('drop')+' '+label+'　'+key('menu')+' 起点与设置':prep?key('buy')+' 背包　寻找高台与队友':p.reloadRemaining?'换弹中':tip+'　'+key('drop')+' '+label+'　'+key('menu')+' 暂停');
      root.classList.toggle('infected',!!z);
      hud?.update(touch,key);
    }
    optic.hidden=!isScoped;cross.hidden=isScoped;
    if(g.now>noticeEnd)notice.hidden=true;
    hit.style.opacity=String(Math.max(0,(impact-g.now)/160));
    edge.style.opacity=String(Math.max(0,(damage-g.now)/500));
    callout.style.opacity=String(Math.max(0,(impact-g.now+240)/215));
    if(siege){
      const bio=g.bio;
      let nearest=Infinity,angle=null,attack=false,focus=null,score=Infinity;
      const view=g.view(),lookX=-Math.sin(view.yaw),lookZ=-Math.cos(view.yaw);
      const slope=Math.tan(view.pitch);
      for(const b of g.bots){
        if(b.hp<=0||b.infected===p.infected||b.respawning||hiddenFrom(b,p))continue;
        const dx=b.x-p.x,dz=b.z-p.z,dist=Math.hypot(dx,dz);
        if(!g.zone.sight(p,b)||g.ordnance.blocked(p,b))continue;
        const forward=dx*lookX+dz*lookZ,side=Math.abs(dx*lookZ-dz*lookX);
        if(forward>0&&forward<32&&side<(b.guard?1.25:.54)+forward*.03&&
            Math.abs(view.y+slope*forward-b.y-1.1)<1.22+forward*.035){
          const weight=side*16+forward;
          if(weight<score){score=weight;focus=b;}
        }
        if(dist>=nearest)continue;
        nearest=dist;angle=Math.atan2(dx,-dz)+p.yaw;attack=!!(b.attack||b.heavyWind);
      }
      target.hidden=!focus||!!p.respawning;
      if(!target.hidden){
        const f=formOf(focus);
        const hp=focus.guard||Math.ceil(focus.hp);
        const label=focus.infected?f.name+(focus.apex?' · 终极母体':focus.mother?' · 母体':''):
          focus.fighter?focus.fighter.mode==='blade'?'近战英雄':'远程英雄':focus.hero?'英雄':'人类';
        set(name,(focus.veteran?'精英 · ':'')+label+(focus.infected||focus.fighter||bio.evolution?focus.guard?'　盾 '+hp:focus.shell?'　外壳 · '+hp:'　'+hp+' HP':focus.shield?'　护盾 × '+focus.shield:''));
        target.style.color=focus.hero?'#ffd67e':focus.infected?f.color:'#e2f3ff';
        bar.hidden=!focus.infected&&!focus.fighter&&!bio.evolution;
        bar.style.transform='scaleX('+Math.min(1,hp/(focus.guard?armor:focus.max))+')';
      }
      threat.hidden=angle===null||nearest>10||p.infected||!!p.respawning;
      if(!threat.hidden){
        threat.style.transform='rotate('+angle+'rad)';
        threat.classList.toggle('urgent',attack||nearest<3.5);
      }
    }
  }
  function event(t,data){
    hud?.event(t,data);
    if(t==='reset'){impact=damage=-500;notice.hidden=true;noticeEnd=0;}
    if(t==='windup'&&!g.p.infected)toast(data?.heavyWind?'重击来袭 · 侧移闪避':g.p.fighter||g.bio.evolution?'利爪来袭 · 侧移闪避':'即将被抓 · 拉开距离',460);
    if(t==='promoted')toast(data?'怒气满格 · 进化为精英变异体':'士气满格 · 晋升精英',1620);
    if(t==='outbreak')toast(g.p.infected?formOf(g.p).name+'母体 · 追击人类':'母体出现 · 守住阵地',2150);
    if(t==='transformed'&&!data)toast('你已被感染 · 抓住其余人类',2050);
    if(t==='capture'&&!hud)toast(g.p.serum?'感染成功 · 15 秒内可用血清变回人类':'感染成功 · 体力提升');
    if(t==='stagger')toast(data==='pulse'?'重击被震荡打断':'重击被爆头打断',810);
    if(t==='shield')toast('护盾抵挡了感染 · 剩余 '+data+' 层');
    if(t==='hero'&&data){
      const touch=root.classList.contains('touch'),alt=key('altFire');
      toast(g.p.fighter?.mode==='cannon'?'远程英雄 · 按住'+(touch?'蓄力炮':alt+'蓄力')+'，松开发射':
        '近战英雄 · '+(touch?'点英雄斩':'按'+alt)+'向前突刺',2220);
    }else if(t==='hero')toast(g.p.apex?'终极母体 · 重击强化':'终极时刻 · 当心英雄',2220);
    if(t==='apex')toast('终极母体 · 切换死亡射线远程感染',2100);
    if(t==='cured')toast('血清生效 · 装备恢复，短暂隐身加速');
    if(t==='inject')toast('注射中 · 受击会中断',1400);
    if(t==='interrupted')toast(data?'注射中断 · 找到掩体后可重试':'注射中断 · 血清已失效',1300);
    if(t==='rayWarning'&&data.target===g.p)toast('死亡射线 · 横移躲避',720);
    if(t==='returned')toast('重新加入感染阵营');
    if(t==='supply')toast('补给已投放 · 小地图绿色十字',2250);
    if(t==='pickup')toast(g.p.fighter?g.p.fighter.mode==='blade'?'英雄斩和震荡已就绪':'榴弹补满 · 英雄技能就绪':'弹药已补满 · 14 秒火力强化');
    if(t==='body')toast('仅限爆头',680);
    if(t==='impact'){impact=g.now+160;hit.classList.toggle('head',!!data.head);callout.textContent='';}
    if(t==='hurt')damage=g.now+500;
    if(t==='kill'){
      impact=g.now+160;
      if(!hud)callout.textContent=data.head?'爆头击杀':data.mother?'母体倒下':'击杀';
    }
    if(t==='blocked'&&!data.owner)toast(data.remaining?'护盾 '+data.remaining+' · 绕到侧后方':'护盾击碎',670);
    if(t==='blocked'&&data.owner&&!data.remaining)toast('盾墙被击碎',800);
    if(t==='power'&&data.own&&data.strain==='spore')toast('缚弹发射',650);
    if(t==='power'&&!data.own&&!g.p.infected&&data.strain==='howl')toast('震吼蓄力 · 退到掩体后',720);
    if(t==='power'&&!data.own&&!g.p.infected&&data.strain==='spore')toast('缚弹来袭 · 横移躲避',800);
    if(t==='control'&&!data.own)toast(data.status==='bind'?'命中 · 暂时无法开火':'震吼命中',800);
    if(t==='lowered')toast('护盾已收起 · 恢复移动速度',1000);
    if(t==='pulse')toast('震荡已释放',850);
  }
  return {canvas,panel,open,hide,guide,startLabel,fields,event,toast,update,find,summary,keys,describe,choice};
}
