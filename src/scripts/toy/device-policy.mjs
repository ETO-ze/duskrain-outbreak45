// Hints are optional on WebKit and embedded web views. Missing information
// should not be treated as proof of a slow device or a metered connection.
export function devicePolicy(nav=globalThis.navigator,connection=nav?.connection){
  const memory=Number(nav?.deviceMemory),cores=Number(nav?.hardwareConcurrency);
  const touch=Number(nav?.maxTouchPoints)>0;
  const lean=(memory>0&&memory<=2)||(cores>0&&cores<=2);
  const compact=lean||(memory>0&&memory<=4)||(cores>0&&cores<=4)||touch;
  const saving=!!connection?.saveData;
  const limited=saving||nav?.onLine===false||['slow-2g','2g'].includes(connection?.effectiveType)||
    (connection?.downlink>0&&connection.downlink<1.5);
  const slow=limited||connection?.effectiveType==='3g'||connection?.rtt>=500;
  return {
    lean,compact,saving,limited,slow,
    models:!(lean||limited),
    dualModels:!(compact||slow),
    decoders:lean?1:compact?2:4,
    studioPixels:lean?320000:compact?620000:1100000,
    transfers:limited||lean?2:slow||compact?3:5
  };
}

export const textureMode=value=>['full','compact'].includes(value)?value:'auto';
export function preferPacked(value,slowHeaders=false,policy=devicePolicy(),startup=false){
  const mode=textureMode(value);
  return mode==='compact'||(mode==='auto'&&(startup||policy.slow||policy.lean||slowHeaders));
}
export function texturePolicy(value,slowHeaders=false,policy=devicePolicy(),startup=false){
  const enabled=preferPacked(value,slowHeaders,policy,startup);
  // Explicit compact mode also caps GPU memory usage when large originals
  // happen to be on disk. Automatic mode normally prefers cached originals.
  const localOriginals=enabled&&textureMode(value)==='auto'&&!policy.lean;
  return {enabled,localOriginals};
}
