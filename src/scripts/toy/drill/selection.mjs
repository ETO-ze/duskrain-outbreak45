import {sectorName,sectorIds} from './sector-info.mjs';
import {forms,strains} from './mutations.mjs';

const crest={
  rush:'M5 27 12 8l4-4-2 12-9 11ZM12 29 20 7l4-3-2 12-10 13ZM21 29l6-17 3-2-1 10-8 9Z',
  guard:'M16 3 28 8l-2 13-10 9L6 21 4 8 16 3Zm0 4v18m-8-14 8 4 8-4',
  mist:'M3 9q8 0 13 5 5-5 13-5l-6 10-7 8-7-8L3 9Zm5 4 4 5m12-5-4 5M9 7l4-2m10 2-4-2',
  howl:'M9 6 4 10v12l5 4m14-20 5 4v12l-5 4M12 9l-3 4v6l3 4m8-14 3 4v6l-3 4M16 6v20',
  spore:'M7 11 3 6l5 1 4 3m8 0 5-3 4-1-4 5M10 23l-2 6 6-3m8-3 2 6-6-3M16 3l3 10-3 4-3-4 3-10ZM9 15l-1 4 8 5 8-5-1-4'
};
export function lineup(local=false){
  return `<section class="lineage" aria-label="选择感染后形态">
    <div class="specimen" role="slider" aria-label="左右拖动或按方向键旋转模型" tabindex="0"
      aria-valuemin="0" aria-valuemax="360" aria-valuenow="0">
      <div>↔　拖动旋转</div>
    </div>
    <div class="casting" role="group" aria-label="角色预览">
      ${sectorIds.includes(local)?'<select data-evolution aria-label="预览进化阶段" title="仅预览，实战中按回合进度进化"><option value="0">普通</option><option value="1">母体</option><option value="2">终极母体</option><optgroup label="角色预览"><option value="doun_master">疾风进化体</option><option value="phantom_master">魅影进化体</option><option value="nurse">护士</option><option value="nurse_rage">狂暴护士</option><option value="hero">英雄 · 战刃</option><option value="herowoman">女英雄 · 战刃</option><option value="howitzer">英雄 · 重炮</option><option value="howitzerwoman">女英雄 · 重炮</option></optgroup></select>':''}
      <button type="button" data-inspect aria-pressed="false">近看</button>
      <button type="button" data-demo="run" aria-pressed="false">跑动</button>
      <button type="button" data-demo="attack" aria-pressed="false">重击</button>
      <button type="button" data-demo="power" aria-pressed="false">技能</button>
    </div>
    ${local?'<small class="credits">'+(sectorIds.includes(local)?sectorName(local)+' · Map '+(local==='wind'?'28':local.slice(3)):'')+'</small>':''}
    <nav aria-label="变异形态">
      <h2>感染后形态</h2>
      ${strains.map((id,i)=>`<button type="button" data-strain="${id}" style="--mark:${forms[id].color}">
        <svg viewBox="0 0 32 32" aria-hidden="true"><path d="${crest[id]}"/></svg>
        <span>${forms[id].name}<small>${forms[id].tag}　·　${forms[id].skill}</small></span>
        <i>0${i+1}</i>
      </button>`).join('')}
    </nav>
    <div class="skillcard" aria-live="polite">
      <div><b></b><span></span><small></small></div>
      <p></p><p></p>
    </div>
  </section>`;
}
export function refreshLineup(root,fields,skillKey,cooldown){
  const current=fields.strain.value,f=forms[current];
  for(const btn of root.querySelectorAll('[data-strain]'))btn.setAttribute('aria-pressed',String(current===btn.dataset.strain));
  const card=root.querySelector('.skillcard'),touch=root.classList.contains('touch');
  root.style.setProperty('--a',f.color);
  const preview=root.querySelector('[data-evolution]'),value=preview?.value;
  const [action,tactic]=card.querySelectorAll('p');
  const hero=/^(hero|howitzer)/.test(value||'');
  const power=root.querySelector('[data-demo=power]');
  power.disabled=hero;
  root.querySelector('[data-demo=attack]').textContent=hero?(value.startsWith('hero')?'挥砍':'瞄准'):'重击';
  if(value&&!/^[012]$/.test(value)){
    card.querySelector('b').textContent=preview.selectedOptions[0].textContent;
    card.querySelector('span').textContent='外观预览';card.querySelector('small').textContent='';
    action.textContent=hero?'最后 45 秒可选近战或远程，本回合锁定。':'点击感染后形态，返回实战技能选择。';
    tactic.textContent=hero?(value.startsWith('hero')?'英雄斩向前突刺，能同时斩击多个目标。':'按住副攻击蓄力，松开发射贯穿目标的英雄炮。'):'当前技能　'+f.name+' · '+f.skill;
    return;
  }
  card.querySelector('b').textContent=value==='1'?'母体':value==='2'?'终极母体':f.name;
  card.querySelector('span').textContent=(touch?'技能':skillKey)+'　'+f.skill;
  card.querySelector('small').textContent='冷却 '+Number((f.cd*cooldown).toFixed(2))+' 秒';
  action.textContent=f.intro;tactic.textContent='应对　'+f.counter;
}
export function inspection(root,ui,stage,on){
  const box=root.querySelector('.specimen');
  const sector=ui.find('[data-sector]');
  if(sector){
    stage.background?.(sector.value);
    on(sector,'change',()=>stage.background?.(sector.value));
  }
  let turn=0,drag=null;
  const update=()=>box.setAttribute('aria-valuenow',String(Math.round((turn*180/Math.PI%360+360)%360)));
  on(box,'pointerdown',event=>{
    if(drag)return;
    drag={x:event.clientX,id:event.pointerId};box.setPointerCapture(event.pointerId);
  });
  on(box,'pointermove',event=>{
    if(drag?.id!==event.pointerId)return;
    turn+=(event.clientX-drag.x)*.014;drag.x=event.clientX;update();
  });
  on(box,'lostpointercapture',()=>{drag=null;});
  on(box,'keydown',e=>{
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();turn+=e.key==='ArrowLeft'?-.28:.28;update();
    }
  });
  for(const key of root.querySelectorAll('[data-strain]'))on(key,'click',()=>{
    if(evolution)evolution.value='0';
    turn=0;update();size();ui.fields.strain.value=key.dataset.strain;
    ui.fields.strain.dispatchEvent(new Event('change',{bubbles:true}));
  });
  let close=false,action='',origin=0;
  const inspect=root.querySelector('[data-inspect]');
  const evolution=root.querySelector('[data-evolution]');
  if(evolution)on(evolution,'change',()=>{
    if(action==='power'&&/^(hero|howitzer)/.test(evolution.value)){
      action='';root.querySelector('[data-demo=power]').setAttribute('aria-pressed','false');
    }
    ui.guide();size();
  });
  const buttons=[...root.querySelectorAll('[data-demo]')];
  on(inspect,'click',()=>{
    close=!close;root.classList.toggle('focused-actor',close);
    inspect.setAttribute('aria-pressed',String(close));inspect.textContent=close?'全身':'近看';
    size();
  });
  for(const button of buttons)on(button,'click',()=>{
    action=action===button.dataset.demo?'':button.dataset.demo;
    origin=performance.now();
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.demo===action));
  });
  function size(){
    stage.position(box.getBoundingClientRect(),close,Number(evolution?.value)||0);
  }
  function draw(t){
    const phase=((t-origin)*.001)%1.95;
    const sample=action==='power'?{showPower:true}:action==='run'?{speed:4.96}:action==='attack'?{
      attack:phase<.48?.38*(1-phase/.48):0,
      lash:phase>=.48&&phase<.8?.8-phase:0,
      castFx:phase>.43&&phase<.77?.8-phase:0
    }:{};
    if(evolution){
      const key=evolution.value;
      sample.mother=+key>0;sample.apex=+key===2;
      if(!/^\d+$/.test(key)){
        sample.presentation=key;sample.hero=/^(hero|howitzer)/.test(key);
        if(sample.hero)sample.showPower=false;
      }
    }
    if(action==='attack'&&evolution&&!sample.hero){
      sample.heavyWind=phase<.45?.45-phase:0;
      sample.heavySwing=phase>=.45&&phase<.84?.84-phase:0;
    }
    stage.draw(ui.fields.strain.value,t,turn,sample);
  }
  return {size,draw};
}
