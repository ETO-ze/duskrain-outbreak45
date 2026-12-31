// Run the extracted ZIP in Chromium, route the SDK to a deterministic test double.
// This file is only a local test, never packaged in the Toy.
import {strict as assert} from 'node:assert';
import {join} from 'node:path';
import {launch,harness,tick,sdkUrl,stats} from './harness.mjs';
const [src,out]=process.argv.slice(2);
const browser=await launch();
const code='CSGO-VeUo2-qw76k-xJeKX-izb9a-GVOAK';
const sdk='window.audit=[];window.outcome="reject";window.toy={checkInputSafety:async function(q){'+
'window.audit.push({...q});switch(window.outcome){case "ok":return {status:"ok",passed:true};'+
'case "reject":return {status:"rejected",passed:false};case "limit":throw {code:307044};'+
'case "slow":return new Promise(r=>{window.late=()=>r({status:"ok",passed:true})});'+
'case "unavailable":return {status:"unavailable",passed:true};case "login":throw {type:"not_login"};default:return {status:"ok",passed:false};}}};';
const calls=async m=>m.evaluate(()=>window.audit);
async function run(missing){
 const log={cases:[]},id=missing?'missing':'import';
 const r=await harness(browser,src,join(out,id),{width:920,height:450,touch:true,alter:async(route,u)=>{
  if(u.href!==sdkUrl)return false;
  await route.fulfill({contentType:'text/javascript',body:missing?'window.audit=[];':sdk});return true;
 }});
 try{
  const m=await r.menu(),mode=outcome=>m.evaluate(v=>window.outcome=v,outcome);
  await m.locator('#play').tap();
  const f=await r.waitRoom();await tick(f,.33);
  assert.equal((await stats(f)).targets,11);
  const tap=sel=>f.locator(sel).tap({timeout:5000});
  const panel=key=>tap('#settings-menu [data-tab="'+key+'"]');
  const text=async(sel,msg)=>f.locator(sel).filter({hasText:msg}).waitFor({state:'visible',timeout:7600});
  await tap('.for-siege [data-action=menu]');
  await tap('#game-settings');
  await panel('crosshair');
  const box=f.locator('#crosshair-code'),status='#crosshair-import-status';
  log.inputs=await f.evaluate(()=>[...document.querySelectorAll('input,textarea,[contenteditable="true"]')].filter(e=>e.tagName!=='INPUT'||!['number','range','radio','checkbox','hidden','button'].includes(e.type)).map(e=>e.id||e.getAttribute('aria-label')||e.tagName));
  assert.equal(log.inputs.filter(s=>!['布局代码','crosshair-code'].includes(s)).length,0);
  await box.fill(code);
  assert.equal((await calls(m)).length,0);log.cases.push('no request while typing');
  if(missing){
   await tap('#import-crosshair');await text(status,'检测不可用');
   await tap('#close-settings');await tap('#resume-button');await tick(f,.65);
   log.cases.push('guest gameplay and blocked import without SDK');log.ok=true;return;
  }
  const values=async()=>f.locator('[data-crosshair]').evaluateAll(ns=>ns.map(n=>n.type==='checkbox'?n.checked:n.value));
  const initial=await values();
  for(const [key,message] of [['reject','未通过'],['unavailable','检测不可用'],['limit','操作频繁'],['login','登录 B 站'],['false','检测不可用']]){
    await mode(key);
    await tap('#import-crosshair');await text(status,message);
    assert.deepEqual(await values(),initial);log.cases.push(key);
  }
  assert.equal((await calls(m)).length,5);
  await mode('slow');await box.press('Enter');await text(status,'正在检测');
  await box.press('Enter');assert.equal((await calls(m)).length,6);
  await box.fill('new input');await m.evaluate(()=>window.late());
  assert.deepEqual(await values(),initial);assert.ok(!(await f.locator(status).textContent()).includes('已导入'));
  log.cases.push('cancel on edit and deduplicate Enter');
  await mode('ok');await box.fill(code);await box.press('Enter');await text(status,'准星已导入');
  const sent=await calls(m);
  assert.ok(sent.every(v=>v.scene==='crosshair_code'&&v.text===code));log.cases.push('approved crosshair');
  await panel('touch');
  const openLayout=async()=>{await f.getByRole('button',{name:'自定义按键布局',exact:true}).tap({timeout:4000});await tap('#touch-layout-editor [data-code]');};
  await openLayout();
  const layout=f.locator('#touch-layout-editor textarea'),btn='#touch-layout-editor [data-import]',message='#touch-layout-editor [role=status]';
  const data=JSON.stringify({version:1,buttons:{fire:{x:.63,y:.4,size:.85,opacity:.5}}});
  await layout.fill('测'.repeat(5500));await tap(btn);await text(message,'过长');
  assert.equal((await calls(m)).length,sent.length);log.cases.push('UTF8 limit');
  await layout.fill(data);await mode('reject');await tap(btn);await text(message,'未通过');
  assert.ok(await layout.isVisible());log.cases.push('layout rejected');
  await mode('slow');await tap(btn);await text(message,'正在检测');
  await tap('#touch-layout-editor [data-cancel]');await m.evaluate(()=>window.late());
  await openLayout();assert.notEqual(await layout.inputValue(),data);
  log.cases.push('ignore late result after cancel');
  await layout.fill(data);await mode('ok');await tap(btn);await text(message,'布局已载入');
  await tap('#touch-layout-editor [data-save]');await openLayout();
  assert.equal(JSON.parse(await layout.inputValue()).buttons.fire.size,.85);
  const after=await calls(m);
  assert.ok(after.slice(sent.length).every(q=>q.scene==='touch_layout_code'&&q.text===data));
  log.cases.push('approved layout and save');log.count=after.length;
  await tap('#touch-layout-editor [data-cancel]');await tap('#close-settings');await tap('#resume-button');await tick(f,.8);
  log.ok=true;
 }catch(e){log.failure=e.message.slice(0,320);await r.snap('debug').catch(()=>{});throw e;}
 finally{console.log(id,log.ok,log.cases.length,log.failure||'');await r.close(log);}
}
try{await run(false);await run(true);}finally{await browser.close();}
