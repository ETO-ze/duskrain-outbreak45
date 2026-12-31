import {getWeapon} from '../../../shared/weapons.js';
import {canCarryUtility,UTILITY_IDS} from '../../../shared/equipment.js';
import {primaries,sidearms,blades,profile,points,level,counts,courses,maxRank,skillKeys,experienceStep,cap,kitStats,presets,tunings,chooseKit,changesCombat} from './bio-kit.mjs';

const paths={
  primary:'M3 9h28l3-3h6l3 2h31v3H55l-2 2H39l4 7-6 2-5-9h-6l-3 6h-5l1-7H9l-6 6z',
  secondary:'M20 5h34l2 5-6 2H37l-3 5-6-1-2 6h-9l5-11h-4zm11 7-2 3h4l1-3z',
  knife:'M7 11h17V7h3v3h40l-9 6-31 1v3h-3v-4H7z',
  grenades:'M32 2h10l4 3v10h-2V6h-8v2c10 2 9 15-1 15S24 10 33 8V5h-3z'
};
const art=id=>'<svg viewBox="0 0 76 25" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="'+paths[id]+'"/></svg>';
const labels=['主武器','副武器','近战','投掷物'];
const actions=['primary','secondary','knife','utility'];
const weapon=id=>blades[id]||getWeapon(id).name;
const choices=ids=>ids.map(id=>'<option value="'+id+'">'+(id?weapon(id):'留空')+'</option>').join('');
function weaponRow(k,index,ids){
  return '<div class="kit-row"><b data-hotkey="'+actions[index]+'"></b>'+art(k)+'<label>'+labels[index]+
    '<select name="'+k+'">'+choices(ids)+'</select>'+
    '</label><small data-weapon="'+k+'"></small></div>';
}
function training(ids,title){
  return '<section><h3>'+title+'</h3>'+ids.map(key=>{
    const [label,desc]=courses[key];
    return '<div class="perk" data-perk="'+key+'"><div><b>'+label+'</b><span></span><small>'+desc+'</small></div>'+
      '<button type="button" data-minus="'+key+'" aria-label="减少'+label+'">−</button>'+
      '<output></output><button type="button" data-plus="'+key+'" aria-label="增加'+label+'">+</button></div>';
  }).join('')+'</section>';
}
const tuningTabs=()=>`<div class="kit-presets" aria-label="选择整套背包">
  ${presets.map(({title},i)=>`<button type="button" data-loadout="${i}"><b>0${i+1}</b> ${title} <span></span></button>`).join('')}
</div>`;
const gauges=[
  ['damage','单发伤害',115,n=>String(Math.floor(n*10)/10),1],
  ['magazine','弹匣容量',100,n=>n+' 发',1],
  ['reloadTime','换弹时间',5,n=>n.toFixed(2)+' s',-1],
  ['recoilScale','后坐力',1.4,n=>Math.round(n*100)+'%',-1]
];
const stationBench=()=>`<div class="workbench">
  <div class="kit-current" role="group" aria-label="调校槽位">${['primary','secondary'].map((k,i)=>
    `<button type="button" data-tune-slot="${k}">${art(k)}<small>${labels[i]}</small><strong></strong></button>`).join('')}</div>
  <div class="kit-parts" role="group" aria-label="选择调校">${Object.entries(tunings).map(([k,t])=>
    `<button type="button" data-part="${k}"><strong>${t.title}</strong><small>${t.detail}</small></button>`).join('')}</div>
  <section class="kit-figures" aria-live="polite">
    <header><h3>属性对比</h3><span>原厂　→　当前</span></header>
    ${gauges.map(([key,label])=>`<div class="kit-meter" data-meter="${key}">
      <span>${label}</span><s></s><output></output>
      <div><i></i><b></b></div>
    </div>`).join('')}
    <p>当前数值已计入角色加点。后坐力以原厂为 100%，霰弹枪显示单颗弹丸的基础伤害。</p>
  </section>
</div>`;
function drawBench(find,all,draft,slot){
  const kit=draft.kits[draft.active];
  for(const b of all('[data-loadout]')){
    const k=Number(b.dataset.loadout);
    b.setAttribute('aria-pressed',String(k===draft.active));
    b.querySelector('span').textContent=weapon(draft.kits[k].pack.primary);
  }
  for(const b of all('[data-tune-slot]')){
    const k=b.dataset.tuneSlot;b.setAttribute('aria-pressed',String(k===slot));
    b.querySelector('strong').textContent=weapon(draft.pack[k]);
  }
  for(const b of all('[data-part]'))b.setAttribute('aria-pressed',String(b.dataset.part===kit[slot]));
  const w=kitStats(draft,slot),base={...getWeapon(draft.pack[slot]),recoilScale:1};
  for(const [key,,limit,format,sign] of gauges){
    const row=find('[data-meter='+key+']'),raw=base[key],current=w[key];
    const scale=Math.max(limit,current*1.08,raw*1.08);
    row.querySelector('s').textContent=format(raw);
    row.querySelector('output').textContent=format(current);
    row.querySelector('i').style.width=(current/scale*100)+'%';
    row.querySelector('b').style.left=(raw/scale*100)+'%';
    row.dataset.direction=String(Math.sign((current-raw)*sign));
  }
}
export function bagPanel(app,on,options){
  const dialog=document.createElement('dialog');
  dialog.className='bio-kit';
  dialog.setAttribute('aria-label','生化背包与角色成长');
  dialog.innerHTML=`<div class="kit-body">
    <header><div><small>${options.map||'九号港'}　/　生化专属</small><h2>作战准备</h2></div>
      <div class="kit-level"><strong></strong><span></span><progress max="${experienceStep}"></progress></div>
      <button type="button" data-dismiss aria-label="关闭背包">×</button></header>
    <nav aria-label="生化配装"><button type="button" data-kit="gear">武器背包</button>
      <button type="button" data-kit="mods">武器调校</button>
      <button type="button" data-kit="growth">角色成长 <b class="kit-points"></b></button></nav>
    ${tuningTabs()}
    <main>
      <section data-page="gear">
        ${weaponRow('primary',0,primaries)}${weaponRow('secondary',1,sidearms)}${weaponRow('knife',2,Object.keys(blades))}
        <div class="kit-row kit-throw"><b data-hotkey="utility"></b>${art('grenades')}<div>投掷物 <span></span></div>
          <div class="kit-choices">${[0,1,2,3].map(i=>'<select name="grenade'+i+'" aria-label="投掷物 '+(i+1)+'">'+choices(['',...UTILITY_IDS])+'</select>').join('')}</div>
        </div>
        <p>闪光弹最多两枚，燃烧瓶与燃烧弹共用一个名额。补给箱可补满弹药和投掷物。</p>
      </section>
      <section data-page="mods" hidden>${stationBench()}</section>
      <section data-page="growth" hidden>
        <div class="kit-groups">${training(skillKeys.slice(0,4),'身体属性')}${training(skillKeys.slice(4),'武器属性')}</div>
        <div class="kit-earn"><p>完整结算获得经验，每 ${experienceStep} 点升一级，获得 1 点属性。退出或重开不计经验。</p>
          <button type="button" data-refund>重置加点</button></div>
      </section>
    </main>
    <footer><small></small><button type="button" data-dismiss>取消</button><button type="button" data-apply>保存搭配</button></footer>
  </div>`;
  app.append(dialog);
  const find=s=>dialog.querySelector(s);
  const all=s=>[...dialog.querySelectorAll(s)];
  const selects=all('.kit-choices select');
  let draft,slotId='primary';
  const page=k=>{
    for(const el of all('[data-kit]'))el.setAttribute('aria-pressed',String(el.dataset.kit===k));
    for(const panel of all('[data-page]'))panel.hidden=panel.dataset.page!==k;
    find('.kit-presets').hidden=k==='growth';
    find('main').scrollTop=0;
  };
  function draw(){
    const left=points(draft),items=draft.pack;
    drawBench(find,all,draft,slotId);
    find('.kit-level strong').textContent='Lv. '+level(draft.xp);
    find('.kit-level span').textContent=draft.xp===cap?'已满级':draft.xp%experienceStep+' / '+experienceStep+' XP';
    find('progress').value=draft.xp===cap?experienceStep:draft.xp%experienceStep;
    find('.kit-points').textContent='可用 '+left;
    for(const slot of ['primary','secondary']){
      const id=items[slot],w=kitStats(draft,slot);
      find('[name='+slot+']').value=id;
      find('[data-weapon='+slot+']').textContent=tunings[draft.kits[draft.active][slot]].title+' · '+w.magazine+' 发 · '+w.reloadTime.toFixed(2)+' s';
    }
    find('[name=knife]').value=items.blade;
    find('[data-weapon=knife]').textContent='轻击 / 重击';
    find('.kit-throw span').textContent=items.grenades.filter(Boolean).length+' / 4';
    for(const [i,el] of selects.entries()){
      const others=counts(items.grenades.filter((_,j)=>j!==i));
      for(const opt of el.options)opt.disabled=!!opt.value&&!canCarryUtility(opt.value,others);
      el.value=items.grenades[i];
    }
    for(const key of skillKeys){
      const row=find('[data-perk='+key+']'),rank=draft.skills[key];
      row.querySelector('span').textContent=(rank&&['loading','cooldown','steady'].includes(key)?'−':rank?'+':'')+rank*courses[key][2]+'%';
      row.querySelector('output').textContent=rank+' / '+maxRank;
      row.querySelector('[data-minus]').disabled=!rank;
      row.querySelector('[data-plus]').disabled=!left||rank>=maxRank;
    }
    find('[data-refund]').disabled=!skillKeys.some(id=>draft.skills[id]);
    const restart=options.restart()&&changesCombat(draft,options.read());
    find('footer small').textContent=restart?'新配置将重新开始本局':'本机保存 · 仅生化生效';
    find('[data-apply]').textContent=restart?'保存并重新开始':'保存搭配';
  }
  on(dialog,'click',e=>{
    const button=e.target.closest('button');
    if(!button||button.disabled)return;
    const d=button.dataset;
    if('loadout' in d)draft=chooseKit(draft,Number(d.loadout));
    if(d.tuneSlot)slotId=d.tuneSlot;
    if(d.part)draft.kits[draft.active][slotId]=d.part;
    if(d.kit){page(d.kit);return;}
    if('dismiss' in d){dialog.close();return;}
    if('apply' in d){
      const next=profile(draft);
      const changed=JSON.stringify(next)!==JSON.stringify(options.read());
      dialog.close();options.save(next,changed,changesCombat(next,options.read()));return;
    }
    if(d.plus&&points(draft)>0)draft.skills[d.plus]++;
    if(d.minus)draft.skills[d.minus]--;
    if('refund' in d)draft=profile({...draft,skills:{}});
    draw();
  });
  on(dialog,'change',()=>{
    draft=profile({...draft,pack:{primary:find('[name=primary]').value,
      secondary:find('[name=secondary]').value,blade:find('[name=knife]').value,grenades:selects.map(n=>n.value)}});
    draw();
  });
  on(dialog,'keydown',e=>{if(e.code==='Escape')e.stopPropagation();});
  return {
    open(which='gear'){
      if(options.sector)find('header small').textContent=options.sector()+'　/　生化专属';
      draft=profile(options.read());slotId='primary';page(which);draw();dialog.showModal();
      find('[data-kit='+which+']').focus({preventScroll:true});
    },
    get visible(){return dialog.open;}
  };
}
