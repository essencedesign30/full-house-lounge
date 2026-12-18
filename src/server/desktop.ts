import {mobileApi} from './mobile.ts';
import {randomBytes} from 'node:crypto';
import type {FastifyInstance,FastifyRequest} from 'fastify';
import type {Auth} from './auth.ts';
import type {Store} from './store.ts';
import {clubApi,type Query} from './club.ts';
import {dispatchOne} from './local-notifications.ts';

const secret=()=>randomBytes(32).toString('base64url');
const login=`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Вход · Full House Lounge</title>
<style>body{background:#03150f;color:#ffe7b0;font:18px/1.5 system-ui;display:grid;min-height:96vh;place-items:center}form{max-width:400px;padding:24px}input,button{box-sizing:border-box;width:100%;border:1px solid #b39254;border-radius:8px;font:inherit;padding:12px;background:#09251e;color:white}button{background:#920c10;margin-top:16px;cursor:pointer}</style>
<form><h1>Фул Хаус Лаундж</h1><p>Откройте мини-апп в Telegram и выберите «Управление» → «Код для входа в админку».</p>
<input aria-label="Одноразовый код" placeholder="Одноразовый код" autocomplete="one-time-code" maxlength="16" required><button>Войти</button><p role="alert"></p></form>
<script>document.forms[0].onsubmit=async e=>{e.preventDefault();try{const r=await fetch('/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:document.querySelector('input').value.trim().toUpperCase()})});if(r.ok)return location.reload()}catch{}document.querySelector('[role=alert]').textContent='Не удалось войти. Получите новый код.'}</script></html>`;
async function staff(q:Query,id:string){
 const [u]=await q('SELECT role FROM users WHERE id=?',id);
 return ['owner','administrator','manager'].includes(String(u?.role));
}
export function desktopRoutes(app:FastifyInstance,store:Store,auth:Auth,origin:string,admin:string,tv:string,mobile?:string){
 if(auth.mode!=='telegram')throw Error('Telegram required');
 type Grant={id:string;until:number};
 const codes=new Map<string,Grant>(),sessions=new Map<string,Grant>();
 const sid=(r:FastifyRequest)=>r.headers.cookie?.match(/(?:^|; *)__Host-fhl=([\w-]{43})(?:;|$)/)?.[1]||'';
 const session=(r:FastifyRequest)=>{
  const s=sessions.get(sid(r));return s&&s.until>Date.now()?s.id:null;
 };
 const permitted=(id:string)=>store.club(q=>staff(q,id));
 const cookie='; Path=/; Secure; HttpOnly; SameSite=Strict';
 const clean=setInterval(()=>{for(const m of [codes,sessions])for(const [k,v] of m)if(v.until<=Date.now())m.delete(k)},60000);
 clean.unref();app.addHook('onClose',async()=>clearInterval(clean));
 app.addHook('onRequest',async(r,p)=>{
  if(!r.url.startsWith('/admin')&&!r.url.startsWith('/tv')&&!r.url.startsWith('/api/desktop'))return;
  p.header('Cache-Control','no-store').header('X-Frame-Options','DENY').header('Referrer-Policy','no-referrer');
  if(r.method==='POST'&&r.headers.origin!==origin)return p.code(403).send({});
 });
 app.post('/api/desktop/code',async(r,p)=>{
  const id=auth.identify(r.headers.authorization);
  if(!id||!await permitted(id))return p.code(403).send({});
  for(const [k,v] of codes)if(v.id===id)codes.delete(k);
  const code=randomBytes(8).toString('hex').toUpperCase();
  codes.set(code,{id,until:Date.now()+120000});return {code};
 });
 app.post('/admin/login',async(r,p)=>{
  const code=(r.body as any)?.code,g=codes.get(code);codes.delete(code);
  if(!g||g.until<=Date.now()||!await permitted(g.id))return p.code(403).send({});
  const key=secret();sessions.set(key,{id:g.id,until:Date.now()+28800000});
  return p.header('Set-Cookie','__Host-fhl='+key+cookie+'; Max-Age=28800').send({ok:true});
 });
 app.post('/admin/logout',async(r,p)=>{
  sessions.delete(sid(r));return p.header('Set-Cookie','__Host-fhl='+cookie+'; Max-Age=0').send({});
 });
 app.get('/admin',async(r,p)=>{
  const id=session(r);
  return p.type('text/html; charset=utf-8').send(id&&await permitted(id)?admin:login);
 });
 if(mobile){
  app.get('/admin/mobile',async(r,p)=>{
   const id=session(r);
   return p.type('text/html; charset=utf-8').send(id&&await permitted(id)?mobile:login);
  });
  app.post('/admin/mobile',async(r,p)=>{
   const id=session(r);if(!id)return p.code(401).send({});
   const body=r.body as Record<string,unknown>;
   const result=await mobileApi(store,id,false,String(body?.eventId||''),body);
   return p.code(result.status).send(result.body);
  });
 }
 app.route({method:['GET','POST'],url:'/admin/club/*',handler:async(r,p)=>{
  const id=session(r);if(!id)return p.code(401).send({});
  const suffix=r.url.split('?')[0].slice('/admin/club/'.length);
  if(!/^[a-z]*$/.test(suffix))return p.code(404).send({});
  const result=await clubApi(store,id,false,r.method,'/api/club/manage'+(suffix?'/'+suffix:''),r.body,Date.now,true);
  if(suffix==='access'&&r.method==='POST'&&result.status===200){
   const target=(r.body as {id:string}).id;
   for(const grants of [codes,sessions])for(const [key,g] of grants)if(g.id===target)grants.delete(key);
  }
  return p.code(result.status).send(result.body);
 }});
 app.get('/tv',async(_,p)=>p.type('text/html; charset=utf-8').send(tv));
 app.get('/tv/state',async(r,p)=>{
  const key=r.headers['x-viewer'];
  if(typeof key!=='string'||key.length!==43)return p.code(403).send({});
  const [v]=await store.club(q=>q('SELECT state FROM desktop_broadcast WHERE single=1 AND viewer_key=?',key));
  if(!v)return p.code(403).send({});
  return {now:Date.now(),clock:v.state?JSON.parse(String(v.state)):null};
 });
 app.route({method:['GET','POST'],url:'/admin/cast',handler:async(r,p)=>{
  const id=session(r);if(!id)return p.code(401).send({});
  return store.club(async q=>{
   if(!await staff(q,id))return p.code(403).send({});
   await q('INSERT INTO desktop_broadcast(single,viewer_key) VALUES(1,?) ON CONFLICT DO NOTHING',secret());
   const [v]=await q('SELECT * FROM desktop_broadcast WHERE single=1');
   if(r.method==='POST'){
    const {action,id:event,clock}=(r.body||{}) as any;
    if(action==='stop'){v.state=null;v.event_id=null;v.viewer_key=secret()}
    else{
     if(action!=='start'&&action!=='update'||typeof event!=='string'||!Array.isArray(clock?.config?.rows)||!clock.config.rows.length||
      !Number.isInteger(clock.index)||!clock.config.rows[clock.index]||!clock.config.rows.every((row:any)=>Number.isFinite(row?.min)&&row.min>0)||
      !(await q('SELECT id FROM pilot_events WHERE id=? AND finished_at IS NULL',event)).length)return p.code(400).send({});
     if(action==='update'&&v.event_id!==event)return p.code(409).send({});
     const [shared]=await q('SELECT state FROM shared_clocks WHERE event_id=?',event);
     v.state=shared?.state??JSON.stringify(clock);v.event_id=event;
    }
    await q('UPDATE desktop_broadcast SET state=?,event_id=?,viewer_key=? WHERE single=1',v.state as string|null,v.event_id as string|null,String(v.viewer_key));
   }
   const clock=v.state?JSON.parse(String(v.state)):null;
   return {id:v.event_id,link:origin+'/tv#'+v.viewer_key,title:clock?.config.title,version:clock?.version,clock};
  });
 }});
}
export function telegramDelivery(app:FastifyInstance,store:Store,token:string){
 const target=(id:string)=>/^tg:[1-9]\d{0,15}$/.test(id)?id.slice(3):null;
 store.localRecipient=target;
 let stopped=false;
 async function run(){
  try{await dispatchOne(store,{target,enabled:true,token,test:false})}
  catch{app.log.warn('Telegram queue unavailable')}
  if(!stopped)setTimeout(run,1100).unref();
 }
 app.addHook('onClose',async()=>{stopped=true});
 app.addHook('onListen',async()=>{void run()});
}
