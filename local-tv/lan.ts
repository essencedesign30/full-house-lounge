import {mobileApi} from '../src/server/mobile.ts';
import {createServer,type IncomingMessage,type ServerResponse} from 'node:http';
import {networkInterfaces} from 'node:os';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {DEV_USER,type Store} from '../src/server/store.ts';
import {clubApi} from '../src/server/club.ts';

async function input(req:IncomingMessage){
 let body='';
 for await(const chunk of req){body+=chunk;if(body.length>2048)throw Error()}
 return JSON.parse(body);
}
function send(res:ServerResponse,status:number,data:unknown){
 res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
 res.end(JSON.stringify(data))
}
export function localControllers(store:Store,port:number,control:string){
 const ip=Object.entries(networkInterfaces()).filter(([name])=>/^en\d+$/.test(name))
  .flatMap(([,items])=>items||[]).find(i=>i.family==='IPv4'&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))?.address;
 const phones=new Map<string,string>();
 const mobilePage=readFileSync('local-tv/runtime/mobile.html','utf8');
 const links=new Map<string,string>();
 const host=ip+':'+port,origin='http://'+host;
 const page=readFileSync('local-tv/remote.html','utf8').replace('{{clock-client.js}}',()=>readFileSync('local-tv/clock-client.js','utf8'));
 let ready=false;
 if(ip)createServer(async(req,res)=>{
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Cache-Control','no-store');
  if(req.headers.host!==host)return send(res,403,{});
  if(req.url==='/remote'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(page);return;
  }
  if(req.url==='/mobile'&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(mobilePage);return;
  }
  if(req.url==='/mobile'&&req.method==='POST'&&req.headers.origin===origin){
   try{
    const body=await input(req);
    const id=[...phones].find(([,token])=>token===req.headers['x-remote'])?.[0];
    if(!id)return send(res,403,{message:'Доступ отключён. Запросите новую ссылку.'});
    const result=await mobileApi(store,DEV_USER,true,id,body);
    return send(res,result.status,result.body);
   }catch{return send(res,400,{message:'Не удалось обработать запрос'})}
  }
  if(req.url!=='/clock'||req.method!=='POST'||req.headers.origin!==origin)return send(res,403,{});
  try{
   const {action,version,index,phase}=await input(req);
   const eventId=[...links].find(([,token])=>token===req.headers['x-remote'])?.[0];
   if(!eventId||!['read','play','pause','next','back','reset'].includes(action))return send(res,403,{message:'Доступ отключён. Запросите новую ссылку.'});
   const result=await clubApi(store,DEV_USER,true,'POST','/api/club/manage/clock',{eventId,action,version,index,phase});
   send(res,result.status,result.body);
  }catch{send(res,400,{message:'Ошибка запроса'})}
 }).on('error',()=>{ready=false;console.warn('Сетевые пульты недоступны')}).listen(port,ip,()=>{ready=true});
 return async(req:IncomingMessage,res:ServerResponse)=>{
  if(req.method!=='POST'||req.headers['x-control']!==control)return send(res,403,{});
  try{
   const {eventId,revoke,mobile}=await input(req);
   const grants=mobile?phones:links;
   if(revoke){grants.delete(eventId);return send(res,200,{})}
   if(!ready)return send(res,503,{});
   const valid=await store.club(q=>q('SELECT event_id FROM shared_clocks WHERE event_id=?',eventId));
   if(!valid.length)return send(res,404,{});
   if(!grants.has(eventId))grants.set(eventId,randomBytes(32).toString('hex'));
   send(res,200,{link:origin+(mobile?'/mobile#':'/remote#')+grants.get(eventId)});
  }catch{send(res,400,{})}
 }
}

// Keep a running LAN display updated even after the host closes the admin tab.
export function relayTV(store:Store,secret:string){
 const call=(body?:string)=>fetch('http://127.0.0.1:8789/cast',{
  headers:{Origin:'null','X-Control':secret},method:body?'POST':'GET',body,signal:AbortSignal.timeout(1500)
 });
 async function refresh(){
  try{
   const res=await call();
   if(!res.ok)return;
   const {id,version}=await res.json();
   if(!id)return;
   const [row]=await store.club(q=>q('SELECT state FROM shared_clocks WHERE event_id=?',id));
   if(!row)return;
   const clock=JSON.parse(String(row.state));
   if(clock.version!==version)await (await call(JSON.stringify({id,action:'update',clock}))).text()
  }catch{/* The TV process can be started independently. */}
  finally{setTimeout(refresh,600).unref()}
 }
 void refresh()
}
