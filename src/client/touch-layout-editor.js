import {LAYOUT_KEY,normalizeLayout,parseLayout,layoutRect} from '../shared/touch-layout.js';
import './touch-layout-editor.css';
import {codeImport} from './toy-code-import.js';
const fields=['--pad-x','--pad-y','--pad-width','--pad-height','--pad-alpha'];
export function mountTouchLayout(panel,modal,touch) {
  let saved=normalizeLayout(touch.storage.readJSON(LAYOUT_KEY)),draft,selected,bases=new Map();
  const controls=[...touch.element.querySelectorAll('[data-action],[data-touch-command=room],[data-touch-command=fullscreen],.touch-joystick')];
  const id=e=>e.dataset.layoutId||e.dataset.action||e.dataset.touchCommand||'move';
  function measure(){
    const hidden=touch.element.hidden;touch.element.hidden=false;
    touch.element.classList.add('layout-measure');
    for(const e of controls){
      e.removeAttribute('data-positioned');
      for(const f of fields)e.style.removeProperty(f);
    }
    bases=new Map(controls.map(e=>{const b=e.getBoundingClientRect();return[id(e),{width:b.width,height:b.height,x:(b.x+b.width/2)/innerWidth,y:(b.y+b.height/2)/innerHeight}];}));
    touch.element.classList.remove('layout-measure');
    touch.element.hidden=hidden;
  }
  function defaults(b){return {x:b.x,y:b.y,size:1,opacity:.75};}
  function customOnly(layout){
    const result=normalizeLayout(layout);
    for(const [key,b] of bases){
      const value=result.buttons[key];
      if(value&&Object.entries(defaults(b)).every(([field,v])=>Math.abs(value[field]-v)<1e-5))
        delete result.buttons[key];
    }
    return result;
  }
  function apply(){
    measure();
    // Keep unmodified buttons in a customized flex row on their responsive anchors.
    const rows=new Set(controls.filter(e=>saved.buttons[id(e)]&&
      e.parentElement.matches('.touch-toolbar,.touch-weapons')).map(e=>e.parentElement));
    for(const e of controls){
      const b=saved.buttons[id(e)],base=bases.get(id(e));
      if(!b&&!rows.has(e.parentElement))continue;
      const r=layoutRect(b||defaults(base),base,innerWidth,innerHeight);
      e.dataset.positioned='';
      for(const [i,n] of [r.left,r.top,r.width,r.height].entries())e.style.setProperty(fields[i],n+'px');
      if(b)e.style.setProperty(fields[4],b.opacity);
    }
  }
const editor=document.createElement('div');
  editor.id='touch-layout-editor';
  editor.hidden=true;
  editor.setAttribute('role','dialog');
  editor.setAttribute('aria-modal','true');
  editor.setAttribute('aria-label','自定义触控布局');
  editor.innerHTML=
    '<div class="layout-stage"></div>'+
    '<header><button type="button" data-undo disabled>撤回</button><button type="button" data-reset>默认</button>'+
    '<button type="button" data-code aria-expanded="false">布局码</button>'+
    '<button type="button" data-cancel>取消</button><button type="button" data-save>保存布局</button></header>'+
    '<aside><div class="layout-options"><select data-name aria-label="选择按键"></select>'+
    '<button type="button" data-fold aria-expanded="true">收起</button></div>'+
    '<section data-tune><div data-sliders>'+
    '<label>大小<input aria-label="按键大小" data-size type="range" min="0.65" max="1.5" step="0.05"><output></output></label>'+
    '<label>透明度<input aria-label="按键透明度" data-opacity type="range" min="0.25" max="1" step="0.05"><output></output></label>'+
    '<div class="layout-nudge"><button type="button" data-key="Left" aria-label="向左微调">←</button><button type="button" data-key="Up" aria-label="向上微调">↑</button>'+
    '<button type="button" data-key="Down" aria-label="向下微调">↓</button><button type="button" data-key="Right" aria-label="向右微调">→</button>'+
    '<button type="button" data-center>复位</button></div></div>'+
    '<div data-share hidden><textarea aria-label="布局代码" spellcheck="false" maxlength="16000"></textarea>'+
    '<div class="layout-options"><button type="button" data-copy>选择代码</button><button type="button" data-import>导入代码</button></div></div>'+
    '<p role="status">拖动按键，选择后可微调</p></section></aside>';
  document.body.append(editor);
  const $=s=>editor.querySelector(s),stage=$('.layout-stage'),picker=$('[data-name]');
  const ranges=Object.fromEntries(['size','opacity'].map(k=>[k,$('[data-'+k+']')]));
  const baseLabel='拖动按键，选择后可微调';
  const label=el=>el.getAttribute('aria-label')||el.textContent.trim();
  const controlsById=new Map(controls.map(el=>[id(el),el]));
  const labels={move:'移动',fire:'开火',sideFire:'左开火',primary:'主枪',interact:'拾取',altFire:'开镜',inspect:'检视',utility:'道具'};
  const title=key=>labels[key]||label(controlsById.get(key));
  const stack=[];
  let drag=null,previous=null,layer;
  const notice=(text=baseLabel,warn=false)=>{
    const line=$('p');line.textContent=text;line.classList.toggle('warn',warn);
  };
  function syncControls(){
    picker.value=selected;
    for(const [field,input] of Object.entries(ranges)){
      const v=draft.buttons[selected][field];
      input.value=v;
      const text=Math.round(100*v)+'%';
      input.nextElementSibling.value=text;
      input.setAttribute('aria-valuetext',text);
    }
    $('[data-undo]').disabled=!stack.length;
  }
  function draw(resetNote=true){
    const rects=[];
    for(const node of stage.children){
      const key=node.dataset.id,b=draft.buttons[key],r=layoutRect(b,bases.get(key),innerWidth,innerHeight);
      Object.assign(node.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',opacity:b.opacity});
      node.classList.toggle('selected',selected===key);
      node.setAttribute('aria-pressed',String(selected===key));
      node.classList.remove('overlap');
      rects.push({key,node,x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height});
    }
    let conflict='';
    for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
      const a=rects[i],b=rects[j];
      if(Math.abs(a.x-b.x)<.47*Math.max(a.w,b.w)&&Math.abs(a.y-b.y)<.47*Math.max(a.h,b.h)){
        a.node.classList.add('overlap');b.node.classList.add('overlap');
        if(!conflict||a.key===selected||b.key===selected)conflict=title(a.key)+'和'+title(b.key)+'重叠';
      }
    }
    syncControls();
    if(resetNote)notice(conflict||baseLabel,!!conflict);
  }
  function choose(key){
    if(!draft.buttons[key])return;
    selected=key;previous=null;draw();
  }
  function snap(){return {buttons:customOnly(draft),selected};}
  function remember(before){
    if(!before||JSON.stringify(before.buttons)===JSON.stringify(customOnly(draft)))return;
    stack.push(before);
    if(stack.length>28)stack.shift();
    $('[data-undo]').disabled=false;
  }
  function hydrate(record){
    draft=normalizeLayout(record);
    for(const [key,b] of bases)draft.buttons[key]??=defaults(b);
  }
  $('[data-undo]').onclick=()=>{
    const prior=stack.pop();if(!prior)return;
    hydrate(prior.buttons);choose(prior.selected);
  };
  function reposition(key,x,y){
    const b=draft.buttons[key],base=bases.get(key),r=layoutRect({...b,x,y},base,innerWidth,innerHeight);
    b.x=(r.left+.5*r.width)/innerWidth;
    b.y=(r.top+.5*r.height)/innerHeight;
  }
  function move(dir,step=2){
    const old=snap(),b=draft.buttons[selected];
    const x=dir==='Left'?-step:dir==='Right'?step:0;
    const y=dir==='Up'?-step:dir==='Down'?step:0;
    reposition(selected,b.x+x/innerWidth,b.y+y/innerHeight);remember(old);draw();
  }
  picker.onchange=()=>choose(picker.value);
  for(const btn of editor.querySelectorAll('[data-key]'))btn.onclick=()=>move(btn.dataset.key);
  $('[data-center]').onclick=()=>{
    const old=snap();draft.buttons[selected]=defaults(bases.get(selected));remember(old);draw();
  };
  stage.addEventListener('pointerdown',event=>{
    const node=event.target.closest('[data-id]');
    if(!node||drag||event.button!==0)return;
    event.preventDefault();
    choose(node.dataset.id);
    const r=node.getBoundingClientRect();
    drag={pointer:event.pointerId,key:selected,x:event.clientX,y:event.clientY,old:snap(),cx:r.x+r.width*.5,cy:r.y+r.height*.5};
    node.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove',event=>{
    if(drag?.pointer!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.active&&Math.hypot(dx,dy)<2)return;
    drag.active=true;editor.classList.add('moving');
    reposition(drag.key,(drag.cx+dx)/innerWidth,(drag.cy+dy)/innerHeight);draw();
  });
  function endDrag(event){
    if(!drag||event&&drag.pointer!==event.pointerId)return;
    if(!event||event.type==='pointercancel')hydrate(drag.old.buttons);
    else remember(drag.old);
    drag=null;editor.classList.remove('moving');draw();
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,endDrag);
  stage.addEventListener('click',event=>{
    const key=event.target.closest('[data-id]')?.dataset.id;
    if(key&&event.detail===0)choose(key);
  });
  for(const [field,input] of Object.entries(ranges)){
    input.oninput=()=>{
      if(!selected)return;
      previous??=snap();draft.buttons[selected][field]=Number(input.value);draw();
    };
    input.onchange=input.onblur=()=>{remember(previous);previous=null;};
  }
  const checked=codeImport({input:$('textarea'),button:$('[data-import]'),scene:'touch_layout_code',notice,apply:applyCode});
  function share(show){
    checked.cancel();
    $('[data-share]').hidden=!show;$('[data-sliders]').hidden=show;
    $('[data-code]').setAttribute('aria-expanded',String(show));
    $('[data-code]').textContent=show?'返回调整':'布局码';
    if(show){
      fold(false);$('textarea').value=JSON.stringify(customOnly(draft));
      notice('导入时由 B 站检测布局码');
    }else draw();
  }
  function fold(hide){
    if(hide)checked.cancel();
    $('[data-tune]').hidden=hide;
    $('[data-fold]').textContent=hide?'展开':'收起';
    $('[data-fold]').setAttribute('aria-expanded',String(!hide));
    editor.classList.toggle('folded',hide);
  }
  function close(){
    checked.cancel();
    drag=null;previous=null;editor.classList.remove('moving');editor.hidden=true;
    layer?.classList.remove('dr-layout-active');
    touch.clear();modal.hidden=false;open.focus({preventScroll:true});
  }
  $('[data-save]').onclick=()=>{
    const changes=customOnly(draft);
    if(!touch.storage.setItem(LAYOUT_KEY,JSON.stringify(changes))){
      notice('存储空间不足，可复制布局码备份。',true);return;
    }
    saved=changes;apply();close();
  };
  $('[data-cancel]').onclick=close;
  $('[data-reset]').onclick=()=>{
    const old=snap();hydrate(null);remember(old);share(false);choose(selected);
  };
  $('[data-code]').onclick=()=>share($('[data-share]').hidden);
  $('[data-copy]').onclick=()=>{$('textarea').focus();$('textarea').select();notice('已选中，长按或按 Ctrl+C 复制');};
  function applyCode(text){
    try{
      const imported=parseLayout(text),old=snap();
      // A shared layout is a complete set of overrides. Unlisted slots are stock.
      hydrate(imported);remember(old);share(false);choose(selected);notice('布局已载入，点保存布局生效');
    }catch{notice('布局码无效，已保留当前布局',true);}
  }
  $('[data-fold]').onclick=()=>fold(!$('[data-tune]').hidden);
  editor.addEventListener('keydown',event=>{
    if(event.code==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
    if(event.code==='Tab'){
      const nodes=[...editor.querySelectorAll('button,input,select,textarea')].filter(el=>el.getClientRects().length&&!el.disabled);
      const first=nodes[0],last=nodes.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
      return;
    }
    if(event.target.tagName!=='BUTTON')return;
    const dir=event.key.match(/^Arrow(Left|Right|Up|Down)$/);
    if(dir){event.preventDefault();event.stopPropagation();move(dir[1],event.shiftKey?10:2);}
  });
  const open=document.createElement('button');open.textContent='自定义按键布局';open.type='button';panel.append(open);
  open.onclick=()=>{
    touch.clear();touch.onCancel();apply();
    stack.length=0;hydrate(saved);stage.replaceChildren();picker.replaceChildren();
    for(const el of controls){
      const key=id(el);
      if(key==='sideFire'&&!touch.style.sideFire)continue;
      const node=document.createElement('button');node.dataset.id=key;node.type='button';node.textContent=title(key);
      const glyph=el.querySelector('svg');
      if(glyph)node.prepend(glyph.cloneNode(true));stage.append(node);
      picker.add(new Option(title(key),key));
    }
    // The settings viewport normally leaves the lobby bar exposed. Layout
    // coordinates apply to the full match, so the editor needs that area too.
    try{layer=window.frameElement?.closest('.engine-layer.tools');}catch{layer=null;}
    layer?.classList.add('dr-layout-active');modal.hidden=true;editor.hidden=false;
    fold(false);selected='fire';share(false);choose('fire');$('[data-save]').focus({preventScroll:true});
  };
  window.addEventListener('resize',()=>{
    if(touch.input.pointers.size)touch.clear();
    if(!editor.hidden){endDrag();draft=customOnly(draft);}
    apply();
    if(!editor.hidden){hydrate(draft);draw();}
  });
  panel.addEventListener('input',e=>{if(e.target.id==='touch-size'||e.target.id==='touch-side')apply();});
  apply();
  return {open,apply};
}
