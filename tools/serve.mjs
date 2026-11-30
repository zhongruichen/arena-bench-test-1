import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const mime={ '.html':'text/html; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.jpg':'image/jpeg', '.svg':'image/svg+xml' };
const args=process.argv.slice(2);
const arg=(name,fallback)=>args.find(a=>a.startsWith(`${name}=`))?.slice(name.length+1) ?? (args.includes(name) ? args[args.indexOf(name)+1] : fallback);
const port=Number(arg('--port',process.env.PORT ?? 4173));
const host=arg('--host', process.env.HOST ?? '127.0.0.1');
if(!Number.isInteger(port)||port<0||port>65535)throw new Error('Port must be an integer from 0 to 65535.');

const server=createServer(async(req,res)=>{
  try {
    if(req.method!=='GET'&&req.method!=='HEAD'){res.writeHead(405,{Allow:'GET, HEAD'}).end();return;}
    const path=new URL(req.url,'http://localhost').pathname;
    const resource=path==='/'?'index.html':path.slice(1);
    if(!/^(?:index\.html|src\/[\w-]+\.(?:mjs|css)|assets\/[\w-]+\.(?:svg|jpg)|dist\/CrownAndClay\.html)$/.test(resource)) { res.writeHead(404).end('Not found');return; }
    const file=resolve(root,resource);
    const info=await stat(file);
    if(!info.isFile()){res.writeHead(404).end('Not found');return;}
    res.writeHead(200,{ 'Content-Type':mime[extname(file)], 'Content-Length':info.size, 'Cache-Control':'no-cache', 'X-Content-Type-Options':'nosniff' });
    if(req.method==='HEAD')res.end();
    else createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  } catch(error) {
    if(res.headersSent){res.destroy();return;}
    const status=error.code==='ENOENT'?404:500;
    res.writeHead(status).end(status===404?'Not found':'Unable to serve resource');
  }
});
server.on('error',error=>{ console.error(error.message);process.exitCode=1; });
server.listen(port,host,()=>console.log(`Crown & Clay → http://${host}:${server.address().port}/`));
