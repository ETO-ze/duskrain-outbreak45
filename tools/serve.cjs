'use strict';
// Serve only the installed game, only on loopback. No online fallback or telemetry.
const {createServer}=require('node:http');
const {createReadStream,statSync,realpathSync}=require('node:fs');
const {join,extname,sep,resolve}=require('node:path');
const {spawn}=require('node:child_process');
const root=realpathSync(join(__dirname,'..',process.argv.includes('--dist')?'dist':'game'));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json',
  '.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png','.avif':'image/avif','.ttf':'font/ttf','.woff2':'font/woff2',
  '.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.wasm':'application/wasm','.glb':'model/gltf-binary','.bin':'application/octet-stream'};
const server=createServer((req,res)=>{
  const fail=code=>{res.writeHead(code);res.end();};
  const host='127.0.0.1:'+server.address().port;
  if(req.headers.host!==host)return fail(403);
  if(!['GET','HEAD'].includes(req.method))return fail(405);
  if(req.headers['sec-fetch-site']==='cross-site'&&req.headers['sec-fetch-dest']!=='document')return fail(403);
  try{
    const url=new URL(req.url,'http://'+host),path=decodeURIComponent(url.pathname);
    if(url.host!==host||path.includes('\\')||path.includes(':')||path.includes('\0'))return fail(400);
    if(path==='/favicon.ico')return fail(204);
    const safe=resolve(root,path==='/'?'index.html':path.slice(1));
    if(!safe.startsWith(root+sep))return fail(403);
    const file=realpathSync(safe);
    if(!file.startsWith(root+sep))return fail(403);
    const st=statSync(file),ext=extname(file).toLowerCase();
    if(!st.isFile()||!Object.hasOwn(types,ext))return fail(404);
    const headers={'Content-Type':types[ext],'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
      'Cache-Control':ext==='.html'||file===join(root,'menu.js')?'no-store':'private, max-age=0, must-revalidate',
      'Content-Security-Policy':"default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:; worker-src 'self' blob:; frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
      'Cross-Origin-Resource-Policy':'same-origin','Accept-Ranges':'bytes'};
    let start=0,end=st.size-1,status=200;
    const part=(req.headers.range||'').match(/^bytes=(\d+)-(\d*)$/);
    if(part){
      start=+part[1];if(part[2])end=Math.min(end,+part[2]);
      if(start>end)return fail(416);
      headers['Content-Range']='bytes '+start+'-'+end+'/'+st.size;status=206;
    }
    headers['Content-Length']=end-start+1;
    res.writeHead(status,headers);
    if(req.method==='HEAD'){res.end();return;}
    const stream=createReadStream(file,{start,end});stream.on('error',()=>res.destroy());stream.pipe(res);
    res.on('close',()=>stream.destroy());
  }catch{fail(404);}
});
server.once('error',e=>{if(e.code==='EADDRINUSE')server.listen(0,'127.0.0.1');else throw e;});
server.once('listening',()=>{
  const url='http://127.0.0.1:'+server.address().port+'/';
  console.log('DUSKRAIN  ·  变异模式\n'+url+'\n游戏中请保留这个窗口。退出后可关闭窗口或按 Ctrl+C。');
  if(process.argv.includes('--check')){
    require('node:http').get(url,res=>{
      res.resume();
      if(res.statusCode!==200)process.exitCode=1;
      res.once('end',()=>server.close());
    }).on('error',()=>{process.exitCode=1;server.close();});return;
  }
  if(process.platform==='win32'&&process.argv.includes('--open')){
    const opener=spawn(join(process.env.SystemRoot,'System32','rundll32.exe'),['url.dll,FileProtocolHandler',url],
      {windowsHide:true,stdio:'ignore',detached:true});
    opener.on('error',()=>console.log('请用浏览器打开上方的本机地址。'));opener.unref();
  }
});
process.on('SIGINT',()=>{server.close();server.closeAllConnections();});
server.listen(process.argv.includes('--check')?0:37215,'127.0.0.1');
