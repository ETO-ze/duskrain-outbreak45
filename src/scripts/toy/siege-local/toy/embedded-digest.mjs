// No CDN dependencies are needed to verify an included map.
export async function digest(data){
  const sum=await crypto.subtle.digest('SHA-256',data);
  return Array.from(new Uint8Array(sum),b=>b.toString(16).padStart(2,'0')).join('');
}
