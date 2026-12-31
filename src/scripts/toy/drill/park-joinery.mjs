import * as T from 'three';

// A batched skin over the existing solid architecture. Work in the face's
// original UV coordinates for X/Y and actual metres for depth. Every clock
// hand and fan rotates around its own pivot inside one static vertex buffer.
export function joinery(room,wind,clock,anchors){
  const pos=[],rgb=[],rotor=[],axis=[],indices=[];
  const counts={windows:0,clocks:0,impellers:0};
  const pigment=new T.Color();
  let x,y,z,origin,rpm=0;
  function start(p,n,h,v){
    origin=p;x=h;y=v;z=n;rpm=0;
  }
  function vertex(u,v,h){
    const p=origin.clone().addScaledVector(x,u).addScaledVector(y,v).addScaledVector(z,h);
    pos.push(p.x,p.y,p.z);
    rgb.push(pigment.r,pigment.g,pigment.b);
    if(wind){
      rotor.push(origin.x,origin.y,origin.z,rpm);
      axis.push(z.x,z.y,z.z);
    }
  }
  function quad(a,b,c,d,colour,k=1){
    const i=pos.length/3;
    pigment.setHex(colour,T.LinearSRGBColorSpace).multiplyScalar(k);
    vertex(...a);vertex(...b);vertex(...c);vertex(...d);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  function strip(u,v,w,h,depth,colour,light){
    const a=[u-w,v-h,depth],b=[u+w,v-h,depth],c=[u+w,v+h,depth],d=[u-w,v+h,depth];
    quad(a,b,c,d,colour,light);
    quad(a,b,[u+w,v-h,0],[u-w,v-h,0],colour,1.1*light);
    quad(d,c,[u+w,v+h,0],[u-w,v+h,0],colour,.45*light);
    for(const t of [-w,w]){
      quad([u+t,v-h,depth],[u+t,v+h,depth],[u+t,v+h,0],[u+t,v-h,0],colour,.68*light);
    }
  }
  function wheel(r1,r2,h1,h2,n,colour,k=1){
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
      const p=(a,r,h)=>[Math.cos(a)*r,Math.sin(a)*r,h];
      quad(p(a,r1,h1),p(b,r1,h1),p(b,r2,h2),p(a,r2,h2),colour,k*(.85-.21*Math.sin(a+.3)));
    }
  }
  function each(name,u,v,repeat,fn){
    anchors(room.getObjectByName(name),u,v,repeat,(p,n,h,l)=>{
      if(Math.abs(n.y)>.3||h.length()<1||l.length()<1)return;
      start(p,n,h,l);fn();
    });
  }
  function frame(large,half){
    if(y.y>=0)return;
    counts.windows++;
    const s=half?.5:1,w=large?.175:.115;
    const sill=large?.193:.168;
    // Half-page windows use the same physical profile on a larger wall.
    const stone=large?0xc1b9a9:0xa19e97;
    const beam=0x706b63;
    const t=(a,b,d)=>[a*s,b*s,d];
    const light=.86+.09*Math.sin(origin.x+origin.z);
    const base=large?-.021:-.117,height=large?.195:.069;
    const curve=(i,r,d)=>t(Math.sin(i)*r,base-Math.cos(i)*height*(r/w),d);
    for(let j=0;j<12;j++){
      const a=j*Math.PI/12-Math.PI/2,b=a+Math.PI/12;
      quad(curve(a,w,.042),curve(b,w,.042),curve(b,w-.018,.042),curve(a,w-.018,.042),stone,light*(j%3?.95:.8));
      quad(curve(a,w,.042),curve(b,w,.042),curve(b,w,.002),curve(a,w,.002),0xe2e4e7,.85+.18*Math.cos(a));
      quad(curve(a,w-.018,.042),curve(b,w-.018,.042),curve(b,w-.018,0),curve(a,w-.018,0),beam,.7);
    }
    for(const side of [-1,1])strip(s*(w-.009)*side,s*(sill+base)*.5,s*.009,s*(sill-base)*.5,.035,stone,light*.91);
    strip(0,s*sill,s*(w+.013),s*.012,.058,stone,light);
    strip(0,s*(sill-.012),s*(w+.015),s*.006,.06,0xe5edf8,light);
    // Small icicles project downwards from the illuminated ledges.
    if(large||Math.sin(origin.x*.31+origin.z)>.12){
      for(let i=0;i<6;i++){
        const r=Math.sin(i*15.715+origin.x*.48+origin.z)*.5+.5;
        const u=w*(i-2.5)*.31+.012*r,tip=sill+.022+.022*r;
        quad(t(u-.003,sill,.055),t(u+.003,sill,.055),t(u,tip,.057),t(u,tip,.055),0xc3d8e9,.95);
      }
    }
  }
  if(!wind){
    each('c_mdky_q2',.25,.54,.5,()=>frame(false,false));
    each('c_mdky_q0a',.125,.27,.25,()=>frame(false,true));
    each('c_mdky_q4',.25,.52,.5,()=>frame(true,false));
  }else{
    each('c_fd_q17',.499,.599,1,()=>{
      counts.clocks++;
      wheel(.146,.156,.049,.099,48,0xc09754);
      wheel(.156,.178,.099,.078,48,0x88613e);
      wheel(.178,.186,.078,.015,48,0xe5b073);
      const sign=Math.sign(new T.Vector3().crossVectors(x,y).dot(z));
      rpm=sign*2*Math.PI/3600;
      strip(.034,0,.058,.006,.126,0x31261f,1);
      rpm=sign*2*Math.PI/60;
      strip(0,-.057,.004,.077,.149,0x231e20,1);
      rpm=0;wheel(0,.012,.192,.17,16,0xffcc7d);
    });
    function blades(scale,spin){
      counts.impellers++;
      wheel(.289*scale,.303*scale,.017,.044,40,0x775043);
      wheel(.303*scale,.313*scale,.044,0,40,0xd49e6c);
      rpm=spin;
      for(let j=0;j<4;j++){
        const a=Math.PI*(.5*j+.25),cs=Math.cos(a)*scale,sn=Math.sin(a)*scale;
        const pt=(r,w,h)=>[cs*r-sn*w,sn*r+cs*w,h];
        const c=0xb7593f;
        quad(pt(0,-.026,.035),pt(.236,-.061,.031),pt(.236,.056,.09),pt(0,.024,.085),c,.92);
        quad(pt(.236,-.061,.031),pt(.272,-.032,.035),pt(.271,.031,.091),pt(.236,.056,.09),c,.85);
        quad(pt(0,.024,.085),pt(.236,.056,.09),pt(.236,.056,.069),pt(0,.024,.061),0xffb87c,.89);
      }
      wheel(.04*scale,.061*scale,.13,.09,16,0xe3985f);
      wheel(0,.04*scale,.151,.13,16,0x59433d);
      wheel(0,.024*scale,.176,.154,12,0xdbaa6b);
    }
    each('c_fd_q22',.334,.39,1,()=>blades(1,1.74));
    each('c_fd_q22',.714,.742,1,()=>blades(.538,-2.8));
  }
  if(!indices.length)return;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('pigment',new T.Float32BufferAttribute(rgb,3));
  if(wind){
    g.setAttribute('pivot',new T.Float32BufferAttribute(rotor,4));
    g.setAttribute('spinAxis',new T.Float32BufferAttribute(axis,3));
  }
  g.setIndex(indices);
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,defines:wind?{WORKS:1}:{},uniforms:{clock},
    vertexShader:`uniform float clock;attribute vec3 pigment;varying vec3 tint;
      #ifdef WORKS
       attribute vec4 pivot;attribute vec3 spinAxis;
      #endif
      void main(){
        vec3 p=position;
        #ifdef WORKS
         vec3 v=p-pivot.xyz;
         float a=clock*pivot.w,c=cos(a),s=sin(a);
         p=pivot.xyz+v*c+cross(spinAxis,v)*s+spinAxis*dot(spinAxis,v)*(1.-c);
        #endif
        vec4 view=modelViewMatrix*vec4(p,1.);
        tint=mix(pigment,vec3(.26,.37,.51),.21*smoothstep(15.,68.,-view.z));
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:'varying vec3 tint;void main(){gl_FragColor=vec4(tint,1.);}'});
  const mesh=new T.Mesh(g,mat);
  mesh.name=wind?'Instrument housings':'Snow ledges';
  mesh.userData.parts=counts;
  return mesh;
}
