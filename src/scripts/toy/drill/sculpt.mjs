// A loft in bind space. One indexed surface for the entire body, including
// chitin, teeth and luminous lines. All instances of a form share this buffer.
import * as T from 'three';
const V=T.Vector3, tau=2*Math.PI;
// Wrap noise at every octave. This 128 KiB data tile carries both the
// albedo variation of the rind and its height field, and stays on the rig
// when limbs bend. No external textures and no per-spawn canvas are needed.
function patina(){
  const n=256,pixels=new Uint8Array(n*n*2);
  function hash(x,y){
    let h=Math.imul(x,19412737)^Math.imul(y,82922107)^916731;
    h=Math.imul(h^(h>>>14),0x85ebca6b);
    return ((h^(h>>>13))>>>0)/4294967296;
  }
  function noise(u,v,k){
    const x=u*k,y=v*k;
    const i=Math.floor(x),j=Math.floor(y),a=i&(k-1),b=j&(k-1),c=(i+1)&(k-1),d=(j+1)&(k-1);
    let t=x-i,q=y-j;t=t*t*(3-2*t);q=q*q*(3-2*q);
    return (hash(a,b)*(1-t)+hash(c,b)*t)*(1-q)+(hash(a,d)*(1-t)+hash(c,d)*t)*q;
  }
  for(let i=0;i<n*n;i++){
    const u=i%n/n,v=Math.floor(i/n)/n,x=u+.112*noise(u,v,4),y=v+.113*noise(u,v,8);
    const grain=noise(x,y,128)-.5,low=noise(x,y,8),pore=noise(x,y,64);
    const veins=Math.abs(.55*low+.29*noise(x,y,16)+.16*noise(x,y,32)-.5);
    const scar=Math.max(0,1-veins*31);
    const grainLine=.5+.5*Math.sin((x*11+y*4+low*.82)*Math.PI*2);
    const shade=Math.min(1,Math.max(.035,.19+.39*low+.18*grainLine+.22*pore+.2*grain-.32*scar));
    pixels[i*2]=255*shade;
    pixels[i*2+1]=255*Math.max(0,Math.min(1,.55+.28*low+.18*pore-.42*scar+grain*.2));
  }
  const map=new T.DataTexture(pixels,n,n,T.RGFormat);
  map.generateMipmaps=true;
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

// Short-range occlusion baked once on assembly. Sample other plates in
// the outward hemisphere so abutting shells don't read as one flat colour.
function shadeCreases(g,groups){
  const {position:p,normal:n,color:c,heat:h}=g.attributes;
  const grid=new Uint16Array(48*63*48);
  const offset=(x,y,z)=>x+48*(z+48*y);
  for(let i=0;i<p.count;i++){
    const x=Math.floor(p.getX(i)*27+24),y=Math.floor(p.getY(i)*27+1),z=Math.floor(p.getZ(i)*27+24);
    grid[offset(x,y,z)]=groups[i];
  }
  for(let i=0;i<p.count;i++){
    if(h.getX(i)>0)continue;
    const x=Math.floor(p.getX(i)*27+24+n.getX(i)*1.46);
    const y=Math.floor(p.getY(i)*27+1+n.getY(i)*1.46);
    const z=Math.floor(p.getZ(i)*27+24+n.getZ(i)*1.46);
    let cover=0;
    for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
      const cell=grid[offset(x+dx,y+dy,z+dz)];
      if(cell&&cell!==groups[i])cover++;
    }
    const shade=Math.pow(.914,Math.min(19,cover))*(.92+.077*n.getY(i));
    c.setXYZ(i,c.getX(i)*shade,c.getY(i)*shade,c.getZ(i)*shade);
  }
}

