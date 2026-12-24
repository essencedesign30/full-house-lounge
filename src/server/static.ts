import { readFileSync, readdirSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';

export function serveBundle(app:FastifyInstance){
 const root=new URL('../../dist/',import.meta.url);
 const html=readFileSync(new URL('index.html',root));
 app.get('/',(_,reply)=>reply.header('Cache-Control','no-store').type('text/html; charset=utf-8').send(html));
 const types:Record<string,string>={js:'text/javascript',css:'text/css',webp:'image/webp',svg:'image/svg+xml',woff2:'font/woff2',png:'image/png',mp4:'video/mp4'};
 for(const entry of readdirSync(new URL('assets/',root),{withFileTypes:true})){
  if(!entry.isFile()||!/^[a-zA-Z0-9._-]+$/.test(entry.name))continue;
  const type=types[entry.name.split('.').pop()!];
  if(!type)continue;
  const path='assets/'+entry.name;
  const bytes=readFileSync(new URL(path,root));
  app.get('/'+path,(req,reply)=>{
   reply.header('Cache-Control','public,max-age=31536000,immutable').type(type);
   if(type==='video/mp4'){
    const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range??'');
    const start=range?Number(range[1]):0,end=range&&range[2]?Math.min(bytes.length-1,Number(range[2])):bytes.length-1;
    if(start>end||start>=bytes.length)return reply.code(416).header('Content-Range','bytes */'+bytes.length).send();
    reply.header('Accept-Ranges','bytes').header('Content-Length',end-start+1);
    if(range)reply.code(206).header('Content-Range',`bytes ${start}-${end}/${bytes.length}`);
    return reply.send(bytes.subarray(start,end+1));
   }
   return reply.send(bytes);
  });
 }
}
