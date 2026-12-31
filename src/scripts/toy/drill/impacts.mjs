import * as T from 'three';

// A single ring of impact marks and one bounded particle batch per room.
// The plane is oriented against the hit triangle, never against the camera.
export function impacts(scene,small){
  const count=small?42:100;
  const paint=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    vertexShader:`varying vec2 v;varying float salt;
      void main(){
        v=uv*2.-1.;
        salt=dot(instanceMatrix[3].xyz,vec3(5.5,19.2,7.3));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 v;varying float salt;
      void main(){
        float a=atan(v.y,v.x),h=sin(a*6.+salt)*.052+cos(a*11.-salt)*.065;
        float r=length(v)*(1.+h);
        float core=smoothstep(.19,.35,r);
        float lip=exp(-pow(abs(r-.38)*10.,2.))*(.6+.4*cos(a-.94));
        float opacity=1.-smoothstep(.41,.96,r);
        gl_FragColor=vec4(vec3(.035,.031,.032)+core*.063+lip*vec3(.53,.49,.44),opacity*(.94-.31*core));
      }`
  });
  const marks=new T.InstancedMesh(new T.PlaneGeometry(1,1),paint,count);
  marks.count=0;marks.frustumCulled=false;marks.renderOrder=3;
  marks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const limit=small?36:90,pos=new T.BufferAttribute(new Float32Array(3*limit),3).setUsage(T.DynamicDrawUsage);
  const dots=new T.BufferGeometry();dots.setAttribute('position',pos);dots.setDrawRange(0,0);
  const sparks=new T.Points(dots,new T.PointsMaterial({color:0xffb962,blending:T.AdditiveBlending,
    size:.018,transparent:true,depthWrite:false,opacity:.86}));
  scene.add(marks,sparks);
  const normal=new T.Vector3(),tool=new T.Object3D(),particles=[];
  let cursor=0;
  function hit({x,y,z,nx,ny,nz,layer,pellet}){
    normal.set(nx,ny,nz);
    tool.position.set(x,y,z).addScaledVector(normal,.0025);
    tool.lookAt(x+nx,y+ny,z+nz);
    tool.rotateZ(Math.random()*6.28);tool.scale.setScalar((pellet?.046:.082)*(.83+.38*Math.random()));
    tool.updateMatrix();marks.setMatrixAt(cursor,tool.matrix);
    cursor=(cursor+1)%count;
    marks.count=Math.min(count,marks.count+1);marks.instanceMatrix.needsUpdate=true;
    if(layer<5||pellet||layer===80)return;
    for(let j=0;j<(small?3:6)&&particles.length<limit;j++){
      const v=new T.Vector3().randomDirection().multiplyScalar(1.9);
      v.addScaledVector(normal,2.15+Math.random()*1.2);
      particles.push({x,y,z,v,life:.042+Math.random()*.093});
    }
  }
  function draw(dt){
    if(!particles.length){sparks.visible=false;return;}
    let n=0;
    for(const p of particles){
      if((p.life-=dt)<=0)continue;
      p.x+=p.v.x*dt;p.y+=p.v.y*dt;p.z+=p.v.z*dt;p.v.y-=11*dt;
      pos.setXYZ(n,p.x,p.y,p.z);particles[n++]=p;
    }
    particles.length=n;sparks.visible=!!n;sparks.frustumCulled=false;
    dots.setDrawRange(0,n);pos.needsUpdate=true;
  }
  return {hit,draw,reset(){cursor=marks.count=particles.length=0;sparks.visible=false;},dispose(){
    scene.remove(marks,sparks);sparks.material.dispose();dots.dispose();marks.dispose();marks.geometry.dispose();paint.dispose();
  }};
}
