import {mobileDevice} from './device-profile.js';
import {mountSightEditor} from './sight-editor.js';
import { DONK_VIEWMODEL, normalizeViewmodel } from '../shared/cs2-settings.js';
import { viewportSize } from '../shared/video-settings.js';
import { RESOLUTIONS, sceneResolution } from '../shared/render-quality.js';
import { Crosshair } from './crosshair.js';

export function mountSettings({controls,crosshair,getSettings,onSettings,usesFlatMap=()=>false,defaultQuality=()=> 'low',getBuffer,videoDefaults={aspect:'16:9',display:'bars'}}) {
  const modal=document.createElement('div');modal.className='overlay settings-overlay';modal.id='settings-menu';modal.hidden=true;
  modal.innerHTML=`<section class="config-card"><header><div><span class="eyebrow">PERSONAL SETTINGS</span><h2>游戏设置</h2></div><button id="close-settings">完成 ×</button></header><nav class="config-tabs"><button data-tab="video" class="selected">画面</button><button data-tab="mouse">鼠标</button><button data-tab="keys">键盘与按键</button><button data-tab="crosshair">准星</button></nav><div class="config-scroll"><section data-panel="video"><h3>画面与亮度</h3><label class="config-row">屏幕比例<select id="cs-aspect"><option value="fit">适应屏幕 · 推荐</option><option value="16:9">16:9 · 宽屏</option><option value="4:3">4:3 · 经典</option></select></label><label class="config-row">显示模式<select id="cs-display"><option value="bars">保持比例 · 黑边</option><option value="stretch">拉伸至全屏</option></select></label><label class="config-row">画质<select id="cs-quality" aria-label="画质"><option value="low" selected>低画质 · 原始平光</option><option value="high">高画质 · 增强光影</option></select></label><label class="config-row">亮度 <output id="brightness-value"></output><input id="cs-brightness" aria-label="亮度" type="range" min="60" max="160" step="1"></label><div class="video-calibration"></div><p>亮度会同步影响地图、人物和第一人称武器。</p><button id="reset-video">恢复默认画面</button></section><section data-panel="mouse" hidden><h3>鼠标灵敏度</h3><p>使用 CS 的 sensitivity 数值：未开镜时每个鼠标计数转动 0.022° × 灵敏度。DPI 沿用你的鼠标设置。</p><label class="config-row">游戏内灵敏度<input id="cs-sensitivity" type="number" min="0.05" max="20" step="0.01"></label><label class="config-row">开镜灵敏度倍率<input id="cs-zoom-sensitivity" type="number" min="0.05" max="5" step="0.01"></label><small>优先请求浏览器原始鼠标输入。系统加速是否被绕过，取决于浏览器支持。AWP 右键依次切换 40°、10°、不开镜（4:3 水平视野）。</small></section><section data-panel="keys" hidden><div id="keybindings"></div></section><section data-panel="crosshair" hidden><div class="crosshair-preview"><div id="crosshair-preview-reticle"></div><span>实时预览</span></div><h3>准星参数</h3><p id="crosshair-units"></p><div class="crosshair-import"><input id="crosshair-code" aria-label="CS 准星分享代码" placeholder="CS 或 CSGO- 准星代码"><button id="import-crosshair">导入代码</button></div><p id="crosshair-import-status" role="status"></p><div id="crosshair-fields" class="crosshair-fields"></div><button id="reset-crosshair">恢复 donk 准星</button></section></div></section>`;
  document.body.append(modal);
  const select=s=>modal.querySelector(s);
  controls.mountSettings(select('#keybindings'));
  const preview=new Crosshair(select('#crosshair-preview-reticle'),{settings:getSettings().crosshair,getViewport:crosshair.getViewport});
  const viewSection=document.createElement('fieldset');
  viewSection.className='viewmodel-fields';
  viewSection.innerHTML='<legend>持枪视角</legend>';
  const placementFields=[['fov','视野（4:3 水平）',54,68,1],['right','左右偏移',-2.5,2.5,.1],['forward','前后偏移',-2,2,.1],['up','高低偏移',-2,2,.1]];
  function showPlacement() {
    const current=normalizeViewmodel(getSettings().viewmodel);
    for (const [key] of placementFields) viewSection.querySelector('[name="'+key+'"]').value=current[key];
  }
  for (const [key,label,min,max,step] of placementFields) {
    const row=document.createElement('label');row.className='config-row';row.textContent=label;
    const input=document.createElement('input');
    Object.assign(input,{type:'number',name:key,min,max,step});
    input.addEventListener('change',()=>{
      onSettings({viewmodel:normalizeViewmodel({...getSettings().viewmodel,[key]:input.value})});showPlacement();
    });
    row.append(input);viewSection.append(row);
  }
  const resetPlacement=document.createElement('button');resetPlacement.textContent='使用 donk 持枪视角';
  resetPlacement.onclick=()=>{onSettings({viewmodel:{...DONK_VIEWMODEL}});showPlacement();};
  viewSection.append(resetPlacement);select('[data-panel=video]').append(viewSection);showPlacement();
  let returnFocus;
  function close(){sight.flush();modal.hidden=true;controls.clear();returnFocus?.focus();}
  select('#close-settings').onclick=close;
  modal.addEventListener('keydown',e=>{if(e.code==='Escape'&&!e.defaultPrevented){close();e.preventDefault();}});
  modal.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>{
    modal.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('selected',b===button));
    modal.querySelectorAll('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==button.dataset.tab);
    if(button.dataset.tab==='crosshair')preview.refreshLayout();
  });
  for(const [id,key,max] of [['cs-sensitivity','sensitivity',20],['cs-zoom-sensitivity','zoomSensitivity',5]]){
    select('#'+id).value=getSettings()[key];
    select('#'+id).onchange=e=>{const n=Number(e.target.value);if(!Number.isFinite(n)||n<.05||n>max){e.target.value=getSettings()[key];return;}onSettings({[key]:n});};
  }
  const mobile=mobileDevice();
  const qualityRow=select('#cs-quality').closest('label');
  select('[data-panel=video] h3').after(qualityRow);
  const resolutionRow=document.createElement('label');
  resolutionRow.className='config-row resolution-row';
  resolutionRow.innerHTML='<span>分辨率 <output id="cs-render-dimensions" aria-live="polite"></output></span><select id="cs-resolution" aria-label="分辨率"></select>';
  const preset=resolutionRow.querySelector('select');
  const labels={auto:'自动 · 动态分辨率',native:'设备原生',scale:'自定义比例'};
  for(const value of RESOLUTIONS){
    if(mobile&&value==='1440')continue;
    preset.add(new Option(labels[value]||value+'p',value));
  }
  const scaleRow=document.createElement('label');
  scaleRow.className='config-row';
  scaleRow.innerHTML='渲染比例<select id="cs-flat-render-scale" aria-label="渲染比例"><option value="0.5">50%</option><option value="0.75">75%</option><option value="1">100%</option><option value="1.25">125%</option><option value="1.5">150%</option></select>';
  const clarityRow=document.createElement('label');clarityRow.className='config-row';
  clarityRow.innerHTML='手机清晰度<select id="cs-mobile-clarity"><option value="performance">省电</option><option value="clear">清晰 · 推荐</option><option value="sharp">高清</option></select>';
  const qualityHint=document.createElement('p');
  qualityHint.className='quality-hint';
  qualityRow.after(resolutionRow,scaleRow,clarityRow,qualityHint);
  function showDimensions(){
    const current=getSettings();
    const viewport=viewportSize(Math.round(globalThis.visualViewport?.width||innerWidth),
      Math.round(globalThis.visualViewport?.height||innerHeight),current);
    const size=getBuffer?.()||sceneResolution(viewport,{resolution:current.resolution,quality:current.quality,
      dpr:devicePixelRatio,mobile,flat:usesFlatMap(),scale:current.flatRenderScale,clarity:current.mobileClarity});
    select('#cs-render-dimensions').textContent=size.width+' × '+size.height;
  }
  function videoRefresh(){
    const current=getSettings();
    const value=current.resolution||'auto';
    if(value==='1440'&&mobile&&!preset.querySelector('[value="1440"]'))preset.add(new Option('1440p','1440'));
    preset.value=value;
    scaleRow.hidden=value!=='scale';
    clarityRow.hidden=!mobile||usesFlatMap()||value!=='auto'||current.quality!=='high';
    select('#cs-flat-render-scale').value=String(current.flatRenderScale||1);
    select('#cs-mobile-clarity').value=current.mobileClarity||'clear';
    for(const key of ['aspect','display','quality','brightness'])select('#cs-'+key).value=current[key];
    select('#cs-display').closest('label').hidden=current.aspect==='fit';
    select('#brightness-value').textContent=current.brightness+'%';
    qualityHint.textContent=current.quality==='low'?
      '已关闭动态投影和材质反射。仍有卡顿时，可选 540p 或 360p。':
      '增强光影已开启。降低分辨率可减轻显卡负担，界面和准星保持清晰。';
    if(value==='auto')qualityHint.textContent+=' 持续掉帧时自动降低场景分辨率，流畅后恢复。';
    showDimensions();
  }
  for(const key of ['aspect','display','quality','resolution'])select('#cs-'+key).onchange=e=>{
    onSettings({[key]:e.target.value});videoRefresh();
  };
  select('#cs-flat-render-scale').onchange=e=>{onSettings({flatRenderScale:Number(e.target.value)});videoRefresh();};
  select('#cs-mobile-clarity').onchange=e=>{onSettings({mobileClarity:e.target.value});videoRefresh();};
  select('#cs-brightness').oninput=e=>{onSettings({brightness:Number(e.target.value)});videoRefresh();};
  select('#reset-video').onclick=()=>{onSettings({resolution:'auto',flatRenderScale:1,mobileClarity:'clear',quality:'low',brightness:100,...videoDefaults});videoRefresh();};
  if(!getBuffer)window.addEventListener('resize',showDimensions);
  videoRefresh();
  const sight=mountSightEditor({modal,preview,crosshair,getSettings,onSettings});
  return {element:modal,videoRefresh,open(){videoRefresh();sight.open();returnFocus=document.activeElement;controls.clear();modal.hidden=false;preview.refreshLayout();select('#close-settings').focus();},close};
}
