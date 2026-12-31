import {DEFAULT_CROSSHAIR,normalizeCrosshair,decodeCrosshairCode} from '../shared/cs2-settings.js';
import {crosshairGeometry} from './crosshair.js';
import './sight-editor.css';
import {codeImport} from './toy-code-import.js';

// The slider is the useful hand-travel interval. An adjacent number field
// retains the whole code format, including imported out-of-band values.
const scales={
  size:['长度',0,12,.1,0,255],
  thickness:['粗细',0,7,.1,0,32],
  gap:['间距',-8,12,.1,-3840,3840],
  alpha:['不透明度',0,255,1],
  outlineThickness:['描边粗细',0,3,.5],
  red:['红',0,255,1],green:['绿',0,255,1],blue:['蓝',0,255,1],
  referenceHeight:['基准高度',480,2160,10,240,16384]
};
const switches={dot:'中心点',outline:'描边',tStyle:'T 字形',followRecoil:'跟随后坐力'};
const swatches=[['薄荷绿',0,255,144],['青色',0,236,255],['柠檬黄',255,240,35],['白色',255,255,255],['玫红',255,67,144],['橙红',255,87,39]];
const forms=[
 ['短十字','M12 3v5m0 8v5M3 12h5m8 0h5',{size:4,thickness:1.5,gap:2}],
 ['实心点','M10 12h4',{size:0,thickness:4,gap:0,dot:true,outline:true,outlineThickness:1}],
 ['开口 T','M12 15v7M2 12h6m8 0h6',{size:6,thickness:2,gap:2,tStyle:true}],
 ['长十字','M12 1v9m0 4v9M1 12h9m4 0h9',{size:8,thickness:2,gap:1,outline:true,outlineThickness:1}]
];
export function sliderBounds(key,state){
 const [,a,b,step,lo=a,hi=b]=scales[key],pixel=state.units==='pixels';
 const floor=!pixel&&key==='gap'?-12.8:lo;
 const ceiling=!pixel&&key==='gap'?12.7:!pixel&&(key==='size'||key==='thickness')?25.5:hi;
 const value=Math.max(floor,Math.min(ceiling,state[key]));
 return {low:Math.max(floor,Math.min(a,Math.floor(value/step)*step)),
  high:Math.min(ceiling,Math.max(b,Math.ceil(value/step)*step)),step,floor,ceiling};
}
export function mountSightEditor({modal,preview,crosshair,getSettings,onSettings}){
 const select=q=>modal.querySelector(q),panel=select('[data-panel="crosshair"]');
 panel.classList.add('sight-panel');
 const stage=select('.crosshair-preview'),units=select('#crosshair-units'),fields=select('#crosshair-fields');
 const code=select('#crosshair-code'),importer=select('.crosshair-import'),status=select('#crosshair-import-status');
 const reset=select('#reset-crosshair'),title=panel.querySelector('h3');
 const make=(t,name,parent)=>{const node=document.createElement(t);node.className=name;parent?.append(node);return node;};
 const button=(name,parent,label)=>{
  const b=make('button',name,parent);b.type='button';b.setAttribute('aria-label',label);b.title=label;return b;
 };
 const left=make('div','sight-left',panel),right=make('div','sight-right',panel);
 left.append(stage);
 const zoom=button('sight-zoom',stage,'切换准星预览倍率');
 const scale=(on)=>{
   select('#crosshair-preview-reticle').style.transform='scale('+(on?4:1)+')';
   zoom.setAttribute('aria-pressed',String(on));zoom.textContent=on?'4× 放大':'1× 原大';
 };
 scale(window.matchMedia('(pointer:coarse),(max-height:510px)').matches);
 zoom.onclick=()=>scale(zoom.getAttribute('aria-pressed')!=='true');
 const presets=make('div','sight-forms',left);
 const history=[],sliders=new Map(),checks=new Map(),colors=[];
 let model=normalizeCrosshair(getSettings().crosshair),draft=null;
 const chip=make('i','sight-sample',stage);chip.setAttribute('aria-hidden','true');
 const warning=make('small','sight-warn',stage);
 const actions=make('div','sight-actions');
 const undo=button('sight-undo',actions,'撤回上一步');undo.textContent='撤回';
 reset.textContent='恢复 donk';actions.append(reset);
 const legend=make('div','sight-title',right);legend.append(title,actions);title.textContent='准星';
 right.append(fields);
 function emit(next,key){
  if(['red','green','blue'].includes(key)){
   const [red,green,blue]=crosshairGeometry(model).color;
   next={red,green,blue,...next,color:5};
  }
  if(key==='alpha')next.useAlpha=true;
  if(key==='outlineThickness')next.outline=next.outlineThickness>0;
  if(key==='outline'&&next.outline&&model.outlineThickness===0)next.outlineThickness=1;
  return normalizeCrosshair({...model,...next});
 }
 function previewValue(v){
  preview.configure(v,{replace:true});preview.update({alive:true});
  const geom=crosshairGeometry(v,preview.layout);
  const rgb=geom.color.join(',');
  chip.style.backgroundColor='rgb('+rgb+')';
  for(const [b,c]of colors)b.setAttribute('aria-pressed',String(rgb===c));
  warning.hidden=!!(geom.rects.length&&(geom.opacity||geom.outline&&geom.outlineOpacity));
  warning.textContent=warning.hidden?'':'当前准星不可见';
 }
 function fill(node,x){
  const r=(x-Number(node.min))/(Number(node.max)-Number(node.min));
  node.style.setProperty('--pct',Math.max(0,Math.min(100,r*100))+'%');
 }
 function paint(){
  const rgb=crosshairGeometry(model).color;
  for(const [key,{row,slider,num}]of sliders){
   row.hidden=key==='referenceHeight'&&model.units!=='pixels';
   if(row.hidden)continue;
   const x=({red:rgb[0],green:rgb[1],blue:rgb[2],alpha:model.useAlpha?model.alpha:255})[key]??model[key];
   const {low,high,step,floor,ceiling}=sliderBounds(key,model);
   Object.assign(slider,{min:low,max:high,step,value:x});
   Object.assign(num,{min:floor,max:ceiling,step:key==='referenceHeight'?1:step,value:x});
   fill(slider,x);
  }
  for(const [k,el]of checks)el.checked=model[k];
  units.textContent=model.units==='pixels'?'按 '+model.referenceHeight+' 像素高度缩放，可点数值精调。':'采用 CS:GO 旧版单位，可点数值精调。';
  previewValue(model);undo.disabled=!history.length;
 }
 function commit(next,remember=true){
  checked.cancel();
  draft=null;status.textContent='';
  if(remember&&JSON.stringify(model)!==JSON.stringify(next)){
   history.push(model);if(history.length>30)history.shift();
  }
  model=next;onSettings({crosshair:next});crosshair.configure?.(next,{replace:true});paint();
 }
 function flush(){checked.cancel();if(draft)commit(draft);}
 for(const [name,shape,params] of forms){
  const b=button('sight-preset',presets,name);
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="'+(name==='实心点'?4:2)+'" stroke="currentColor" d="'+shape+'"/></svg><span>'+name+'</span>';
  b.onclick=()=>{
   const {red,green,blue}=model;
   commit(normalizeCrosshair({...DEFAULT_CROSSHAIR,red,green,blue,color:model.color,followRecoil:model.followRecoil,
    dot:false,outline:false,tStyle:false,alpha:255,useAlpha:true,...params}));
  };
 }
 function field(key){
  const [name]=scales[key];
  const row=make('div','sight-line config-row',fields);
  const label=make('label','sight-label',row);label.textContent=name;
  const slider=make('input','sight-track',row);
  Object.assign(slider,{type:'range',id:'sight-'+key});
  slider.dataset.adjust=key;label.htmlFor=slider.id;slider.setAttribute('aria-label','准星'+name);
  const num=make('input','sight-number',row);
  Object.assign(num,{type:'number',inputMode:key==='gap'?'text':scales[key][3]<1?'decimal':'numeric',autocomplete:'off'});
  num.setAttribute('aria-label',name+'数值');num.dataset.crosshair=key;
  sliders.set(key,{row,slider,num});
  slider.oninput=()=>{
   checked.cancel();
   const x=slider.valueAsNumber;
   draft=emit({[key]:x},key);num.value=x;fill(slider,x);previewValue(draft);
   if(key==='outlineThickness')checks.get('outline').checked=draft.outline;
  };
  slider.onchange=flush;
  slider.onblur=flush;
  slider.addEventListener('pointercancel',()=>{draft=null;paint();});
  num.onchange=()=>{
   if(!Number.isFinite(num.valueAsNumber)){paint();return;}
   commit(emit({[key]:num.valueAsNumber},key));
  };
  num.onkeydown=e=>{
   if(e.key==='Enter'){e.preventDefault();num.blur();}
   if(e.key==='Escape'){e.stopPropagation();e.preventDefault();paint();num.blur();}
  };
 }
 for(const key of ['size','thickness','gap','alpha'])field(key);
 const toggles=make('div','sight-checks',fields);
 for(const [k,name]of Object.entries(switches)){
  const row=make('label','sight-toggle',toggles),box=make('input','',row);
  box.type='checkbox';box.dataset.crosshair=k;box.setAttribute('aria-label',name);
  checks.set(k,box);box.onchange=()=>commit(emit({[k]:box.checked},k));row.append(name);
 }
 field('outlineThickness');
 const palette=make('div','sight-palette',fields);
 palette.setAttribute('role','group');palette.setAttribute('aria-label','准星颜色');
 for(const [name,red,green,blue]of swatches){
  const b=button('sight-hue',palette,name),c=[red,green,blue].join(',');
  b.style.setProperty('--swatch','rgb('+c+')');colors.push([b,c]);
  b.onclick=()=>commit(emit({red,green,blue,color:5,useAlpha:true,alpha:model.useAlpha&&model.alpha?model.alpha:255}));
 }
 for(const key of ['red','green','blue','referenceHeight'])field(key);
 code.maxLength=160;code.spellcheck=false;code.autocomplete='off';
 right.append(units,importer,status);
 undo.onclick=()=>{if(history.length)commit(history.pop(),false);};
 reset.onclick=()=>{commit(normalizeCrosshair(DEFAULT_CROSSHAIR));status.textContent='已恢复 donk 准星。';};
 const checked=codeImport({input:code,button:select('#import-crosshair'),scene:'crosshair_code',
  notice:text=>{status.textContent=text;},apply:applyCode});
 code.title='提交时由 B 站检测准星代码';
 function applyCode(text){
  try{
   const decoded=decodeCrosshairCode(text);
   commit(normalizeCrosshair(text.startsWith('CSGO-')?{...decoded,units:'legacy'}:decoded));
   status.textContent='准星已导入。';
  }catch(e){status.textContent=e.message?.includes('静态')?e.message:'代码无效，请检查是否复制完整。';}
 }
 code.onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(!e.repeat)checked.submit();}
 };
 modal.addEventListener('click',e=>{if(e.target.closest('[data-tab],#close-settings'))flush();},true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
 window.addEventListener('pagehide',flush);
 if(window.ResizeObserver)new ResizeObserver(()=>{if(stage.clientWidth)preview.refreshLayout();}).observe(stage);
 paint();
 return {flush,open(){model=normalizeCrosshair(getSettings().crosshair);paint();}};
}