export const skinTile=patina;
export function sculpt(){
  const points=[],indices=[],colors=[],joints=[],weights=[],heat=[],bones=[],origins={};
  const delta=new V(),side=new V(),depth=new V(),tangent=new V(),c=new T.Color(),e=new T.Color();
  const groups=[];
  let joint=0,previous=0,patch=0;
  function bone(name,parent,x,y,z){
    const id=bones.length;
    origins[name]=id;
    bones.push({name,parent:origins[parent]??-1,x,y,z});
    return use(name);
  }
  function use(name){
    joint=origins[name];previous=bones[joint].parent;
  }
  // Each row is [x,y,z,side radius,depth radius,optional parent influence].
  // Parallel transport of the side vector avoids twists on hooked claws.
  function loft(tone,rows,n=9,facets=0,light=0){
    patch++;const base=points.length/3;
    const blend=Array.isArray(tone);
    c.set(blend?tone[0]:tone);e.set(blend?tone[1]:tone);
    for(let i=0;i<rows.length;i++){
      const [x,y,z,w,h=w,parentWeight=0]=rows[i],t=i/(rows.length-1);
      const p=rows[Math.max(0,i-1)],q=rows[Math.min(i+1,rows.length-1)];
      tangent.set(q[0]-p[0],q[1]-p[1],q[2]-p[2]).normalize();
      if(!i||Math.abs(tangent.dot(side))>.99){
        if(Math.abs(tangent.x)>.86)side.set(0,1,0);else side.set(1,0,0);
      }
      depth.crossVectors(tangent,side).normalize();
      side.crossVectors(depth,tangent).normalize();
      for(let j=0;j<n;j++){
        const a=j*tau/n, ridge=1+(j%2?-.5:.5)*facets;
        delta.copy(side).multiplyScalar(Math.cos(a)*w*ridge)
          .addScaledVector(depth,Math.sin(a)*h*ridge);
        points.push(x+delta.x,y+delta.y,z+delta.z);
        const grain=.039*Math.sin(x*137+y*85+delta.z*164+z*25+j*6.9);
        const k=light?1:(.72+.3*Math.sin(Math.PI*t*.84)+grain)*(1+facets*(j%2?-.64:.56));
        colors.push((c.r*(1-t)+e.r*t)*k,(c.g*(1-t)+e.g*t)*k,(c.b*(1-t)+e.b*t)*k);
        heat.push(light);groups.push(patch);materials.push(finishCode);
        joints.push(joint,previous<0?0:previous,0,0);
        weights.push(1-parentWeight,parentWeight,0,0);
        if(i){
          const u=base+(i-1)*n+j,v=base+(i-1)*n+(j+1)%n;
          indices.push(u,v,u+n,v,v+n,u+n);
        }
      }
    }
    const end=base+(rows.length-1)*n;
    for(let j=1;j<n-1;j++)indices.push(base,base+j+1,base+j,end,end+j,end+j+1);
  }
  function shell(tone,x,y,z,w,h,r,tilt=0,lean=0,facets=.09,n=10,light=0){
    const rows=[];
    for(let i=0;i<=6;i++){
      const ang=(i/6-.5)*Math.PI,s=Math.sin(ang),f=Math.max(.023,Math.cos(ang));
      rows.push([x+s*tilt,y+s*h,z+s*lean,w*f,r*f]);
    }
    loft(tone,rows,n,facets,light);
  }
  // Tapered, curved blades. Angles may be different at the root and tip.
  function fang(tone,root,bend,tip,r,tall=.78,n=8,facets=.16,light=0){
    const rows=[];
    for(let i=0;i<6;i++){
      const u=i/5,a=(1-u)**2,b=2*u*(1-u),d=u*u;
      const rad=r*(i===0?.8:i===1?1:Math.max(.014,(1-u)**.85));
      rows.push([a*root[0]+b*bend[0]+d*tip[0],a*root[1]+b*bend[1]+d*tip[1],
        a*root[2]+b*bend[2]+d*tip[2],rad,rad*tall]);
    }
    loft(tone,rows,n,facets,light);
  }
  function line(tone,r,...path){
    loft(tone,path.map((p,i)=>[...p,i&&i<path.length-1?r:r*.51]),5,0,1.3);
  }
  // The imported garments and the custom growths use the same bind
  // coordinates. A layer may duplicate a position at a UV seam.
  const coords=[],materials=[],seams=[];
  function append({data,skin,ix,material,n},shape,tint=0xffffff,variation=null){
    const base=points.length/3,duplicates=new Map();
    patch++;c.set(tint);
    for(let i=0;i<n;i++){
      const a=i*5,s=i*8;
      const x=data[a]<<16>>16,y=data[a+1]<<16>>16,z=data[a+2]<<16>>16;
      const pt=shape(x/1e4,y/1e4,z/1e4,material);
      points.push(...pt);
      coords.push(data[a+3]/65535,data[a+4]/65535);materials.push(material+1);
      if(variation){
        const shade=variation(...pt);
        colors.push(c.r*shade[0],c.g*shade[1],c.b*shade[2]);
      }else colors.push(c.r,c.g,c.b);
      heat.push(0);groups.push(patch);
      const key=x*4294967296+y*65536+z;
      if(duplicates.has(key))seams.push(duplicates.get(key),base+i);
      else duplicates.set(key,base+i);
      for(let j=0;j<4;j++){
        joints.push(skin[s+j]);weights.push(skin[s+4+j]/255);
      }
    }
    for(let i=0;i<ix.length;i++)indices.push(base+ix[i]);
  }
  // Chamfered hard-surface insert. Half-extents are in metres, the last
  // pair of rings is inset, so edge highlights survive distant mip levels.
  let finishCode=0;
  const finishAs=code=>{finishCode=code;};
  const rot=new T.Euler();
  function plate(tone,x,y,z,w,h,d,pitch=0,yaw=0,roll=0,cut=.22,light=0){
    const start=points.length/3;
    rot.set(pitch,yaw,roll,'YXZ');c.set(tone);patch++;
    const a=Math.min(w,h)*cut,b=Math.min(.005,d*.42,w*.22,h*.22);
    const contour=[[-w+a,-h],[w-a,-h],[w,-h+a],[w,h-a],[w-a,h],[-w+a,h],[-w,h-a],[-w,-h+a]];
    for(let i=0;i<4;i++){
      const inset=i===0||i===3?b:0;
      const depth=[-d,-d+b,d-b,d][i],value=light?1:[1.03,1.39,.83,.64][i];
      for(const [u,v] of contour){
        delta.set(u*(1-inset/w),v*(1-inset/h),depth).applyEuler(rot);
        points.push(x+delta.x,y+delta.y,z+delta.z);
        colors.push(c.r*value,c.g*value,c.b*value);
        groups.push(patch);heat.push(light);materials.push(finishCode);
        joints.push(joint,0,0,0);weights.push(1,0,0,0);
      }
      if(i)for(let j=0;j<8;j++){
        const p=start+8*(i-1)+j,q=start+8*(i-1)+(j+1)%8;
        indices.push(p,q,p+8,q,q+8,p+8);
      }
    }
    for(let j=1;j<7;j++)indices.push(start,start+j+1,start+j,start+24,start+24+j,start+25+j);
  }
  function finish(){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setAttribute('heat',new T.Float32BufferAttribute(heat,1));
    geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
    if(coords.length){
      const uv=new Float32Array(heat.length*2),typ=new Uint8Array(heat.length);
      uv.set(coords);typ.set(materials);
      geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
      geometry.setAttribute('substrate',new T.BufferAttribute(typ,1));
      const norm=geometry.getAttribute('normal');
      for(let j=0;j<seams.length;j+=2){
        const a=seams[j],b=seams[j+1];
        delta.fromBufferAttribute(norm,a).add(side.fromBufferAttribute(norm,b)).normalize();
        norm.setXYZ(a,delta.x,delta.y,delta.z);
      }
      for(let j=0;j<seams.length;j+=2)norm.copyAt(seams[j+1],norm,seams[j]);
    }
    shadeCreases(geometry,groups);
    return {geometry,bones};
  }
  return {bone,use,append,plate,finishAs,loft,shell,fang,line,finish};
}

