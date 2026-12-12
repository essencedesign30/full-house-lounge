import { readFileSync, readdirSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';

export function serveBundle(app:FastifyInstance){
 const root=new URL('../../dist/',import.meta.url);
 const html=readFileSync(new URL('index.html',root));
 app.get('/',(_,reply)=>reply.header('Cache-Control','no-store').type('text/html; charset=utf-8').send(html));
 const types:Record<string,string>={js:'text/javascript',css:'text/css',webp:'image/webp',svg:'image/svg+xml',woff2:'font/woff2',png:'image/png'};
 for(const entry of readdirSync(new URL('assets/',root),{withFileTypes:true})){
  if(!entry.isFile()||!/^[a-zA-Z0-9._-]+$/.test(entry.name))continue;
  const type=types[entry.name.split('.').pop()!];
  if(!type)continue;
  const path='assets/'+entry.name;
  const bytes=readFileSync(new URL(path,root));
  app.get('/'+path,(_,reply)=>reply.header('Cache-Control','public,max-age=31536000,immutable').type(type).send(bytes));
 }
}
