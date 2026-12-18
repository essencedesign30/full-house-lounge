import {readFileSync} from 'node:fs';
import {desktopRoutes,telegramDelivery} from './desktop.ts';
import { createApiServer } from './app.ts';
import { createPostgresStore } from './postgres.ts';
import { authFromEnv } from './auth.ts';
import { serveBundle } from './static.ts';
import { installTelegram } from './telegram.ts';
const production=process.env.NODE_ENV==='production';
const port=Number(process.env.PORT??8787);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Invalid PORT');
const auth=authFromEnv();
const publicOrigin=process.env.FHL_PUBLIC_ORIGIN;
if(process.env.NODE_ENV==='production'&&(!publicOrigin||!publicOrigin.startsWith('https://')||new URL(publicOrigin).origin!==publicOrigin))
 throw new Error('Production requires an explicit HTTPS origin and a reverse proxy.');
if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL for PostgreSQL, or use npm run preview:local');
const store=await createPostgresStore(process.env.DATABASE_URL);
const app=createApiServer(store,auth,publicOrigin,true);
try{
 if(production)serveBundle(app);
 if(production&&auth.mode==='telegram'&&process.env.FHL_DESKTOP==='yes'){
  const page=(name:string)=>readFileSync(new URL('../../dist/desktop/'+name+'.html',import.meta.url),'utf8');
  desktopRoutes(app,store,auth,publicOrigin!,page('admin'),page('tv'),page('mobile'));
  if(process.env.FHL_TELEGRAM_DELIVERY==='yes')telegramDelivery(app,store,process.env.TELEGRAM_BOT_TOKEN!);
 }
 const register=production && auth.mode==='telegram' && publicOrigin==='https://fullhouse.89.125.129.54.sslip.io'
  ?installTelegram(app,publicOrigin,process.env.TELEGRAM_BOT_TOKEN!):null;
 if(production)app.get('/api/health',async()=>({ok:true,mode:auth.mode,version:'0.4.5',telegramStart:!!register,desktop:process.env.FHL_DESKTOP==='yes'}));
 await app.listen({host:production?'0.0.0.0':'127.0.0.1',port});
 if(register){
  const connect=async(attempt:number)=>{
   try{app.log.info({webhook:await register()},'Telegram setup');}
   catch{
    app.log.warn('Telegram setup failed');
    if(attempt<5)setTimeout(()=>void connect(attempt+1),5000*2**attempt).unref();
   }
  };
  void connect(0);
 }
}catch(e){console.error(e);await app.close();process.exitCode=1;}
for(const sig of ['SIGINT','SIGTERM'] as const)process.once(sig,()=>void app.close());
