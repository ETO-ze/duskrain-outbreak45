// Toy runs in nested frames. The visible game frame, not the host page or
// the physical display, defines the camera, pointer and overlay coordinates.
export function toyVideo(record={}){
  const source=record?.aspect?record:record?.privateVideo||record||{};
  const aspect=['4:3','16:9'].includes(source.aspect)?source.aspect:'fit';
  return {aspect,display:source.display==='stretch'?'stretch':'bars'};
}

// Mirror the existing input rather than inventing a second setting. The
// original control still owns validation, persistence and touch-mode changes.
export function pauseTouchSetting(doc){
  const source=doc.getElementById('touch-sensitivity');
  const mouse=doc.getElementById('sensitivity')?.closest('label');
  if(!source||!mouse)return;
  const label=doc.createElement('label'),value=doc.createElement('output');
  const slider=source.cloneNode(false);
  slider.id='toy-touch-sensitivity';
  mouse.classList.add('toy-mouse-look');
  label.className='toy-touch-look';
  label.append('触屏灵敏度',value,slider);
  mouse.after(label);
  const refresh=()=>{
    slider.value=source.value;
    value.textContent=Number(source.value).toFixed(2);
  };
  slider.addEventListener('input',()=>{
    source.value=slider.value;
    source.dispatchEvent(new Event('input',{bubbles:true}));
  });
  source.addEventListener('input',refresh);
  refresh();
}

// Keep the weapon within a portrait frame without changing the world
// camera, the aim ray or the centre of an optic.
export function portraitShift(aspect,hip){
  return Math.min(.085,Math.max(0,(1-aspect)*.125))*hip;
}

export function watchViewport(win,resize,cancel){
  const viewport=win.visualViewport,orientation=win.screen?.orientation;
  let last,scheduled=null;
  function refresh(){
    scheduled=null;
    const width=Math.round(viewport?.width||win.innerWidth);
    const height=Math.round(viewport?.height||win.innerHeight);
    if(width<1||height<1)return;
    const key=[width,height,viewport?.offsetLeft,viewport?.offsetTop,win.devicePixelRatio,orientation?.angle].join('/');
    if(key===last)return;
    if(last!==undefined)cancel();
    last=key;
    resize();
  }
  function schedule(){scheduled??=win.requestAnimationFrame(refresh);}
  const listeners=[[win,'resize'],[viewport,'resize'],[viewport,'scroll'],[orientation,'change'],[win,'pageshow']];
  for(const [target,event] of listeners)target?.addEventListener?.(event,schedule);
  refresh();
  return ()=>{
    if(scheduled!==null)win.cancelAnimationFrame(scheduled);
    for(const [target,event] of listeners)target?.removeEventListener?.(event,schedule);
  };
}

// Only change the drawing buffer. A slow frame must never affect the camera,
// input sampling, world simulation, CSS hit areas or the saved quality level.
const steps=[1,.85,.72,.60];
export class FrameBudget{
  constructor(){
    this.target=60;
    this.configure({width:1,height:1},{resolution:'native'});
  }
  configure(buffer,{resolution,quality,mobile}){
    const {width,height}=buffer;
    const key=[width,height,resolution,quality,mobile].join('/');
    if(key!==this.key){
      this.key=key;
      this.level=0;
      this.changes=0;
      this.restoreAt=0;
      this.recoveredAt=-Infinity;
      this.fps=null;
      this.reset();
      const floor=Math.min(1,(mobile?320:400)/Math.min(width,height));
      const ratios=resolution==='auto'?[...new Set(steps.map(n=>Math.max(n,floor)))]:[1];
      this.sizes=ratios.map(scale=>({width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))}));
    }
    return this.sizes[this.level];
  }
  reset(){
    this.last=null;
    this.start=null;
    this.frames=0;
    this.slow=0;
    this.fast=0;
  }
  tick(now,cap,paused){
    if(this.sizes.length<2)return;
    const target=cap>0?Math.min(60,cap):60;
    if(paused||target!==this.target||!Number.isFinite(now)){
      this.target=target;
      this.reset();
      return;
    }
    // Skip boot, resumption, interrupted frames and time spent in other tabs.
    if(this.last===null||now<=this.last||now-this.last>500){
      this.reset();
      this.start=now+1000;
      this.last=now;
      return;
    }
    this.last=now;
    if(now<=this.start)return;
    this.frames++;
    const elapsed=now-this.start;
    if(elapsed<1250)return;
    const speed=this.frames*1000/elapsed;
    this.fps=Math.round(speed);
    this.start=now;
    this.frames=0;
    this.slow=speed<target*.78?this.slow+1:0;
    this.fast=speed>=target*.94?this.fast+1:0;
    if(this.slow>=2&&this.level+1<this.sizes.length){
      // A failed recovery probe should not cause repeated reallocations.
      this.restoreAt=now+(now-this.recoveredAt<7000?30000:6250);
      this.level++;
    }else if(this.fast>=5&&this.level>0&&now>=this.restoreAt){
      this.recoveredAt=now;
      this.level--;
    }else return;
    this.changes++;
    this.reset();
    return this.sizes[this.level];
  }
  status(){
    return {active:this.sizes.length>1,base:this.sizes[0],level:this.level,changes:this.changes,
      target:this.target,sampleFps:this.fps};
  }
}