export function rigFor(data,material){
  const mesh=new T.SkinnedMesh(data.geometry,material);
  const rig={};
  const bones=data.bones.map(({name,parent,x,y,z})=>{
    const p=data.bones[parent],b=new T.Bone();
    b.name=name;
    b.position.set(x-(p?.x??0),y-(p?.y??0),z-(p?.z??0));
    rig[name]=b;
    if(p)rig[p.name].add(b);else mesh.add(b);
    return b;
  });
  mesh.bind(new T.Skeleton(bones));
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
  return {mesh,rig};
}

export function skin(surface=patina(),atlas=null){
  const material=new T.MeshStandardMaterial({
    vertexColors:true,roughness:.46,metalness:.16,emissive:0x090c13
  });
  const fade={value:0},glow={value:1},rim={value:new T.Color(0x172536)};
  material.onBeforeCompile=shader=>{
    shader.uniforms.chargeLevel=glow;shader.uniforms.organicSheet={value:surface};
    shader.uniforms.rimLight=rim;
    shader.vertexShader='attribute float heat; varying float livingLight; varying vec3 bioPoint; varying vec3 bioAxis;\n'+
      shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlivingLight = heat;bioPoint=position*2.56;bioAxis=abs(normal);');
    shader.fragmentShader='varying vec3 bioPoint;varying vec3 bioAxis;uniform sampler2D organicSheet;varying float livingLight; uniform float chargeLevel; uniform vec3 rimLight;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 weights=pow(bioAxis,vec3(3.));
        weights/=max(0.001,dot(weights,vec3(1.)));
        vec2 pattern=texture2D(organicSheet,bioPoint.xy).rg * weights.z
          +texture2D(organicSheet,bioPoint.yz).rg * weights.x
          +texture2D(organicSheet,bioPoint.xz).rg * weights.y;
        float shellMix=1.-min(1.,livingLight*1.45);
        diffuseColor.rgb*=mix(1.,0.12+1.38*pattern.r,shellMix);
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
        vec3 ax=cross(dy,normal),ay=cross(normal,dx);
        float area=dot(dx,ax);
        vec3 grain=sign(area)*(dFdx(pattern.g)*ax+dFdy(pattern.g)*ay);
        normal=normalize(max(1e-9,abs(area))*normal-0.00235*shellMix*grain);
      `).replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        float rim = 1.0 - abs(dot(normalize(vViewPosition), normal));
        totalEmissiveRadiance += vColor.rgb * livingLight * chargeLevel + rimLight * rim * rim * .58;
      `);
  };
  if(atlas){
    // Substrate 0 is generated gear. 1 is tissue, 2–5 are woven cloth,
    // boots, an undershirt and steel. Use UV detail instead of applying
    // the same polished chitin material everywhere.
    const init=material.onBeforeCompile;
    material.roughness=.72;material.metalness=.035;
    material.customProgramCacheKey=()=> 'station-revenant-v1';
    material.onBeforeCompile=shader=>{
      init(shader);
      shader.uniforms.figureMap={value:atlas};shader.uniforms.decay=fade;
      shader.vertexShader='attribute float substrate; varying vec3 mapped;\n'+
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nmapped=vec3(uv,substrate);');
      shader.fragmentShader='uniform sampler2D figureMap; uniform float decay; varying vec3 mapped;\n'+
        shader.fragmentShader.replace('diffuseColor.rgb*=mix(1.,0.12+1.38*pattern.r,shellMix);',`
        if(decay>0. && fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))<decay)discard;
        vec3 albedo=texture2D(figureMap,mapped.xy).rgb;
        float m=mapped.z;
        float organic=1.-step(.5,abs(m-1.));
        float steel=max(1.-step(.5,abs(m-7.)),1.-step(.5,abs(m-5.)));
        float bark=1.-step(.5,abs(m-8.));
        float denim=max(1.-step(.5,abs(m-9.)),max(1.-step(.5,abs(m-2.)),1.-step(.5,abs(m-4.))));
        float worn=max(1.-step(.5,abs(m-6.)),1.-step(.5,abs(m-3.)));
        float grit=max(max(steel,bark),max(denim,worn));
        vec2 sheet=vec2(.75+.125*denim,.25+.25*bark+.5*steel);
        float areaSize=.125+.125*max(bark,steel);
        vec3 local=bioPoint*mix(.81,1.76,worn+denim);
        // Triplanar projection in bind space prevents material sliding on
        // moving forearms, even across scar tissue and plate edges.
        vec3 rough=texture2D(figureMap,sheet+.002+fract(local.xy)*(areaSize-.004)).rgb*weights.z
          +texture2D(figureMap,sheet+.002+fract(local.yz)*(areaSize-.004)).rgb*weights.x
          +texture2D(figureMap,sheet+.002+fract(local.xz)*(areaSize-.004)).rgb*weights.y;
        float shade=dot(albedo,vec3(.30,.58,.12));
        float value=dot(rough,vec3(.37,.53,.1));
        float wear=clamp(value*(steel>.5?3.1:worn>.5?7.4:6.1),.18,2.25);
        vec3 surface=mix(vec3(1.),mix(vec3(shade),albedo,.59)*vec3(.96,.96,.99),organic);
        if(m>1.5&&m<5.5){
          if(m<2.5)surface=vec3(.055,.066,.074)*.79+albedo*.68;
          else if(m<3.5)surface=vec3(.032,.029,.028)+albedo*vec3(.77,.93,1.);
          else surface=albedo;
        }
        surface*=mix(1.,wear,grit*.68);
        surface+=max(0.,value-.37)*steel*.19*vec3(1.1,.86,.53);
        diffuseColor.rgb*=surface*(1.+mix(.62,.25,organic+grit)*(pattern.r-.54)*shellMix);
        pattern.g=pattern.g*mix(.7,.26,organic+grit)+shade*.75*organic+value*grit*.54;
        `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(.70 + .19*denim - .11*organic - .23*steel - .12*pattern.g - .38*livingLight,.24,.93);
        `).replace('rim * rim * .58','rim * rim * .235');
    };
  }
  return {material,glow,rim,fade};
}
