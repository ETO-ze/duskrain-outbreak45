import {infectedArm} from './specimen.mjs';
import {sculpt} from './sculpt.mjs';

// The first-person wrist uses the same UVs as the full body. All fifteen
// phalange joints pivot about landmarks supplied by the mesh, not the lens.
export function talonShape(t,id){
  if(t.specimen)return infectedArm(t,id);
  const m=sculpt(),{bone,use,append,fang,loft,shell,plate,finishAs:mat}=m;
  const [flesh,husk,sleeve,plateTone,tip]=({
    rush:[0xbcb9a2,0x642f26,0x382d21,0x585448,0xdebf91],
    guard:[0xa3b6b7,0x593b36,0x273239,0x455866,0xc1bbb3],
    mist:[0xb7bfd0,0x493342,0x252630,0x434756,0xb7babf],
    howl:[0xddbfaa,0x702a1b,0x332821,0x776050,0xe0bf91],
    spore:[0xc6c5a3,0x643830,0x3c3926,0x544839,0xc5ad76]
  })[id];
  const guard=id==='guard',ghost=id==='mist';
  const rows={};
  for(const [name,parent,x,y,z] of t.armBones){
    bone(name,parent,x,y,z);rows[name]=[x,y,z];
  }
  append(t.arm,(x,y,z)=>[x,y,z],flesh,(x,y,z)=>{
    const tips=Math.min(1,Math.max(0,(-z-.122)*16));
    const mottled=.86+.14*Math.sin(x*271+Math.sin(y*370))*.5+.10*Math.sin(z*283+x*56);
    const veins=.14*Math.max(0,1-Math.abs(Math.sin(z*24+x*115+y*100))/.23);
    return [(.98-.48*tips)*mottled,(1-.72*tips-veins)*mottled,(1-.69*tips-veins)*mottled];
  });
  use('arm');mat(6);
  loft(sleeve,[[0,-.006,.026,.042,.034],[.002,-.012,.046,.046,.041],
    [.003,-.023,.124,.059,.051],[.009,-.045,.215,.073,.061],[.01,-.055,.31,.076,.062],
    [.009,-.061,.53,.077,.067]],18,.026);
  for(let j=0;j<3;j++){
    const z=.032+.034*j,y=-z*.213,r=.046+j*.005;
    mat(j===0?7:9);
    loft(j===0?plateTone:sleeve,[[0,y,z,r,r-.005],[0,y-.003,z+.019,r+.002,r-.004]],16,.011);
  }
  mat(7);plate(plateTone,0,.027,.076,.033,.007,.031,.08);
  plate(0x171d1e,0,.035,.076,.023,.003,.018,.08);
  for(const d of [-1,1])for(let j=0;j<2;j++){
    const z=.078+.059*j;
    if(d>0||guard){
      mat(guard?7:8);fang([husk,plateTone],[d*.027,.009,z],[d*.06,.048,z+.027],
        [d*(guard?.079:.099),.077,z+.113],.027,.66,11,.086);
    }
  }
  use('palm');mat(8);
  const hide=[0x402820,husk];
  for(let j=0;j<4;j++){
    const [x,y,z]=rows['finger'+j];
    fang(hide,[x*.24,.006,.02],[x*.84,.026,-.045],[x,y+.001,z-.002],.009,.55,8,.084);
    fang([0x452923,0x9e715c],[x*.3,.012,.002],[x,.027,-.037],[x+.004,y+.004,z+.008],.0025,.59,6,.09);
  }
  if(guard||ghost){
    mat(7);plate(plateTone,-.005,.024,-.047,.043,.006,.048,.043,0,0,.75);
    for(let i=0;i<3;i++)plate(0x1a2026,-.005,.03,-.028-.015*i,.024,.002,.003);
  }
  for(let j=-1;j<4;j++){
    const thumb=j===-1;
    const [x,y,z]=t.tips[j+1],[u,v,w]=rows['finger'+j];
    const r=thumb?.013:j===3?.0092:.0114;
    use('finger'+j);mat(8);
    if(!thumb)fang(hide,[u,v+.002,w+.008],[u,v+.015,w-.007],
      [u+(j-2)*.002,v+.001,w-.029],r*.74,.51,8,.072);
    use('nail'+j);
    const len=(thumb?.051:j===3?.065:.082)*(id==='rush'?1.2:guard?.79:.96);
    const dx=(thumb?-.02:(j-1.25)*.012);
    const end=[x+dx+(thumb?.022:-.004),y-len*1.03,z-len*.92];
    loft([husk,0x332623],[[x-.003,y+.005,z+.026,r*.81,r*.67],
      [x,y+.006,z+.011,r,r*.84],[x,y+.003,z-.004,r*.81,r*.79]],10,.06);
    mat(8);fang([0x352019,tip],[x,y+.003,z+.012],[x+dx,y-.002,z-len],end,r*1.13,.81,12,.078);
    fang([0x704a34,tip],[x-.002,y+.012,z+.006],[x+dx-.004,y+.008,z-len*.97],
      [end[0],end[1]+.013,end[2]],r*.31,.46,6,.085);
  }
  return m.finish();
}
