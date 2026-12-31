import * as T from 'three';

// Textures are decoded from the same verified bytes in local and online builds.
// Revoke the URL after the decoder has consumed it, even when a decode fails.
export async function picture(files,name){
  const link=files.url(name);
  try{return await new T.TextureLoader().loadAsync(link);}
  finally{URL.revokeObjectURL(link);}
}
export async function panorama(files){
  const links=[5,4,2,3,0,1].map(i=>files.url('skybox'+i+'.webp'));
  try{return await new T.CubeTextureLoader().loadAsync(links);}
  finally{for(const l of links)URL.revokeObjectURL(l);}
}
