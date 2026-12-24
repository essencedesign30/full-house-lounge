import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac,randomUUID } from 'node:crypto';
import { createAuth,verifyTelegramInitData } from '../src/server/auth.ts';
import { createSqliteStore } from '../src/server/sqlite.ts';
import { createPreviewServer } from '../src/server/preview.ts';
import { DatabaseSync } from 'node:sqlite';
import { readFile,mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
const token='123456:test-only-token',secret='development-test-session-secret-32-bytes';
function signed(id:number,stamp:number){
 const params=new URLSearchParams({auth_date:String(stamp),query_id:'test-query',user:JSON.stringify({id,first_name:'Test'})});
 const text=[...params].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+'='+v).join('\n');
 const key=createHmac('sha256','WebAppData').update(token).digest();
 params.set('hash',createHmac('sha256',key).update(text).digest('hex'));return params.toString();
}
test('Telegram HMAC, timestamp, duplicate key, identity and bearer expiration',()=>{
 const now=1800000000,raw=signed(12345,now);
 assert.equal(verifyTelegramInitData(raw,token,now).userId,'tg:12345');
 assert.equal(verifyTelegramInitData(raw,token,now).nickname,'Test');
 assert.throws(()=>verifyTelegramInitData(raw.replace('Test','Other'),token,now));
 assert.throws(()=>verifyTelegramInitData(raw.replace('12345','54321'),token,now));
 assert.throws(()=>verifyTelegramInitData(raw,token,now+301));
 assert.throws(()=>verifyTelegramInitData(signed(12345,now+31),token,now));
 assert.throws(()=>verifyTelegramInitData(raw+'&auth_date='+now,token,now));
 assert.throws(()=>createAuth({mode:'telegram',botToken:token,sessionSecret:'short'}));
 const auth=createAuth({mode:'telegram',botToken:token,sessionSecret:secret}),session=auth.login(raw,now);
 assert.equal(auth.identify('Bearer '+session.token,now),'tg:12345');
 assert.equal(auth.identify('Bearer '+session.token+'x',now),null);
 assert.equal(auth.identify('Bearer '+session.token,now+1800),null);
 assert.equal(auth.identify(undefined,now),null);
});
test('telegram mode HTTP rejects unauthorized/forged, isolates two players and ignores supplied userId',async()=>{
 const store=createSqliteStore(':memory:');
 const server=createPreviewServer(store,createAuth({mode:'telegram',botToken:token,sessionSecret:secret}));
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 const req=(path:string,body?:unknown,bearer?:string)=>fetch(base+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(bearer?{Authorization:'Bearer '+bearer}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 try{
  assert.equal((await req('catalog')).status,401);
  assert.equal((await req('calculator/pot-odds',{potBefore:12,opponentBet:6,callCost:6})).status,401);
  assert.equal((await req('auth/telegram',{initData:'fake'})).status,401);
  const now=Math.floor(Date.now()/1000);
  const a=await (await req('auth/telegram',{initData:signed(111,now)})).json(),b=await (await req('auth/telegram',{initData:signed(222,now)})).json();
  assert.ok(a.token&&b.token&&a.token!==b.token);
  const lesson=await (await req('lesson/position',undefined,a.token)).json();
  assert.equal(lesson.practice.correct,undefined);assert.equal(lesson.practice.opponentCards,undefined);
  const input={attemptId:randomUUID(),scenarioId:'position-practice',version:1,action:'opponent',userId:'tg:222'};
  const outcome=await req('attempt',input,a.token);assert.equal(outcome.status,200);assert.equal((await outcome.json()).grade,'optimal');
  assert.equal((await (await req('progress',undefined,a.token)).json()).attemptCount,1);
  assert.equal((await (await req('progress',undefined,b.token)).json()).attemptCount,0);
  assert.equal((await req('attempt',input,b.token)).status,200);
  assert.equal((await (await req('progress',undefined,b.token)).json()).attemptCount,1);
 }finally{await new Promise<void>(resolve=>server.close(()=>resolve()));await store.close();}
});
test('migration preserves A attempt and accepts B answer',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fhl-migrate-')),path=join(dir,'old.sqlite');
 try{
  const db=new DatabaseSync(path);db.exec(await readFile(new URL('../src/server/migrations/001.sql',import.meta.url),'utf8'));
  db.prepare('INSERT INTO users VALUES (?,?)').run('local-demo','player');
  db.prepare('INSERT INTO attempts VALUES (?,?,?,?,?,?,?)').run('local-demo','a-old','river-practice',1,'call',JSON.stringify({grade:'error'}),'2026-01-01T00:00:00Z');db.close();
  const store=createSqliteStore(path);
  assert.equal((await store.history('local-demo')).length,1);
  await store.save({userId:'local-demo',input:{attemptId:'b-new',scenarioId:'position-practice',version:1,action:'opponent'},result:{grade:'optimal'} as never,createdAt:'2026-01-02T00:00:00Z'});
  assert.equal((await store.history('local-demo')).length,2);await store.close();
  const reopened=createSqliteStore(path);assert.equal((await reopened.history('local-demo')).length,2);await reopened.close();
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('The personal ASCII frame follows the verified Telegram ID even when names match',()=>{
 const now=1800000000;
 const options={mode:'telegram' as const,botToken:token,sessionSecret:secret};
 const auth=createAuth({...options,signatureTelegramId:'12345'});
 const owner=auth.login(signed(12345,now),now).player;
 const other=auth.login(signed(54321,now),now).player;
 assert.equal(owner.nickname,other.nickname);
 assert.equal(owner.signatureFrame,true);
 assert.equal(other.signatureFrame,undefined);
 assert.equal(createAuth(options).login(signed(12345,now),now).player.signatureFrame,undefined);
});

test('Mercury is granted only to the configured developers, ASCII remains personal',()=>{
 const now=1800000000;
 const auth=createAuth({mode:'telegram',botToken:token,sessionSecret:secret,signatureTelegramId:'12345',developerTelegramIds:['54321']});
 assert.equal(auth.login(signed(12345,now),now).player.developerFrame,true);
 assert.equal(auth.login(signed(12345,now),now).player.developerFrameVariant,'essence');
 const second=auth.login(signed(54321,now),now).player;
 assert.equal(second.developerFrame,true);
 assert.equal(second.developerFrameVariant,'saturnalia');
 assert.equal(second.signatureFrame,undefined);
 assert.equal(auth.login(signed(99999,now),now).player.developerFrame,undefined);
});
