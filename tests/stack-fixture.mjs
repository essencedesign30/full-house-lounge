import { randomBytes,createHmac } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { readFile,readdir } from 'node:fs/promises';
import { createApiServer } from '../src/server/app.ts';
import { createAuth } from '../src/server/auth.ts';
import { pgSandbox } from './pg-sandbox.ts';
import assert from 'node:assert/strict';

// All Telegram inputs here are generated for an isolated, local-only test origin.
export async function stackFixture(){
 const {db,cleanup}=await pgSandbox();
 const botToken=randomBytes(32).toString('hex'), sessionSecret=randomBytes(32).toString('hex');
 const auth=createAuth({mode:'telegram',botToken,sessionSecret});
 const app=createApiServer(db,auth),user='tg:98765';
 const stop=async()=>{try{await app.close();}finally{await cleanup();}};
 try{
  await db.ensureUser(user);
  await db.club(async q=>{
   await q("UPDATE users SET role='manager' WHERE id=?",user);
   await q("UPDATE pilot_registrations SET player_id=? WHERE player_id='local-demo'",user);
  });
  const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id:98765,username:'ClubTester'})});
  const key=createHmac('sha256','WebAppData').update(botToken).digest();
  params.set('hash',createHmac('sha256',key).update([...params].map(([k,v])=>k+'='+v).join('\n')).digest('hex'));
  const initData=params.toString();
  const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  const sdk=/https:\/\/telegram\.org\/js\/telegram-web-app\.js\?\d+/;
  assert(html.search(sdk)>=0 && html.search(sdk)<html.indexOf('type="module"'));
  app.get('/',(_,res)=>res.type('text/html').send(html.replace(sdk,'/test-sdk.js')));
  app.get('/test-sdk.js',(_,res)=>res.type('text/javascript').send('window.Telegram={WebApp:{initData:'+JSON.stringify(initData)+',ready(){document.documentElement.dataset.tgReady="yes"}}};'));
  let gzip=gzipSync(html).length, introBytes=0;
  for(const name of await readdir(new URL('../dist/assets/',import.meta.url))){
   const bytes=await readFile(new URL('../dist/assets/'+name,import.meta.url));
   if(html.includes('/assets/'+name)||name.startsWith('club-')){
    if(name.startsWith('fhl-intro-')&&name.endsWith('.mp4'))introBytes+=bytes.length;
    else gzip+=gzipSync(bytes).length;
   }
   app.get('/assets/'+name,(_,res)=>res.type(name.endsWith('.css')?'text/css':name.endsWith('.webp')?'image/webp':name.endsWith('.mp4')?'video/mp4':'text/javascript').send(bytes));
  }
  const url=await app.listen({host:'127.0.0.1',port:0});
  assert.equal((await fetch(url+'/api/club/manage')).status,401);
  assert.equal((await fetch(url+'/api/club',{headers:{origin:'https://invalid.example'}})).status,403);
  const authRes=await fetch(url+'/api/auth/telegram',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({initData})});
  assert.equal(authRes.status,200);
  const login=await authRes.text();gzip+=gzipSync(login).length;
  for(const path of ['health','catalog','progress','club']){
   const response=await fetch(url+'/api/'+path,{headers:{Authorization:'Bearer '+JSON.parse(login).token}});
   assert.equal(response.status,200);gzip+=gzipSync(await response.text()).length;
  }
  console.log('Initial application assets and API, gzip excluding Telegram SDK/HTTP headers and startup video:',gzip,'bytes');
  console.log('Startup video (separate media budget):',introBytes,'bytes');
  assert(gzip<250000,'Application shell must remain below 250 KB gzip');
  assert(introBytes>0&&introBytes<3000000,'Startup video must fit its separate 3 MB media budget');
  return {url,stop,attempts:async()=> (await db.history(user)).length};
 }catch(error){await stop();throw error;}
}
