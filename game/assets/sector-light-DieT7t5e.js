import{Rn as e,_ as t,cr as n,it as r,n as i,st as a}from"./scene-textures-DJZJANe2.js";var o={map7:[35,6196388,12443123,3974597,.006,1.45],map11:[164,15641972,16763505,5078174,.005,1.57],map17:[15,12023419,16762757,5008570,.005,1.32],map22:[-72,5598128,14606335,1583192,.0055,1.34],map23:[110,4223360,9895909,533300,.008,1.49],map26:[-48,9875389,16764539,1927078,.005,1.15],map31:[40,13935476,16764280,2785704,.006,.99],map35:[161,7705777,14743807,4413843,.007,1.15],map37:[-135,9615514,16768910,4287859,.006,1.55],map38:[13,14188634,16748617,4737143,.008,1.07]},s=e=>new t().setHex(e,a);async function c(t,a){let[c,l,u,d,f,p]=o[a],m=await i(t,`ambient.webp`);m.flipY=!1,m.generateMipmaps=!1,m.minFilter=r;let h=c*Math.PI/180,g=new n(Math.sin(h),.98,Math.cos(h)).normalize(),_={ambientMap:{value:m},sun:{value:g},haze:{value:s(l)},beam:{value:s(u)},skyTone:{value:s(d)},density:{value:f},strength:{value:p},fire:{value:0},muzzle:{value:new n},fine:{value:0}};function v(t){return new e({uniforms:{..._,cube:{value:t}},side:1,depthTest:!1,depthWrite:!1,defines:t?{PANORAMA:1}:{},vertexShader:`varying vec3 ray;
        void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,fragmentShader:`varying vec3 ray;uniform samplerCube cube;uniform vec3 sun,haze,beam,skyTone;
        void main(){
          vec3 d=normalize(ray);
          vec3 clear=mix(haze,skyTone,smoothstep(-.04,.68,d.y));
          vec3 c=clear;
          #ifdef PANORAMA
            vec3 src=textureCube(cube,vec3(-d.z,d.y,-d.x)).rgb;
            float l=dot(src,vec3(.22,.68,.10));
            c=mix(clear*(.58+.72*sqrt(l)),pow(max(vec3(.001),src),vec3(.45)),.23);
            c=mix(haze,c,smoothstep(-.04,.105,d.y)*.84+.16);
            float v=max(0.,dot(d,sun));
            c+=beam*(.26*pow(v,14.)+.32*pow(v,180.)+.7*smoothstep(.9995,.99981,v));
          #endif
          gl_FragColor=vec4(c,1.);
        }`})}function y(t,n,r){let i=/metal|_m[0-9]|_lg|_dd|_tsw|_lt|_q1[34]|_qz|_t1/.test(t.name),a=/sysl_(q16|t1|q1[02]|zx)|sh_(q3|gz|gd|wj|ga|qd)|_zz2|_hb/.test(t.name);return new e({side:2,vertexColors:!!t.geometry.attributes.color,uniforms:{..._,albedo:{value:n},lm:{value:r},metal:{value:i?1:.18},glow:{value:a?.44:0}},vertexShader:`attribute vec2 uv1;
        varying vec2 st,bake;varying vec3 p,n,vertexLight;
        void main(){
          st=uv;bake=uv1;p=(modelMatrix*vec4(position,1.)).xyz;
          n=normalize(mat3(modelMatrix)*normal);vertexLight=vec3(1.);
          #ifdef USE_COLOR
            vertexLight=color;
          #endif
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,fragmentShader:`uniform sampler2D albedo,ambientMap,lm;
        uniform vec3 haze,beam,skyTone,sun,muzzle;
        uniform float density,strength,fine,metal,fire,glow;
        varying vec2 st,bake;varying vec3 p,n,vertexLight;
        float lum(vec3 c){return dot(c,vec3(.24,.66,.10));}
        void main(){
          vec3 ink=texture2D(albedo,st).rgb;
          vec3 baked=texture2D(lm,bake).rgb;
          vec3 ao=texture2D(ambientMap,bake).rgb;
          #ifdef USE_COLOR
            baked=max(vec3(.26),vertexLight*.95);ao=vec3(.82,.08,.5);
          #endif
          vec3 v=cameraPosition-p;
          float d=length(v);v/=max(d,.001);
          vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
          float h=lum(ink);
          vec3 dx=dFdx(p),dy=dFdy(p);
          vec3 r1=cross(dy,N),r2=cross(N,dx);
          float det=dot(dx,r1);
          vec3 dp=sign(det)*(dFdx(h)*r1+dFdy(h)*r2)/max(abs(det),.000001);
          N=normalize(N-clamp(dp,vec3(-9.),vec3(9.))*.029*fine*(1.-smoothstep(11.,35.,d)));
          float facing=max(0.,dot(N,v));
          vec3 diffuse=clamp(baked*strength,vec3(.13),vec3(1.4));
          diffuse=mix(diffuse,vec3(lum(diffuse)),.13);
          vec3 sky=mix(vec3(.065),skyTone*.17,.42+.45*N.y);
          vec3 local=diffuse*(.40+.55*ao.r)+sky*.97+beam*ao.g*.38;
          float spec=pow(max(0.,dot(N,normalize(sun+v))),mix(15.,58.,metal));
          vec3 c=ink*local;
          c+=fine*(beam*spec*ao.g*(.055+.24*metal)+skyTone*metal*.075*pow(1.-facing,3.7)*ao.r);
          c+=glow*ink*smoothstep(.5,.79,max(ink.g,ink.b));
          vec3 delta=muzzle-p;float range=length(delta);
          c+=vec3(1.,.59,.23)*min(.44,fire*.13)*max(dot(N,delta/max(.01,range)),0.)*max(0.,1.-.24*range);
          c=mix(vec3(lum(c)),c,1.12);
          c=max(vec3(.032),c*1.145-.047);
          c=mix(c,haze,clamp(1.-exp(-max(0.,d-5.)*density),0.,.5));
          c=min(c,vec3(.83))+.17*(1.-exp(-max(c-.83,vec3(0.))/.17));
          gl_FragColor=vec4(c,1.);
        }`})}return{sun:g,sky:v,material:y,setQuality(e){_.fine.value=+(e===`high`)},flash(e,t){_.fire.value=t,_.muzzle.value.copy(e)},dispose(){m.dispose()}}}export{c as sectorLight};