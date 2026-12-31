// Only meshes with verified, separate left/right eye islands carry this channel.
// Bound to the original pose, including a crouch, recoil or a falling body.
export function prepareFace(scene){
  scene.traverse(o=>{
    if(!o.isSkinnedMesh||!o.geometry.hasAttribute('_iris'))return;
    const mat=o.material;
    mat.customProgramCacheKey=()=> 'actor-iris-v1';
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec2 _iris; varying vec2 vIris;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nvIris=_iris*5.4;');
      shader.fragmentShader='varying vec2 vIris;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
          #include <map_fragment>
          float irisDistance=length(vIris);
          float edge=clamp(fwidth(irisDistance)*.4,.035,.30);
          if(irisDistance<4.0){
            float irisMask=1.0-smoothstep(1.0-edge,1.0+edge,irisDistance);
            vec3 iris=mix(vec3(.006,.004,.003),vec3(.088,.046,.021),
              smoothstep(.32,.5,irisDistance)*(1.-smoothstep(.68,.91,irisDistance)));
            iris+=vec3(.52,.59,.66)*(1.0-smoothstep(.04,.165,length(vIris-vec2(-.28,.39))));
            diffuseColor.rgb=mix(diffuseColor.rgb*.64,iris,irisMask);
          }
        `);
    };
    mat.needsUpdate=true;
  });
}
