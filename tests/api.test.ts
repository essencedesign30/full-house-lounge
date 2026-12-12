import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createSqliteStore } from '../src/server/sqlite.ts';
import { createPreviewServer } from '../src/server/preview.ts';
import type { Store } from '../src/server/store.ts';
import type { AddressInfo } from 'node:net';
async function start(store:Store){
 const server=createPreviewServer(store);
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
 const get=(path:string,opts?:RequestInit)=>fetch(base+path,opts);
 const post=(body:unknown)=>get('/api/attempt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const close=async()=>{await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));await store.close();};
 return {get,post,close};
}
test('calculator endpoints validate input and do not create training attempts',async()=>{
 const instance=await start(createSqliteStore(':memory:'));
 const calc=(kind:string,body:unknown)=>instance.get('/api/calculator/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 try{
  const odds=await calc('pot-odds',{potBefore:12000,opponentBet:6000,callCost:6000});assert.equal(odds.status,200);assert.equal((await odds.json()).requiredEquity,.25);
  const invalid=await calc('pot-odds',{potBefore:12,opponentBet:6,callCost:7});assert.equal(invalid.status,400);assert.equal((await invalid.json()).error,'INVALID_CALCULATION');
  const pots=await calc('side-pots',{button:3,unit:1,players:[{contribution:3000,rank:1,folded:false},{contribution:8000,rank:3,folded:false},{contribution:8000,rank:2,folded:false}]});assert.equal(pots.status,200);assert.equal((await pots.json()).totalAwarded,19000);
  const table=await calc('table',{board:['3s','8s','Qh','2d','As'],players:[['Js','7s'],['Qc','Kd']]});assert.equal(table.status,200);assert.deepEqual((await table.json()).leaders,[1]);
  const duplicate=await calc('table',{board:['3s','8s','Qh'],players:[['3s','7s'],['Qc','Kd']]});assert.equal(duplicate.status,400);
  assert.equal((await (await instance.get('/api/progress')).json()).attemptCount,0);
 }finally{await instance.close();}
});
test('HTTP cycle, legal actions, idempotency, persistence across server restart',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fhl-a-'));
 let instance:Awaited<ReturnType<typeof start>>|undefined;
 try{
  const path=join(dir,'test.sqlite');
  instance=await start(createSqliteStore(path));
  const home=await instance.get('/');assert.equal(home.status,200);assert.match(await home.text(),/preview.js/);
  const lesson=await (await instance.get('/api/lesson')).json();
  assert.equal(lesson.practice.opponentCards,undefined);assert.equal(lesson.practice.analysis,undefined);
  assert.deepEqual((await (await instance.get('/api/progress')).json()).attemptCount,0);
  const input={attemptId:randomUUID(),scenarioId:lesson.practice.id,version:1,action:'call'};
  assert.equal((await instance.post({...input,action:'raise'})).status,400);
  assert.equal((await instance.post({...input,version:2})).status,400);
  assert.equal((await instance.post({...input,attemptId:'broken'})).status,400);
  const responses=await Promise.all([instance.post(input),instance.post(input)]);
  assert.deepEqual(responses.map(r=>r.status),[200,200]);const result=await responses[0].json();
  assert.equal(result.grade,'disputable');assert.ok(result.assessment.risk);assert.deepEqual(result.opponentCards,['Qd','Jd']);
  assert.equal((await instance.post({...input,action:'fold'})).status,409);
  const progress=await (await instance.get('/api/progress')).json();assert.equal(progress.attemptCount,1);assert.equal(progress.completed,true);
  assert.equal((await instance.get('/api/lesson',{headers:{Origin:'https://evil.example'}})).status,403);
  assert.equal((await instance.get('/src/content/river-v1.json')).status,404);
  await instance.close();instance=undefined;
  instance=await start(createSqliteStore(path));
  const restored=await (await instance.get('/api/progress')).json();assert.equal(restored.attemptCount,1);assert.deepEqual(restored.lastResult,result);
  const second=await instance.post({...input,attemptId:randomUUID(),action:'fold'});assert.equal((await second.json()).grade,'optimal');
  assert.equal((await (await instance.get('/api/progress')).json()).attemptCount,2);
 }finally{if(instance)await instance.close();await rm(dir,{recursive:true,force:true});}
});
