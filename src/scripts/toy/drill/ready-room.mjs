import {portraits} from './strain-portraits.mjs';
import {sectorName,sectorIds,sites} from './sector-info.mjs';
import './ready-room.css';

export function readyRoom(root,fields,icon){
  const find=s=>root.querySelector(s),sector=find('[data-sector]');
  const panel=find('.panel'),controls=find('.controls'),header=document.createElement('header');
  const nav=find('.panel-nav'),title=find('h1'),summary=find('.summary');
  header.className='room-top';
  header.innerHTML=`<div class="room-brand"><svg viewBox="0 0 44 44" aria-hidden="true">
    <path d="M22 3 39 13v18L22 41 5 31V13z" stroke="currentColor" stroke-width="1.7" fill="none"/>
    <path d="M10 30 17 13h4l-5 14-6 3ZM17 33l8-22h4l-6 19-6 3Zm9-3 6-16 2 5-3 8-5 3Z" fill="currentColor"/>
    </svg><span>DUSKRAIN</span></div>`;
  header.querySelector('.room-brand').append(title);
  header.append(nav);root.append(header);
  find('.panel .title').remove();
  const full=document.createElement('button');
  full.type='button';full.dataset.action='full';full.innerHTML=icon('full');
  full.title='全屏';full.setAttribute('aria-label','全屏');nav.append(full);
  const maps=document.createElement('div');maps.className='sector-grid';
  maps.setAttribute('role','group');maps.setAttribute('aria-label','选择战场');
  for(const id of sectorIds){
    const button=document.createElement('button');
    button.type='button';button.dataset.map=id;
    button.innerHTML='<img alt="" draggable="false" src="./assets/siege-'+id+'.webp"><b>'+sectorName(id)+'</b>'+
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M0 0h24v24Z"/><path d="m11 7 3 3 6-6" fill="none" stroke="#0d1720" stroke-width="2.3"/></svg>';
    maps.append(button);
  }
  const heading=document.createElement('div');
  heading.className='room-heading';
  heading.innerHTML='<b>对战地图</b><small></small>';
  const rules=document.createElement('div');rules.className='rule-grid';
  rules.setAttribute('role','group');rules.setAttribute('aria-label','玩法规则');
  for(const opt of fields.rule.options){
    const button=document.createElement('button');
    button.type='button';button.dataset.rule=opt.value;button.textContent=opt.textContent;
    rules.append(button);
  }
  for(const field of [fields.rule,sector])field.closest('label').hidden=true;
  if(sectorIds.length>2){
    // The native picker works with touch, keyboard and controllers without
    // pushing the character and rules below a long wall of preview cards.
    heading.classList.add('expanded');
    sector.setAttribute('aria-label','对战地图');
    heading.firstChild.replaceWith(sector);
    maps.classList.add('more');
    for(const b of maps.children)b.querySelector('img').loading='lazy';
  }
  panel.insertBefore(heading,controls);
  heading.after(maps,rules,summary);
  const toggles=document.createElement('div');
  toggles.className='room-toggles';toggles.append(fields.classic.closest('label'),fields.sound.closest('label'));
  controls.append(toggles);
  find('.lineage .credits')?.remove();
  find('.lineage h2').textContent='感染后形态';
  for(const button of root.querySelectorAll('[data-strain]')){
    const thumbnail=document.createElement('img');thumbnail.src=portraits[button.dataset.strain];
    thumbnail.draggable=false;thumbnail.alt='';
    button.firstElementChild.replaceWith(thumbnail);
    button.lastElementChild.textContent='✓';
  }
  const helper=find('.about');
  find('.skillcard').append(helper);
  helper.setAttribute('aria-live','off');
  const select=(field,value)=>{
    if(value===field.value)return;
    field.value=value;field.dispatchEvent(new Event('change',{bubbles:true}));
  };
  panel.addEventListener('click',e=>{
    const key=e.target.closest('[data-map],[data-rule]')?.dataset;
    if(key?.map)select(sector,key.map);
    if(key?.rule)select(fields.rule,key.rule);
  });
  let ready=sector.value;
  const prior={};
  function refresh(){
    const map=sector.value,rule=fields.rule.value;
    if(ready!==map){
      prior[ready]=fields.site.value;
      fields.site.replaceChildren(...Object.entries(sites[map]).map(([id,text])=>new Option(text,id)));
      fields.site.value=prior[map]||'plaza';
      ready=map;
    }
    for(const b of maps.children)b.setAttribute('aria-pressed',String(b.dataset.map===map));
    if(maps.classList.contains('more')&&maps.dataset.current!==map){
      maps.dataset.current=map;
      const selected=maps.querySelector('[aria-pressed=true]');
      if(selected)maps.scrollLeft=selected.offsetLeft-maps.offsetLeft;
    }
    for(const b of rules.children)b.setAttribute('aria-pressed',String(b.dataset.rule===rule));
    heading.lastChild.textContent=rule==='roam'?'单人练习 · 不限时':'12 人 · 先赢 7 局';
    root.classList.toggle('roaming-setup',rule==='roam');
    helper.textContent=map==='wind'?'风口可送你上平台，低身能从下方穿过。':
      map==='map26'?'跳上蓝色升降台可飞向高处，蹲下能留在地面。':
      map==='map22'?'山谷重力较低，起跳后提前瞄准落点。':'先起跳，再蹲下收腿，可以登上高箱。';
    const trial=find('.room-trial');
    if(trial){
      trial.hidden=!['hero','evolution'].includes(rule);
      trial.textContent=fields.role.value==='mother'?'试母体':'试英雄';
    }
    const watch=find('.park-watch');
    if(watch)watch.hidden=rule==='roam';
  }
  return {refresh};
}
