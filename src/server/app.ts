import Fastify from 'fastify';
import { api } from './api.ts';
import type { Store } from './store.ts';
import type { Auth } from './auth.ts';

export function createApiServer(store:Store,auth:Auth,publicOrigin?:string,logging=false){
 const app=Fastify({logger:logging?{redact:['req.headers.authorization','req.headers.cookie']}:false,bodyLimit:16384});
 app.addHook('onRequest',async(req,reply)=>{
  const host=req.headers.host??'',origin=req.headers.origin;
  const local=/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
  const allowed=publicOrigin&&auth.mode==='telegram'
   ?new URL(publicOrigin).host===host&&(!origin||origin===publicOrigin)
   :local&&(!origin||origin==='http://'+host||/^http:\/\/(127\.0\.0\.1|localhost):5173$/.test(origin));
  if(!allowed)return reply.code(403).send({error:'ORIGIN'});
 });
 app.route({method:['GET','POST'],url:'/api/*',handler:async(req,reply)=>{
  const result=await api(store,req.method,req.url.split('?')[0],req.body,auth,req.headers.authorization);
  return reply.header('Cache-Control','no-store').code(result.status).send(result.body);
 }});
 app.addHook('onClose',async()=>{await store.close();});
 return app;
}
