import {localControllers,relayTV} from './lan.ts';
import {localTelegram,dispatchOne} from '../src/server/local-notifications.ts';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createAuth} from '../src/server/auth.ts';
import {createPreviewServer} from '../src/server/preview.ts';
import {createSqliteStore} from '../src/server/sqlite.ts';
import {createRequire} from 'node:module';

if(process.env.NODE_ENV==='production')throw Error('Local preview only');
const root=process.cwd();
const store=createSqliteStore(resolve(process.env.DEV_DB_PATH||'data/dev.sqlite'));
if(existsSync('local-tv/.env.notifications'))process.loadEnvFile(resolve('local-tv/.env.notifications'));
const telegram=localTelegram(process.env);
function startNotifications(){
 if(!telegram.enabled)return;
 store.localRecipient=telegram.target;
 const drain=async()=>{
  try{await dispatchOne(store,telegram)}catch{console.error('Не удалось обработать очередь уведомлений')}
  finally{setTimeout(drain,1100).unref()}
 };
 setImmediate(()=>void drain())
}
const access=resolve(process.env.FHL_TV_ACCESS||'local-tv/runtime/access');
const require=createRequire(import.meta.url);
require('./build.cjs');
const html=readFileSync('runtime/admin.html','utf8').replace('http://127.0.0.1:8789/cast','/cast');
const secret=readFileSync(access,'utf8');
const control=readFileSync('runtime/access','utf8');
process.chdir(root);
const share=localControllers(store,Number(process.env.PORT||8787),control);
relayTV(store,secret);
const server=createPreviewServer(store,createAuth({mode:'dev',demoManager:true}),async(req,res)=>{
 if(req.url==='/share'){await share(req,res);return true}
 if(req.url==='/admin'&&req.method==='GET'){
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY'});
  res.end(html);return true;
 }
 if(req.url!=='/cast')return false;
 if(!['GET','POST'].includes(req.method||'')||req.headers['x-control']!==control){
  res.writeHead(403);res.end();return true;
 }
 let body='';
 for await(const chunk of req){body+=chunk;if(body.length>100000){res.writeHead(413);res.end();return true}}
 try{
  const result=await fetch('http://127.0.0.1:8789/cast',{method:req.method,headers:{Origin:'null','X-Control':secret},body:body||undefined,signal:AbortSignal.timeout(1800)});
  res.writeHead(result.status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(await result.text());
 }catch{res.writeHead(503);res.end()}
 return true;
});
server.listen(Number(process.env.PORT||8787),'127.0.0.1',()=>{startNotifications();console.log('Mini App / · Admin /admin')});
