import {Group,Object3D} from 'three';

// The small world meshes are already resident for thrown items. Their bake
// centers the projectile after removing detachable parts, so keep the measured
// hand attachment relative to that center (metres, original bind pose).
const gripOffsets={
  decoy:[-.001734,-.005879,0],
  flashbang:[-.001734,-.005879,0],
  hegrenade:[.00009,-.005057,.002684],
  incgrenade:[0,.001299,.000013],
  molotov:[.014798,-.047627,0],
  smokegrenade:[0,.001299,.000013],
};
const hands=new Map();
export function registerHeldUtility(id,projectile){
  if(!projectile||!Object.hasOwn(gripOffsets,id)||hands.has(id))return;
  const scene=new Group(),grip=new Object3D();
  grip.name='ag1_hand_r';
  grip.position.fromArray(gripOffsets[id]);
  scene.add(projectile.clone(true),grip);
  // Invert the half-turn baked by the first-person normalization node.
  scene.rotation.y=Math.PI;
  hands.set(id,{scene});
}
export function heldUtility(id){return hands.get(id);}
