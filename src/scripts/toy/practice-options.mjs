// Practice-only controls. Keep the other modes and their saved preferences independent.
export const targetCounts=[1,3,5,7,9,12];
export const targetArcs=[90,180,360];
export function writePractice(params,options){
  if(options.task!=='wall'){
    if(targetCounts.includes(options.count))params.set('count',String(options.count));
    if(targetArcs.includes(options.arc))params.set('arc',String(options.arc));
    if(options.headOnly===true)params.set('headOnly','1');
  }
  if(options.precise===true)params.set('precise','1');
}
export function readPractice(params){
  const wall=params.get('task')==='wall';
  const from=(key,list,fallback)=>list.find(n=>String(n)===params.get(key))??fallback;
  return {count:wall?7:from('count',targetCounts,7),arc:wall?90:from('arc',targetArcs,90),
    headOnly:!wall&&params.get('headOnly')==='1',precise:params.get('precise')==='1'};
}
