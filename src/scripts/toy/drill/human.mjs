import * as T from 'three';
import {unpackBlock} from './station-hull.mjs';
import {sculpt} from './sculpt.mjs';
import {infectedBody} from './specimen.mjs';

export async function loadTemplate(raw){
  if(!raw){
    const res=await fetch(new URL('./sector/humanoid.gz',document.baseURI),{credentials:'omit'});
    if(!res.ok)throw Error('未找到研究站角色');
    raw=await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const {meta,read,finish}=unpackBlock(raw);
  const specimen=meta.specimen==='quarantine-1';
  if(meta.bones.length!==18||meta.layers.length!==(specimen?2:6)||meta.armBones.length!==17||meta.atlas>5000000)throw Error('角色资源版本不兼容');
  for(const layer of meta.layers){
    const {n,count}=layer;
    if(n>64000||count>300000||count%3)throw Error('角色网格损坏');
    layer.data=read(Uint16Array,n*5);layer.skin=read(Uint8Array,n*8);layer.ix=read(Uint16Array,count);
  }
  const sizes=specimen?meta.images:[meta.atlas];
  if(sizes.length!==(specimen?3:1)||sizes.some(n=>!Number.isInteger(n)||n<=0||n>5000000))throw Error('角色材质不完整');
  const images=sizes.map(n=>read(Uint8Array,n));
  if(meta.parts){
    if(meta.parts.length>14||meta.gear.length!==2)throw Error('配件数据异常');
    meta.pieces={};
    for(const part of meta.parts){
      if(part.n>65535||part.count>120000||part.count%3)throw Error('角色配件不完整');
      part.data=read(Uint16Array,part.n*5);part.ix=read(Uint16Array,part.count);
      meta.pieces[part.name]=part;
    }
    for(const n of meta.gear)images.push(read(Uint8Array,n));
  }
  finish();
  meta.textures=[];
  try{
    for(const image of images){
      const src=await createImageBitmap(new Blob([image],{type:specimen&&meta.textures.length<3?'image/jpeg':'image/webp'}),
        {colorSpaceConversion:'none',premultiplyAlpha:'none'});
      const map=new T.Texture(src);
      if(!meta.textures.length||meta.textures.length===3)map.colorSpace=T.SRGBColorSpace;
      map.flipY=false;map.anisotropy=4;map.needsUpdate=true;
      meta.textures.push(map);
    }
  }catch(e){for(const m of meta.textures){m.image.close();m.dispose();}throw e;}
  meta.atlas=meta.textures[0];
  meta.arm=meta.layers.pop();
  return meta;
}
const sat=x=>Math.min(1,Math.max(0,x));
const styles={
  rush:  [1.16,1.04,.039,0xe0decb,0xdddcc7,0xefb35c],
  guard: [1.36,1.22,.026,0xb9c9c8,0xc1d4df,0x9edaff],
  mist:  [1.00, .98,.022,0xc7cdd9,0xabacbe,0x9cf3db],
  howl:  [1.25,1.12,.042,0xf4c9ac,0xdfc4ac,0xff8833],
  spore: [1.07,1.02,.050,0xcac5ab,0xddd5c8,0xff6f36]
};
export function morph(id){
  const [broad,deep,hunch]=styles[id];
  return (x,y,z,material)=>{
    const torso=sat((y-.9)*3.75),head=sat((y-1.49)*9);
    const arm=sat((Math.abs(x)-.19)*6)*sat((y-.89)*10);
    const fingers=sat((-z-.185)*5)*arm;
    const width=1+(broad-1)*Math.max(arm*.76,torso*(1-.7*head));
    const size=1+(deep-1)*Math.max(.79*arm,torso*(1-.63*head));
    if(material===1){
      const cuff=sat((.46-y)*9),px=Math.sign(x)*.186;
      x=px+(x-px)*(1-.55*cuff);z*=1-.54*cuff;
    }
    if(material===3){x*=1.014;z*=1.04;}
    return [x*width,y-.014*arm-.04*fingers,z*size-hunch*head-.047*fingers];
  };
}
export function mutant(template,id){
  if(template.specimen)return infectedBody(template,id);
  const model=sculpt(),shape=morph(id);
  const [,,,tone,cloth,eyes]=styles[id];
  const {bone,append,use,loft,shell,fang}=model;
  for(const [name,parent,x,y,z] of template.bones)bone(name,parent,...shape(x,y,z));
  for(const layer of template.layers){
    if(layer.name==='helmet'&&id!=='guard')continue;
    if(layer.name==='shirt'&&!['guard','mist'].includes(id))continue;
    append(layer,shape,[tone,cloth,0xf6efe1,0x656b71,0xffffff][layer.material]);
  }
  function marker(name){return shape(...template.anchors[name]);}
  for(const d of [-1,1]){
    const side=d>0?'r':'l';
    use('skull');
    const [x,y,z]=marker(side+'-eye');
    shell(0x2f1d16,x,y-.001,z-.014,.018,.013,.019,0,0,0,12);
    shell(eyes,x,y-.001,z-.031,.0052,.0054,.0047,0,0,0,10,1.05);
    use('hand'+d);
    for(let j=1;j<6;j++){
      const [a,b,c]=marker(side+'-finger-'+j+'-4');
      const l=(j===1?.59:j===5?.7:1)*(id==='rush'?1.11:.86);
      fang([0x391814,0xd4c09a],[a,b+.005,c+.005],
        [a+d*.024*l,b-.033*l,c-.068*l],[a-d*.017,b-.121*l,c-.079*l],.014,.7,9,.10);
    }
  }
  equipment(model,id,shape);
  return model.finish();
}
function equipment(model,id,shape){
  const {use,loft,shell,fang,plate,finishAs:mat}=model;
  const [[web,strap,iron,accent],husk]=({
    rush:[[0x453b2d,0x6b5840,0x68665a,0xd79743],0x633629],
    guard:[[0x293542,0x3d505a,0x5a7280,0xcfa962],0x4b3833],
    mist:[[0x2b2c32,0x484850,0x62646c,0xb0afa6],0x413445],
    howl:[[0x442e25,0x634733,0x826454,0xe09048],0x642f24],
    spore:[[0x343632,0x6d6b48,0x555843,0xe4bc60],0x67483a]
  })[id];
  const dark=0x181a1c,chrome=0xb3ac92;
  const strength=styles[id][0],density=styles[id][1];
  const size=y=>1+(strength-1)*sat((y-.92)*3.9)*(1-.55*sat((y-1.49)*9));
  const bulk=y=>1+(density-1)*sat((y-.92)*3.9);
  const rows=(...path)=>path.map(([x,y,z,w,h=w,b=0])=>[...shape(x,y,z),w*size(y),h*bulk(y),b]);
  const flat=(c,x,y,z,w,h,r,...a)=>plate(c,...shape(x,y,z),w*size(y),h,r*bulk(y),...a);
  const tube=(c,...p)=>loft(c,rows(...p),12,.013);
  const knob=(c,x,y,z,r)=>shell(c,...shape(x,y,z),r,r,r*.7,0,0,.03,7);
  const heavy=id==='guard',ghost=id==='mist',venom=id==='spore',roar=id==='howl',fast=id==='rush';
  // Padded gaiters cover the joint between the folded trousers and boot.
  for(const d of [-1,1]){
    use('shin'+d);mat(6);
    tube(dark,[.188*d,.302,0,.087,.09],[.185*d,.327,0,.091,.094],[.18*d,.413,.004,.085,.095],
      [.178*d,.432,.004,.072,.087]);
    for(let i=0;i<2;i++){
      const y=.324+.078*i;
      mat(9);tube(strap,[.184*d,y,.002,.091,.096],[.184*d,y+.024,.002,.093,.098]);
      mat(7);flat(iron,.213*d,y+.013,-.089,.029,.015,.008,0,-d*.34);
      flat(dark,.209*d,y+.013,-.099,.018,.006,.003);
    }
    mat(6);flat(dark,.16*d,.535,-.092,.08,.092,.034,.02,0,0,.52);
    mat(7);flat(iron,.16*d,.535,-.108,.073,.078,.033,.04,0,0,.59);
    flat(web,.16*d,.539,-.139,.055,.045,.006,.04,0,0,.49);
    for(const j of [-1,1])flat(strap,.16*d,.539+j*.015,-.146,.035,.004,.002,0,0,.055*d);
    use('foot'+d);mat(6);
    const toe=d*.221;
    loft(dark,rows([toe+d*.012,.024,-.244,.028,.014],[toe+.009*d,.024,-.227,.056,.02],
      [toe+.003*d,.027,-.158,.066,.024],[toe-.008*d,.026,-.057,.054,.023],
      [toe-.012*d,.025,.043,.055,.022],[toe-.012*d,.024,.075,.042,.021]),14,.025);
    mat(6);
    loft(web,rows([toe+.012*d,.046,-.247,.035,.019],[toe+.009*d,.049,-.233,.053,.031],
      [toe+.002*d,.057,-.184,.061,.042],[toe-.008*d,.062,-.128,.057,.046]),12,.028);
    for(let i=0;i<4;i++){
      const y=.095+.021*i,z=-.146+.022*i;
      tube(dark,[d*.174,y-.007,z+.018,.006],[d*.218,y,z,.006],[d*.25,y-.009,z+.018,.006]);
    }
    use('thigh'+d);mat(9);
    for(const y of [.628,.808])tube(web,[.142*d,y,-.023,.096,.111],[.142*d,y+.032,-.023,.099,.112]);
    flat(web,.205*d,.759,-.077,.071,.09,.035,0,-.68*d,-.05*d);
    flat(strap,.225*d,.805,-.105,.067,.03,.015,0,-.68*d,-.05*d);
    mat(7);flat(dark,.237*d,.773,-.118,.014,.018,.01,0,-.68*d);
    knob(chrome,.239*d,.778,-.13,.006);
  }
  use('base');mat(9);
  loft(web,rows([0,.959,-.013,.191,.136],[0,.986,-.015,.202,.143],[0,1.04,-.016,.194,.141],
    [0,1.085,-.017,.175,.136,.36],[0,1.115,-.02,.154,.13,.56]),24,.02);
  mat(6);loft(dark,rows([0,.986,-.016,.202,.144],[0,1.005,-.016,.206,.15],
    [0,1.045,-.016,.196,.147],[0,1.057,-.016,.191,.141]),24,.01);
  mat(7);
  flat(iron,0,1.026,-.175,.052,.032,.009);flat(dark,0,1.026,-.186,.039,.02,.006);
  flat(chrome,0,1.026,-.193,.021,.011,.004);
  for(const d of [-1,1]){
    mat(9);
    flat(strap,d*.134,1.003,-.132,.058,.067,.036,0,-d*.5,d*.05);
    flat(web,d*.154,1.033,-.16,.061,.028,.016,0,-d*.5,d*.05);
    mat(7);knob(chrome,d*.159,1.026,-.177,.007);
    mat(9);flat(web,d*.18,.996,.033,.045,.072,.055,0,d*.26);
  }
  use('rib');
  mat(9);
  loft(web,rows([0,1.071,-.019,.173,.132,.89],[0,1.14,-.016,.174,.132,.57],[0,1.27,-.024,.178,.13,.06],
    [0,1.371,-.023,.198,.142],[0,1.415,-.024,.194,.137],[0,1.446,-.032,.141,.104]),24,.014);
  mat(7);flat(iron,0,1.287,-.157,.143,.15,.028,-.08,0,0,.34);
  mat(9);flat(web,0,1.289,-.18,.137,.14,.017,-.08,0,0,.34);
  for(let j=0;j<4;j++)flat(strap,0,1.188+.04*j,-.201-.003*j,.131,.012,.005,0,0,0,.34);
  for(const d of [-1,1]){
    mat(6);
    loft(strap,rows([d*.12,1.21,-.174,.031,.011],[d*.126,1.35,-.193,.032,.017],
      [d*.131,1.44,-.148,.031,.017],[d*.137,1.513,-.085,.032,.017],
      [d*.134,1.542,-.032,.033,.017],[d*.133,1.532,.04,.033,.017],
      [d*.121,1.47,.096,.033,.017],[d*.104,1.347,.13,.033,.017],[d*.09,1.207,.115,.031,.015]),8,.018);
    mat(7);flat(iron,.129*d,1.407,-.181,.038,.032,.013,-.38);
    flat(dark,.129*d,1.407,-.195,.029,.022,.007,-.38);
    flat(strap,.129*d,1.405,-.202,.018,.03,.004,-.38);
  }
  for(let j=-1;j<=1;j++){
    const x=.077*j;
    mat(9);flat(strap,x,1.228,-.217,.035,.076,.029,-.06);
    mat(6);flat(web,x,1.262,-.245,.033,.033,.012,-.15);
    mat(7);flat(dark,x,1.238,-.257,.014,.017,.006);knob(iron,x,1.246,-.264,.006);
  }
  mat(7);flat(dark,0,1.366,-.203,.083,.03,.007);
  flat(accent,-.051,1.367,-.213,.016,.018,.002);
  for(let i=0;i<6;i++)flat(i%2?iron:chrome,-.018+i*.016,1.368,-.211,.004,.012,.001,0,0,.25);
  mat(9);flat(web,0,1.295,.116,.147,.179,.042,.03,0,0,.32);
  mat(7);flat(iron,0,1.343,.166,.113,.085,.023,.04,0,0,.37);
  for(let i=0;i<4;i++)flat(dark,0,1.305+.024*i,.19,.084,.006,.002);
  // Deeper, partly fractured wrist guards leave the knuckles readable.
  for(const d of [-1,1]){
    use('arm'+d);mat(6);
    tube(web,[d*.432,1.198,-.103,.062,.056],[d*.459,1.174,-.142,.059,.052],[d*.493,1.144,-.189,.052,.049]);
    mat(7);
    tube(iron,[d*.45,1.187,-.126,.068,.059],[d*.456,1.18,-.135,.067,.059]);
    tube(iron,[d*.481,1.155,-.17,.06,.055],[d*.49,1.146,-.184,.06,.053]);
    use('upper'+d);mat(9);
    tube(strap,[d*.267,1.381,-.022,.056,.061],[d*.3,1.345,-.022,.054,.059]);
  }
  const thorn=(color,r,b,e,rad,flatness=.63,n=8)=>fang(color,shape(...r),shape(...b),shape(...e),rad,flatness,n,.1);
  const ridge=[husk,0xaf8860],bone=[0x71604f,0xe4d7af],horn=[0x211819,0x937651];
  // Silhouette is a gameplay cue. Read it at room distance as well as
  // on the turntable. Avoid using glow as the only distinguishing mark.
  if(fast||roar||venom){
    for(const d of [-1,1]){
      const full=fast?d>0:venom?d<0:true;
      use('upper'+d);mat(8);
      shell([web,husk],...shape(d*.216,1.468,-.017),full?.119:.096,.085,.099,d*-.032,-.008,.13,13);
      for(let j=0;j<5;j++){
        const v=(j-2)/2,x=d*(.252+.022*Math.cos(v*3)),y=1.426+.04*v,z=.073*v;
        const length=(.98-.25*Math.abs(v))*(full?1:.49);
        thorn([husk,0x544039],[d*.232,1.426,z],[x+d*.065,y+.047,z+.016],
          [x+d*.071*length,y+.109*length,z+.066],.033,.69);
      }
      if(full)for(let j=0;j<4;j++){
        const f=j/3,x=d*(.195+.058*f),y=1.507-f*.039,z=.064-f*.116;
        const len=(1-f*.57)*(roar?.99:venom?.54:1.2);
        thorn(horn,[x,y-.023,z],[x+d*.068,y+.107*len,z+.026],
          [x+d*.156*len,y+.168*len,z+.165*len],.045-f*.019,.73,10);
        thorn(ridge,[x+.016*d,y,z-.023],[x+d*.069,y+.084*len,z],
          [x+d*.121*len,y+.136*len,z+.115*len],.018,.58,7);
      }
      for(let j=0;j<3;j++)thorn([husk,0x65322a],[d*.269,1.469,.044-j*.035],[d*(.298+j*.009),1.407,-.01-j*.018],
        [d*(.32+j*.013),1.315-j*.012,-.02-j*.01],.02,.49);
      use('arm'+d);
      for(let j=0;j<3;j++){
        const y=1.211-.026*j,x=(.443+j*.022)*d,z=-.079-.039*j;
        const s=(fast?1.18:.73)*(1-.228*j);
        thorn(horn,[x-.028*d,y-.024,z],[x+d*.069*s,y+.046*s,z+.073*s],[x+d*.134*s,y+.127*s,z+.171*s],.03,.44);
      }
      use('hand'+d);
      for(let j=0;j<3;j++){
        const u=.56+j*.018;
        thorn([husk,0xa88c72],[.504*d,1.138,-.213],[d*u,1.116,-.272],[d*(u+.009),1.054,-.368+j*.033],.015,.59);
      }
    }
  }
  if(fast||roar){
    // A segmented mandibular growth deforms with the jaw instead of
    // sliding up the face as the character cries out.
    use('jaw');mat(8);
    tube(0x271719,[0,1.576,-.14,.028,.037],[0,1.6,-.149,.051,.045],
      [0,1.637,-.143,.064,.058],[0,1.661,-.143,.054,.047]);
    for(const d of [-1,1]){
      thorn(horn,[.057*d,1.679,-.111],[.087*d,1.614,-.178],[d*.028,1.581,-.219],.022);
      for(let j=0;j<4;j++){
        const x=d*(.008+j*.011),y=1.608+j*.003,z=-.197+j*.003;
        thorn(bone,[x,y,z+.007],[x,y+.016,z-.011],[x-d*.004,y+.033+(j===2?.018:0),z-.017],.0067,.88,6);
      }
      use('skull');mat(8);
      thorn(husk,[d*.011,1.68,-.153],[.063*d,1.676,-.17],[d*.077,1.703,-.09],.022);
      for(let j=0;j<4;j++){
        const x=d*(.007+j*.012),y=1.664+j*.002,z=-.197+j*.003;
        thorn([0x8a6447,0xe1cda6],[x,y,z+.016],[x,y-.009,z-.013],[x+d*.003,y-.032-(j===3?.019:0),z-.013],.0085,.75,6);
      }
      thorn([0x432725,0x6e604d],[.007*d,1.73,-.155],[.038*d,1.742,-.174],[.079*d,1.758,-.091],.011);
      if(roar||d>0)for(let j=0;j<4;j++){
        const x=d*(.019+j*.017);
        thorn([husk,0x634230],[x,1.735,-.147+.012*j],[x*1.32,1.779,-.103],[x*1.16,1.841-.018*j,.038],.014);
      }
      use('jaw');
    }
    use('rib');mat(8);
    for(let j=0;j<6;j++){
      const y=1.278+.052*j;
      thorn(horn,[0,y,.129],[0,y+.047,.196],[0,y+.09,.244+j*.016],.026+j*.003);
    }
  }
  if(heavy||venom||ghost){
    use('skull');mat(6);
    tube(dark,[0,1.576,-.125,.04,.048],[0,1.604,-.128,.06,.073],
      [0,1.65,-.132,.067,.081],[0,1.677,-.125,.061,.077],[0,1.697,-.152,.025,.04]);
    for(const d of [-1,1]){
      tube(web,[d*.043,1.64,-.165,.018,.019],[d*.067,1.655,-.119,.016,.016],
        [d*.081,1.678,-.071,.014,.016],[d*.071,1.69,.012,.015,.013]);
      mat(7);
      flat(iron,.041*d,1.653,-.188,.021,.036,.013,0,-d*.67,-d*.16,.38);
      if(!ghost){
        const n=venom?1:.69;
        const seal=(x,z,w,tone)=>tube(tone,[d*x,1.63,z,w*n,w*n],[d*(x+.016),1.625,z-.018,w*n,w*n]);
        seal(.047,-.178,.04,dark);
        seal(.060,-.192,.043,iron);seal(.069,-.203,.039,dark);
        seal(.079,-.214,.043,venom?accent:chrome);
        seal(.086,-.224,.038,dark);seal(.092,-.232,.025,web);
      }
    }
    mat(7);flat(iron,0,1.634,-.204,.039,.045,.017,.056,0,0,.62);
    for(let i=-2;i<=2;i++)flat(dark,0,1.632+i*.011,-.222,.027-.003*Math.abs(i),.003,.003);
    if(heavy||venom){
      for(const d of [-1,1]){
        flat(dark,d*.036,1.718,-.16,.042,.026,.017,.09,-d*.295,0,.38);
        flat(iron,d*.036,1.72,-.177,.041,.023,.009,.09,-d*.295,0,.33);
        flat(0x12191d,d*.036,1.72,-.184,.035,.018,.008,.09,-d*.295,0,.37);
        mat(0);flat(heavy?0x72e6ff:0xe7a341,d*.036,1.718,-.195,.021,.0038,.001,.09,-d*.295,d*.14,.28,1.21);mat(7);
      }
    }
  }
  if(heavy){
    use('skull');mat(7);
    flat(dark,0,1.77,-.174,.052,.017,.021,.27);
    flat(iron,0,1.784,-.191,.028,.02,.015,.27);
    flat(0x152032,0,1.782,-.206,.017,.011,.007,.25);
    for(const d of [-1,1]){
      use('skull');mat(7);
      flat(web,d*.086,1.7,-.052,.022,.047,.046,0,.06*d,0,.46);
      use('upper'+d);
      for(let j=0;j<3;j++){
        const x=(.204+.04*j)*d,y=1.506-.056*j;
        loft(j===1?web:iron,rows([x+d*.015,y-.063,-.023,.099-.011*j,.117-.008*j],
          [x,y+.006,-.025,.109-.012*j,.12-.009*j],[x-.02*d,y+.049,-.027,.094-.013*j,.104-.009*j],
          [x-.037*d,y+.066,-.023,.053,.067]),12,.022);
        flat(j===1?accent:dark,x,y-.012,-.130+.009*j,.052,.009,.017,0,0,-.14*d,.35);
        knob(chrome,x+d*.047,y+.009,-.119+.008*j,.009);
      }
      use('arm'+d);
      loft(iron,rows([d*.38,1.262,-.038,.088,.073],[d*.405,1.252,-.063,.099,.083],
        [d*.45,1.188,-.134,.084,.077],[d*.481,1.159,-.175,.075,.067]),10,.04);
      for(let j=0;j<3;j++){
        const x=(.398+.031*j)*d,y=1.248-.033*j,z=-.061-.041*j,r=.102-j*.011;
        tube(web,[x,y,z,r,r*.86],[x+.011*d,y-.012,z-.013,r,r*.86]);
      }
      use('rib');mat(7);
      flat(iron,d*.076,1.425,-.203,.074,.046,.023,-.23,-d*.091,.09*d,.41);
      flat(dark,d*.076,1.432,-.225,.052,.018,.005,-.23,-d*.091,.09*d);
    }
    mat(6);
    loft(web,rows([0,1.434,-.002,.161,.138],[0,1.50,-.008,.166,.166],
      [0,1.577,-.01,.155,.132],[0,1.602,-.016,.114,.116]),16,.05);
  }
  if(ghost){
    use('skull');mat(9);
    // The back panel hangs behind the respirator. Side strips close the
    // cowl near the collar while leaving the eye line open.
    loft(web,rows([0,1.536,.009,.136,.105],[0,1.629,.023,.117,.101],
      [0,1.771,-.012,.115,.126],[0,1.817,-.049,.106,.122],
      [0,1.856,-.054,.072,.077],[0,1.864,-.057,.03,.037]),16,.025);
    for(const d of [-1,1]){
      tube(strap,[d*.111,1.552,-.051,.059,.114],[d*.09,1.624,-.077,.043,.096],
        [d*.092,1.718,-.09,.028,.079],[d*.078,1.783,-.109,.039,.081],
        [d*.045,1.814,-.11,.055,.097],[0,1.824,-.113,.045,.094]);
      tube(dark,[d*.084,1.628,-.163,.009],[d*.076,1.737,-.167,.009],[d*.064,1.777,-.19,.009],[0,1.785,-.207,.011]);
      use('rib');
      for(let j=0;j<4;j++)thorn([web,strap],[d*(.093+.031*j),1.54-.01*j,.02],
        [d*(.16+.045*j),1.36,.184],[d*(.13+.033*j),.867+.117*j,.219],.075,.4);
      use('skull');
    }
    use('rib');
    for(let i=0;i<3;i++){
      const y=1.442+.056*i;
      tube(i===1?web:strap,[0,y,-.035,.222-i*.027,.192-i*.006],[0,y+.029,-.039,.2-i*.03,.19-i*.006]);
    }
  }
  if(venom||roar){
    mat(8);use('rib');
    for(const d of [-1,1]){
      for(let j=0;j<4;j++){
        const x=(.116+.041*j)*d,y=1.525-.033*j;
        if(venom){
          shell([web,husk],...shape(x,y,.095),.09,.149-j*.017,.112,d*.024,.066,.16,11);
          for(let i=0;i<5;i++){
            const q=i*2.4;
            shell([0x493626,0x918053],...shape(x+.057*Math.sin(q),y+.059*Math.cos(q),.187),
              .025,.033,.035,.006,.014,.11,9);
          }
          thorn(horn,[x,y,.12],[x+d*.04,y+.09,.19],[x+d*.074,y+.246-.027*j,.25],.038);
        }else{
          const len=1-j*.145;
          thorn(horn,[x,y-.035,.08],[x+d*.048,y+.127,.11],[x+.07*d,y+.27*len,.19],.049,.79,12);
        }
      }
    }
  }
  mat(0);
}
