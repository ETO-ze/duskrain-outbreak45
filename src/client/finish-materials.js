// Only calibrate supplied surfaces we know. This runs after GLB decoding, before
// any hands, actors, dropped items, previews or warm-up copies share a material.
const calibrated=new WeakSet();

export function tuneFinish(root,skin){
  if(skin?.id!=='m4a1-blue-phosphor')return;
  root.traverse(obj=>{
    if(!obj.isMesh)return;
    for(const mat of [].concat(obj.material||[])){
      if(!mat.isMeshStandardMaterial||!mat.map||calibrated.has(mat))continue;
      calibrated.add(mat);
      mat.customProgramCacheKey=()=> 'blue-phosphor-r2';
      mat.onBeforeCompile=shader=>{
        // This GLB's smoke alpha is also packed into roughness. Left unbounded,
        // mirror highlights remove the pattern while the rear stock turns grey.
        // Work in linear light; leave the bare grey metal & small fittings alone.
        shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          float blueCoat=smoothstep(0.026,0.17,diffuseColor.b-diffuseColor.r)
                         *smoothstep(0.35,0.79,metalnessFactor);
          float phFacing=clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
          float phRim=(1.0-phFacing)*(1.0-phFacing);
          // Roughness and the red channel vary in opposite directions on
          // the supplied smoke print. Their difference preserves the wisps.
          float phSmoke=smoothstep(.012,.61,roughnessFactor+(.055-diffuseColor.r)*5.2);
          vec3 phBlue=mix(vec3(.001,.012,.115),vec3(.008,.205,.73),phSmoke);
          phBlue+=vec3(.004,.022,.076)*sin(phSmoke*3.14159);
          phBlue+=phRim*vec3(.003,.11,.28);
          diffuseColor.rgb=mix(diffuseColor.rgb,phBlue,blueCoat);
          roughnessFactor=mix(roughnessFactor,.094+.192*roughnessFactor,blueCoat);
          #ifdef USE_ENVMAP
            metalnessFactor=mix(metalnessFactor,.78,blueCoat);
          #else
            // Keep a diffuse component in classic mode where no probe exists.
            metalnessFactor=mix(metalnessFactor,.49,blueCoat);
          #endif
        `).replace('#include <aomap_fragment>',`
          #include <aomap_fragment>
          // Attenuate wide, neutral studio reflections through the blue film.
          // Retain the bright glints on hard edges and grazing angles.
          vec3 phReflection=reflect(-normalize(vViewPosition),normal);
          float phBand=smoothstep(.18,.85,phReflection.y);
          float phWindow=1.0-smoothstep(.012,.15,abs(phReflection.y-.72));
          vec3 phFilm=mix(vec3(.018,.087,.37),vec3(.33,.83,1.),phBand*phBand);
          phFilm*=mix(vec3(.71,.57,.81),vec3(1.,1.55,1.37),phSmoke);
          reflectedLight.indirectSpecular*=mix(vec3(1.),phFilm,blueCoat);
          reflectedLight.directSpecular*=mix(vec3(1.),vec3(.27,.71,1.),blueCoat);
          reflectedLight.indirectSpecular+=blueCoat*vec3(.012,.21,.48)
             *phWindow*(.26+.55*phSmoke+.48*phRim);
        `);
      };
      mat.needsUpdate=true;
    }
  });
}
