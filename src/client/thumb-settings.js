import './thumb-settings.css';

const styles=[
 ['双指','右手跟枪',{stick:'floating',travel:1,dragFire:true,sideFire:false,crouch:'toggle'}],
 ['三指','左键开火',{stick:'floating',travel:.9,dragFire:false,sideFire:true,crouch:'toggle'}],
 ['四指','双侧开火',{stick:'floating',travel:.85,dragFire:true,sideFire:true,crouch:'hold'}]
];
export function mountThumbSettings(panel,touch,editor,sync){
 const head=panel.querySelector('h3'),[intro,help]=panel.querySelectorAll('p');
 const bar=document.createElement('div');
 bar.className='thumb-top';
 bar.innerHTML='<div class="thumb-title"><button type="button" data-undo-style disabled>撤回方案</button></div>'+
  '<div class="thumb-styles" role="group" aria-label="常用操作方案"></div>'+
  '<div class="thumb-open"><span class="thumb-read" role="status"></span></div>';
 const row=bar.querySelector('.thumb-styles'),read=bar.querySelector('.thumb-read');
 const undo=bar.querySelector('[data-undo-style]');
 const buttons=[];
 const patch=values=>{touch.configureStyle(values);editor.apply();sync();};
 let backup=null;
 for(const [name,detail,values] of styles){
  const b=document.createElement('button');
  b.type='button';
  b.innerHTML='<span><b>'+name+'</b><em>'+detail+'</em></span><i aria-hidden="true">✓</i>';
  b.addEventListener('click',()=>{
   if(b.getAttribute('aria-pressed')==='true')return;
   backup={...touch.style};patch(values);
  });
  buttons.push(b);row.append(b);
 }
 undo.onclick=()=>{if(backup){const v=backup;backup=null;patch(v);}};
 panel.prepend(bar);bar.firstElementChild.prepend(head);
 editor.open.className='thumb-layout';
 bar.lastElementChild.append(editor.open);
 const details=document.createElement('details');
 details.className='thumb-help';
 details.innerHTML='<summary>查看移动、检视与投掷操作</summary>';
 details.append(intro,help);
 panel.append(details);
 const ranges=Array.from(panel.querySelectorAll('input[type="range"]'));
 for(const input of ranges){
  const parent=input.closest('label');
  const label=parent.firstChild.textContent.trim();
  input.setAttribute('aria-label',label);
  parent.classList.add('thumb-range');
  const out=parent.querySelector('output');
  if(out){out.setAttribute('for',input.id);parent.append(out);}
 }
 const inputs=panel.querySelectorAll('select');
 for(const select of inputs)select.setAttribute('aria-label',select.parentNode.firstChild.textContent.trim());
 const status=()=>{const s=touch.style;return touch.settings.mode==='off'?'触屏已关闭':
   (s.stick==='floating'?'浮动':'固定')+'摇杆 · '+(s.crouch==='hold'?'按住蹲下':'点按蹲下');};
 return ()=>{
  undo.disabled=!backup;
  for(let i=0;i<buttons.length;i++){
   const active=Object.entries(styles[i][2]).every(([k,v])=>touch.style[k]===v);
   buttons[i].setAttribute('aria-pressed',String(active));
  }
  read.textContent=status();
  for(const el of ranges){
   const f=(+el.value-Number(el.min))/(Number(el.max)-Number(el.min));
   el.style.setProperty('--position',(100*f)+'%');
   el.setAttribute('aria-valuetext',el.parentNode.querySelector('output').textContent);
  }
 };
}
