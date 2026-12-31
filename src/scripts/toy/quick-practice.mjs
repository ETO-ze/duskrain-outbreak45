// A failed map download can be abandoned in favour of one self-contained
// practice match. Only the new game document uses this equipment profile.
export function quickPractice(location){
  if(!location)return false;
  const url=new URL(location.href);
  return url.pathname.endsWith('/private.html')&&url.searchParams.get('engine')==='1'&&
    url.searchParams.get('map')==='de_dust2'&&url.searchParams.get('practice')==='starter';
}
// Keep the temporary storage isolated even if the lobby later supplies
// confirmed visual choices. No account keys are copied into the address.
export function temporaryOutfit(location){
  if(!location?.href)return false;
  const url=new URL(location.href);
  return quickPractice(location)||url.pathname.endsWith('/private.html')&&
    url.searchParams.get('engine')==='1'&&url.searchParams.get('outfit')==='temporary';
}
export function launchOutfit(frame,ready){
  if(ready||frame.kind!=='match'||frame.starter)return frame;
  const url=new URL(frame.src);
  url.searchParams.set('outfit','temporary');
  return {...frame,src:url.href,title:frame.title+' · 先用默认装备开局'};
}
const equipment=new Set(['dust2.agents.v1','dust2.gloves.v1','dust2.weapon-loadout.v1',
  'dust2.music-kit','dust2.skins.v1','dust2.gear-presets.v1']);
function perMatch(name){
  const key=name.replace(/\.backup$/,'');
  return equipment.has(key)||/^duskrain\.toy\.supply\..+\.(skins|presets)$/.test(key);
}
export function practiceStorage(storage,location){
  if(!storage||!temporaryOutfit(location))return storage;
  const changes=new Map();
  return {
    getItem:key=>perMatch(key)?changes.get(key)??null:storage.getItem(key),
    setItem(key,value){
      if(perMatch(key))changes.set(key,String(value));else storage.setItem(key,value);
    },
    removeItem(key){
      if(perMatch(key))changes.delete(key);else storage.removeItem(key);
    }
  };
}
export function quickButton(notify){
  if(quickPractice(globalThis.location))return null;
  const button=document.createElement('button');
  button.type='button';
  button.className='toy-start-local';
  button.textContent=new URL(location.href).searchParams.get('map')==='de_dust2'?'先用默认装备':'先玩内置沙城';
  button.title='本局临时使用默认装备，保留你的搭配';
  button.addEventListener('click',()=>notify('toy-start-local'));
  return button;
}
