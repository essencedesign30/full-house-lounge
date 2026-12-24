import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createSqliteStore } from './sqlite.ts';
import { api } from './api.ts';
import { createAuth,authFromEnv,type Auth } from './auth.ts';
import type { Store } from './store.ts';
import { transformSync } from 'esbuild';
import {modes,achievements,modeCover} from '../core/formats.ts';
const files:Record<string,[string,string]>={
 '/':['preview.html','text/html; charset=utf-8'],
 '/preview.js':['preview.js','text/javascript; charset=utf-8'],
 '/controller.js':['controller.js','text/javascript; charset=utf-8'],
 '/player.js':['player.js','text/javascript; charset=utf-8'],
 '/achievement-frames.js':['achievement-frames.js','text/javascript; charset=utf-8'],
 '/startup.js':['startup.js','text/javascript; charset=utf-8'],
 '/fhl-intro.mp4':['fhl-intro.mp4','video/mp4'],
 '/fhl-intro-poster.webp':['fhl-intro-poster.webp','image/webp'],
 '/tournament.js':['tournament.js','text/javascript; charset=utf-8'],
 '/tournament.webp':['tournament.webp','image/webp'],
 '/cover-classic.webp':['cover-classic.webp','image/webp'],
 '/cover-turbo.webp':['cover-turbo.webp','image/webp'],
 '/cover-mystery-bounty.webp':['cover-mystery-bounty.webp','image/webp'],
 '/cover-ghost-seat.webp':['cover-ghost-seat.webp','image/webp'],
 '/club.js':['club.js','text/javascript; charset=utf-8'],
 '/view.js':['view.js','text/javascript; charset=utf-8'],
 '/calculators.js':['calculators.js','text/javascript; charset=utf-8'],
 '/table-calculator.js':['table-calculator.js','text/javascript; charset=utf-8'],
 '/styles.css':['styles.css','text/css; charset=utf-8']
};
for(const name of [...modes.map(m=>modeCover(m.id)),...achievements.map(a=>'badge-'+a.id)])files['/'+name+'.webp']=[name+'.webp','image/webp'];
for(const name of ['essence','saturnalia'])for(const suffix of ['-animated','-still']){
 const file='frame-mercury-'+name+suffix+'.webp';
 files['/'+file]=[file,'image/webp'];
}
for(const name of ['crown','win-streak','hunter','marathon','consistency','fighter','ten-wins','monthly-no1'])for(const suffix of ['-animated','-still']){
 const file='frame-achievement-'+name+suffix+'.webp';
 files['/'+file]=[file,'image/webp'];
}
const coreModules=new Set(['/src/core/formats.ts','/src/core/format-data.ts']);
function send(res:ServerResponse,status:number,body:unknown){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body));}
async function json(req:IncomingMessage){
 const chunks:Buffer[]=[];let size=0;
 for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>16384)throw new Error('BODY_LIMIT');chunks.push(b);}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export function createPreviewServer(store:Store,auth:Auth=createAuth({mode:'dev'})){
 return createServer(async(req,res)=>{
   try{
     const host=req.headers.host??'';
     if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)){send(res,403,{error:'LOCAL_ONLY'});return;}
     if(req.headers.origin&&req.headers.origin!=='http://'+host){send(res,403,{error:'ORIGIN'});return;}
     const path=new URL(req.url??'/','http://'+host).pathname, method=req.method??'GET';
     if(path.startsWith('/api/')){
       let body;
       if(method==='POST'){if(!req.headers['content-type']?.startsWith('application/json')){send(res,415,{error:'JSON_REQUIRED'});return;}try{body=await json(req);}catch{send(res,400,{error:'INVALID_JSON'});return;}}
       const result=await api(store,method,path,body,auth,req.headers.authorization);send(res,result.status,result.body);return;
     }
     if(method!=='GET'||(!files[path]&&!coreModules.has(path))){send(res,404,{error:'NOT_FOUND'});return;}
     const [name,mime]=files[path]??[path,'text/javascript; charset=utf-8'];
     const bytes=coreModules.has(path)?transformSync(await readFile(new URL('../..'+path,import.meta.url),'utf8'),{loader:'ts',format:'esm',target:'es2022'}).code:
      await readFile(new URL('../../web/'+name,import.meta.url));
     if(mime==='video/mp4'&&Buffer.isBuffer(bytes)){
      const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range??'');
      const start=range?Number(range[1]):0,end=range&&range[2]?Math.min(bytes.length-1,Number(range[2])):bytes.length-1;
      if(start> end||start>=bytes.length){res.writeHead(416,{'Content-Range':'bytes */'+bytes.length});res.end();return}
      const headers:Record<string,string|number>={'Content-Type':mime,'Cache-Control':'no-store','Accept-Ranges':'bytes','Content-Length':end-start+1};
      if(range)headers['Content-Range']=`bytes ${start}-${end}/${bytes.length}`;
      res.writeHead(range?206:200,headers);res.end(bytes.subarray(start,end+1));return;
     }
     res.writeHead(200,{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob: https://t.me https://*.t.me https://telegram.org https://*.telegram.org; media-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});res.end(bytes);
   }catch(e){console.error(e);if(!res.headersSent)send(res,500,{error:'SERVER_ERROR'});else res.end();}
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(process.env.NODE_ENV==='production')throw new Error('Native preview is local-only');
 const store=createSqliteStore(resolve(process.env.DEV_DB_PATH??'data/dev.sqlite'));
 const port=Number(process.env.PORT??8787);
 const server=createPreviewServer(store,authFromEnv());
 server.listen(port,'127.0.0.1',()=>console.log('FULL HOUSE LOUNGE · http://127.0.0.1:'+port+' · local demo'));
 server.on('error',async e=>{console.error(e);await store.close();process.exit(1);});
 for(const signal of ['SIGINT','SIGTERM'] as const)process.once(signal,()=>server.close(async()=>{await store.close();process.exit(0);}));
}
