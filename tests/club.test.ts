import {clubApi} from '../src/server/club.ts';
import test,{type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createSqliteStore } from '../src/server/sqlite.ts';
import { createAuth } from '../src/server/auth.ts';
import { api } from '../src/server/api.ts';
import { type Store } from '../src/server/store.ts';
import { tournamentStats } from '../src/core/club.ts';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pgURL=process.env.FHL_TEST_DATABASE_URL;
async function setup(t:TestContext,pg:boolean){
 let db:Store;
 if(pg&&pgURL){
  const {pgSandbox}=await import('./pg-sandbox.ts');
  const fixture=await pgSandbox();
  db=fixture.db;
  t.after(async()=>{try{await db.close();}finally{await fixture.cleanup();}});
 }else{
  db=createSqliteStore(':memory:');t.after(()=>db.close());
 }
 const user=(id:string)=>async(path='',body?:unknown,expected=200)=>{
  // Identity is supplied by the auth boundary, never by the client payload.
  const auth={...createAuth({mode:'dev'}),identify:()=>id};
  const r=await api(db,body?'POST':'GET','/api/club'+path,body,auth);
  assert.equal(r.status,expected,JSON.stringify(r.body).slice(0,200));
  return r.body as any;
 };
 return {db,user,staff:async(id='tg:100',role='manager')=>{
   await db.ensureUser(id);await db.club(q=>q('UPDATE users SET role=? WHERE id=?',role,id));return user(id);
 }};
}
const draft=()=>({id:randomUUID(),action:'create',templateId:'turbo',capacity:1,startsAt:new Date(Date.now()+900000).toISOString()});
const sample={place:1,knockouts:0,reentries:1,extraChips:5000,points:9.75};
for(const pg of pgURL?[false,true]:[false]){
 const tag=pg?'PostgreSQL':'SQLite';
 test(tag+' shared timer serializes two controllers and survives automatic transitions',async t=>{
  const {db,staff,user}=await setup(t,pg);
  const event=draft(),manager=await staff();
  await manager('/manage/event',event);
  const eventId=event.id;
  await user('tg:200')('/manage/clock',{eventId,action:'read'},403);
  let now=Date.now();
  const command=async(action:string,params={},expected=200)=>{
   const result=await clubApi(db,'tg:100',false,'POST','/api/club/manage/clock',{eventId,action,...params},()=>now,true);
   if(expected)assert.equal(result.status,expected,JSON.stringify(result.body));
   return {status:result.status,clock:(result.body as any).clock};
  };
  const initial=(await command('read')).clock;
  const rows=[{sb:50,bb:100,ante:0,min:1},{rest:true,min:1},{sb:100,bb:200,ante:100,min:1}];
  const saved=(await command('save',{version:initial.version,config:{rows,theme:'ghost',ante:true}})).clock;
  const running=(await command('play',saved)).clock;
  now+=65000;
  await command('pause',running,409);
  const paused=(await command('pause',{...running,index:1})).clock;
  assert.equal(paused.left,55000);
  now+=180000;
  assert.deepEqual((await command('read')).clock,paused);
  const resumed=(await command('play',paused)).clock;
  assert.equal(resumed.at,now+55000);
  const results=await Promise.all([command('next',resumed,0),command('next',resumed,0)]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  const final=(await command('read')).clock;
  assert.equal(final.index,2);
  assert.equal(final.config.ante,true);
  await command('reset',final);
  assert.equal((await command('read')).clock.phase,'ready');
 });
 test(tag+' cover selection only changes the artwork and survives edit and copy',async t=>{
  const {staff,user}=await setup(t,pg);
  const manager=await staff(),event=draft();
  const cover=(data:any,id:string)=>data.events.find((e:any)=>e.id===id).rules;
  await manager('/manage/event',{...event,coverId:'unknown'},400);
  await manager('/manage/event',{...event,templateId:'intro',coverId:'classic'},400);
  const original=cover(await manager('/manage/event',{...event,coverId:'mystery-bounty'}),event.id);
  assert.equal(original.coverId,'mystery-bounty');
  assert.equal(original.name,'Турбо');
  await manager('/manage/event',{...event,action:'edit',coverId:'ghost-seat',revision:1});
  const copy={...draft(),action:'copy',sourceId:event.id,revision:2};
  await manager('/manage/event',copy);
  const player=await user('tg:105')();
  for(const id of [event.id,copy.id])assert.deepEqual(cover(player,id),{...original,coverId:'ghost-seat'});
 });
 test(tag+' standings use completed tournaments, shared places and separate demo accounts',async t=>{
  const {db,user}=await setup(t,pg);
  assert.deepEqual((await user('local-demo')()).standing,{rank:1,players:3,points:165});
  assert.deepEqual((await user('tg:101')()).standing,{rank:null,players:0,points:null});
  await db.club(async q=>{
   await q("UPDATE pilot_results SET points100=5000");
  });
  assert.deepEqual((await user('pilot:vera')()).standing,{rank:1,players:3,points:100});
  await db.club(async q=>{
   await q("UPDATE pilot_results SET points100=0 WHERE registration_id IN (SELECT id FROM pilot_registrations WHERE player_id='local-demo')");
  });
  assert.deepEqual((await user('local-demo')()).standing,{rank:3,players:3,points:0});
  await db.club(async q=>{
   await q("UPDATE pilot_results SET points100=NULL WHERE registration_id IN (SELECT id FROM pilot_registrations WHERE player_id='local-demo')");
  });
  assert.deepEqual((await user('local-demo')()).standing,{rank:null,players:2,points:null});
  await db.club(async q=>{await q('UPDATE pilot_events SET finished_at=NULL');});
  assert.deepEqual((await user('pilot:vera')()).standing,{rank:null,players:0,points:null});
 });
 test(tag+' role checks, template snapshots, editing, copy without roster and audit',async t=>{
  const {db,user,staff}=await setup(t,pg),player=user('tg:101'),manager=await staff(),event=draft();
  await player('/manage',undefined,403);
  for(const path of ['event','booking','finish','result'])await player('/manage/'+path,{...event,role:'owner',userId:'tg:100'},403);
  for(const role of ['owner','administrator'])assert.equal((await (await staff('tg:8'+role.length,role))('/manage')).manage,true);
  await manager('/manage/event',{...event,capacity:0},400);
  await manager('/manage/event',{...event,startsAt:'invalid'},400);
  await manager('/manage/event',event);await manager('/manage/event',event,409);
  await player('/booking',{eventId:event.id,eventRevision:1,revision:0,action:'register',userId:'tg:102'});
  const data=await player(),mine=data.events.find((e:any)=>e.id===event.id);
  assert.equal(mine.mine.status,'pending');assert.equal(mine.available,0);
  assert(!('players' in mine));assert(!('audit' in data));assert(!('templates' in data));assert(!JSON.stringify(data).includes('tg:'));
  await user('tg:102')('/booking',{eventId:event.id,action:'cancel',id:mine.mine.id,revision:1},404);
  await player('/booking',{eventId:event.id,action:'confirm',revision:1},403);
  const edit={...event,action:'edit',capacity:12,revision:1};
  await manager('/manage/event',edit);await manager('/manage/event',edit,409);
  const copy={...draft(),action:'copy',sourceId:event.id,templateId:'intro',revision:2};
  const result=await manager('/manage/event',copy),cloned=result.events.find((e:any)=>e.id===copy.id);
  assert.equal(cloned.rules.id,'turbo');assert.equal(cloned.players.length,0);assert.equal(result.audit.length,3);
  assert.equal((await db.club(q=>q('SELECT * FROM pilot_audit WHERE action=?','edit')))[0].actor_id,'tg:100');
  await db.club(q=>q("UPDATE users SET role='player' WHERE id=?",'tg:100'));
  await manager('/manage',undefined,403);
 });
 test(tag+' simultaneous last seat, cancellation, stale changes, attendance and capacity floor',async t=>{
  const {user,staff}=await setup(t,pg),manager=await staff(),event=draft();await manager('/manage/event',event);
  const book={eventId:event.id,revision:0,action:'register',eventRevision:1};
  const players=[user('tg:101'),user('tg:102')];
  const outcomes=await Promise.all(players.map(async p=>{try{await p('/booking',book);return true;}catch(err:any){if(err.actual===409&&err.message.includes('мест'))return false;throw err;}}));
  assert.equal(outcomes.filter(Boolean).length,1);
  const win=players[outcomes.indexOf(true)],other=players[outcomes.indexOf(false)];
  await win('/booking',book,409);await win('/booking',{...book,action:'cancel',revision:1});
  await other('/booking',book);await manager('/manage/event',{...event,action:'edit',capacity:2,revision:1});
  await win('/booking',{...book,revision:2},409);await win('/booking',{...book,revision:2,eventRevision:2});
  await manager('/manage/event',{...event,action:'edit',capacity:1,revision:2},409);
  const r=(await other()).events.find((e:any)=>e.id===event.id).mine;
  const change=(action:string,revision:number,status=200)=>manager('/manage/booking',{eventId:event.id,id:r.id,revision,action},status);
  await change('attend',1,409);await change('confirm',1);await change('confirm',1,409);await change('attend',2);
  await change('cancel',3,409);await change('undo',3);await change('cancel',4);
  assert.equal((await other()).events.find((e:any)=>e.id===event.id).mine.status,'cancelled');
  await manager('/manage/finish',{eventId:event.id,revision:2,attended:1,reserved:1},409);
 });
 test(tag+' finish freezes attendance, individual results are event-specific, editable and private',async t=>{
  const {db,user,staff}=await setup(t,pg),manager=await staff(),me=user('local-demo');
  const list=(await me()).events,finished=list.filter((e:any)=>e.finishedAt),live=list.find((e:any)=>e.started&&!e.finishedAt);
  assert.deepEqual(finished.map((e:any)=>e.mine.stats.points),[65,100]);
  const finish={eventId:live.id,revision:1,attended:3,reserved:3};
  const save={eventId:live.id,id:live.mine.id,revision:1,stats:sample};
  await manager('/manage/result',save,409);
  await manager('/manage/finish',{...finish,attended:2},409);
  await manager('/manage/finish',finish);await manager('/manage/finish',finish,409);
  await manager('/manage/booking',{...save,action:'undo'},409);
  await manager('/manage/result',{...save,id:finished[0].mine.id},404);
  await manager('/manage/result',{...save,stats:{...sample,place:4}},400);
  const data=await manager('/manage/result',save);
  await manager('/manage/result',save,409);
  const other=data.events.find((e:any)=>e.id===live.id).players.find((r:any)=>r.id!==live.mine.id);
  await manager('/manage/result',{...save,id:other.id},409);
  await manager('/manage/result',{...save,revision:2,stats:{...sample,knockouts:null,points:0}});
  const draftEvent=data.events.find((e:any)=>e.id===live.id);
  const publish={eventId:live.id,revision:draftEvent.revision};
  assert.equal((await me()).events.find((e:any)=>e.id===live.id).mine.stats,null);
  await manager('/manage/publish',publish,409);
  await user('tg:777')('/manage/publish',publish,403);
  let place=2;
  for(const p of draftEvent.players.filter((p:any)=>p.id!==live.mine.id)){
   await manager('/manage/result',{...save,id:p.id,revision:p.revision,stats:{...sample,place:place++,points:10}});
  }
  await manager('/manage/publish',publish);
  await manager('/manage/publish',publish,409);
  const ranking=(await me()).ranking;
  assert.ok(ranking.some((r:any)=>r.key!=='all'&&r.players.some((p:any)=>p.mine)));
  assert.equal(ranking.find((r:any)=>r.key==='all').players.find((p:any)=>p.mine).games,3);
  const updated=(await me()).events;
  assert.deepEqual(updated.filter((e:any)=>e.finishedAt).map((e:any)=>e.mine.stats.points),[65,100,0]);
  assert.equal(updated.find((e:any)=>e.id===live.id).mine.stats.knockouts,null);
  assert.equal((await user('tg:777')()).events.find((e:any)=>e.id===live.id).mine,null);
  const audit=await db.club(q=>q("SELECT * FROM pilot_audit WHERE action='correct'"));
  assert.equal(JSON.parse(String(audit[0].before_json)).points,9.75);
  assert.equal(JSON.parse(String(audit[0].after_json)).points,0);
 });
}
test('result validation preserves missing fields and zero, guards malformed values',()=>{
 assert.equal(tournamentStats(sample,3).points100,975);
 for(const [k,v] of [['place',0],['reentries',-1],['points',1.001],['points',NaN],['extraChips','foo'],['knockouts',0.5]] as const)
  assert.throws(()=>tournamentStats({...sample,[k]:v},3));
 assert.throws(()=>tournamentStats({place:null,knockouts:null,extraChips:null,reentries:null,points:null},3));
});
test('existing SQLite reopens without duplicating participants or dropping results',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'fhl-club-')),file=join(folder,'pilot.sqlite');
 try{
  for(let i=0;i<2;i++){
   const db=createSqliteStore(file);
   try{
    assert.equal((await db.club(q=>q('SELECT * FROM pilot_results'))).length,6);
    if(!i)await db.club(q=>q('UPDATE pilot_results SET points100=11000'));
    else assert.equal((await db.club(q=>q('SELECT points100 FROM pilot_results')))[0].points100,11000);
   }finally{await db.close();}
  }
 }finally{await rm(folder,{recursive:true,force:true});}
});

import { countdownParts } from '../web/tournament.js';
test('Countdown keeps whole hours across dates, rounds up and never goes negative',()=>{
 const now=100000;
 assert.deepEqual(countdownParts(now+105*3600000+63000,now),['105','01','03']);
 assert.deepEqual(countdownParts(now+1,now),['00','00','01']);
 assert.deepEqual(countdownParts(now,now),['00','00','00']);
 assert.deepEqual(countdownParts(now-1000,now),['00','00','00']);
});

test('Local desktop publishes, edits and archives tournaments through the club API',async t=>{
 const {db}=await setup(t,false);
 const auth=createAuth({mode:'dev',demoManager:true});
 const call=(path:string,body?:unknown)=>api(db,body?'POST':'GET','/api/club'+path,body,auth);
 const event={...draft(),desktop:true,name:'Турнир из панели',entryRub:3456,registration:0,coverId:'ghost-seat'};
 const path='/manage/event';
 assert.equal((await api(db,'POST','/api/club'+path,event,createAuth({mode:'dev'}))).status,403);
 assert.equal((await call(path,{...event,entryRub:-1})).status,400);
 assert.equal((await call(path,event)).status,200);
 const lookup=async()=>((await call('')).body as any).events.find((e:any)=>e.id===event.id);
 const first=await lookup();
 assert.equal(first.rules.name,event.name);
 assert.equal(first.announcement.entryRub,3456);
 assert.equal(first.rules.coverId,event.coverId);
 assert.equal(first.open,true);
 const edit={...event,action:'edit',registration:1,revision:first.revision};
 assert.equal((await call(path,edit)).status,200);
 assert.equal((await call(path,edit)).status,409);
 const closed=await lookup();
 assert.equal(closed.open,false);
 assert.equal((await call('/booking',{eventId:event.id,action:'register',revision:0,eventRevision:closed.revision})).status,409);
 assert.equal((await call('/manage/archive',{id:event.id,revision:closed.revision})).status,200);
 assert.equal(await lookup(),undefined);
});

test('Local tournament card adds a confirmed guest and respects the last seat',async t=>{
 const {db}=await setup(t,false);
 const auth=createAuth({mode:'dev',demoManager:true});
 const call=(path:string,body:unknown)=>api(db,'POST','/api/club/manage/'+path,body,auth);
 const event=draft();
 const result=await call('event',event);
 const current=(result.body as any).events.find((e:any)=>e.id===event.id);
 const guest={name:'Алексей',eventId:event.id,revision:current.revision};
 assert.equal((await call('guest',{...guest,name:' '})).status,400);
 const added=await call('guest',guest);
 assert.equal(added.status,200);
 const table=(added.body as any).events.find((e:any)=>e.id===event.id);
 assert.equal(table.available,0);
 assert.equal(table.players[0].label,'Алексей');
 assert.equal(table.players[0].status,'confirmed');
 assert.equal((await call('guest',guest)).status,409);
 const attended=await call('booking',{id:table.players[0].id,eventId:event.id,action:'attend',revision:table.players[0].revision});
 assert.equal((attended.body as any).events.find((e:any)=>e.id===event.id).attended,1);
});

test('Local seats recalculate chips, restore players and publish final places privately',async t=>{
 const {db}=await setup(t,false);
 const auth=createAuth({mode:'dev',demoManager:true});
 const call=async(path='',body?:unknown)=>api(db,body?'POST':'GET','/api/club/manage'+path,body,auth);
 const current=async()=>((await call()).body as any).events.find((e:any)=>e.started&&!e.finishedAt&&e.attended===3);
 const e=await current();
 const [a,b,c]=e.players;
 const move=async(id:string,out:boolean,reentries=0)=>{
  const p=(await current()).players.find((p:any)=>p.id===id);
  return call('/seat',{eventId:e.id,id,revision:p.revision,out,reentries,rebuy:1,addon:250});
 };
 assert.equal((await move(a.id,true)).status,200);
 assert.equal((await current()).chips,e.rules.stack*4+250);
 await move(b.id,true);
 assert.equal((await move(c.id,true)).status,409);
 await move(a.id,true,1);
 let players=(await current()).players;
 assert.equal(players.find((p:any)=>p.id===a.id).seat.out,false);
 assert.equal(players.find((p:any)=>p.id===b.id).seat.place,3);
 assert.equal(players.find((p:any)=>p.id===c.id).seat.place,null);
 await move(a.id,true,1);
 const result=await call('/finish',{eventId:e.id,revision:e.revision,attended:3,reserved:3});
 assert.equal(result.status,200);
 players=(result.body as any).events.find((t:any)=>t.id===e.id).players;
 assert.equal(players.find((p:any)=>p.id===c.id).stats.place,1);
 const player=(await api(db,'GET','/api/club',undefined,auth)).body as any;
 assert.equal(player.profiles,undefined);
 const mine=player.events.find((t:any)=>t.id===e.id);
 assert.equal(mine.players,undefined);
 assert.equal(mine.mine.stats,null);
});
test('A saved local profile can be booked again without duplicating identity',async t=>{
 const {db}=await setup(t,false);
 await db.ensureUser('tg:123456');
 await db.saveProfile!('tg:123456','ace','Иван');
 const auth=createAuth({mode:'dev',demoManager:true});
 const call=(path:string,body:unknown)=>api(db,'POST','/api/club/manage/'+path,body,auth);
 const event=draft();
 const result=(await call('event',event)).body as any;
 assert.equal(result.profiles.find((p:any)=>p.telegramId==='123456').nickname,'ace');
 const payload={eventId:event.id,playerId:'tg:123456',revision:result.events.find((t:any)=>t.id===event.id).revision};
 const booked=await call('guest',payload);
 assert.equal(booked.status,200);
 assert.equal((booked.body as any).events.find((t:any)=>t.id===event.id).players[0].label,'Иван');
 assert.equal((await call('guest',payload)).status,409);
});

test('Local seating balances tables, swaps positions, rejects stale edits and releases busts',async t=>{
 const {db}=await setup(t,false);
 const auth=createAuth({mode:'dev',demoManager:true});
 const call=async(path='',body?:unknown)=>api(db,body?'POST':'GET','/api/club/manage'+path,body,auth);
 const current=async()=>((await call()).body as any).events.find((e:any)=>e.started&&!e.finishedAt&&e.attended===3);
 const e=await current();
 const move=async(action:string,params={})=>call('/seating',{eventId:e.id,revision:(await current()).layout.revision,action,...params});
 assert.equal((await move('layout',{count:1,size:2})).status,200);
 assert.equal((await move('auto')).status,409);
 assert.equal((await move('layout',{count:2,size:2})).status,200);
 assert.equal((await move('auto')).status,200);
 const placed=await current();
 const [a,b,c]=placed.players;
 assert.equal(new Set(placed.players.map((p:any)=>p.position.table)).size,2);
 assert.equal(new Set(placed.players.map((p:any)=>JSON.stringify(p.position))).size,3);
 assert.equal((await move('move',{id:a.id,...b.position})).status,409);
 assert.equal((await move('swap',{id:a.id,other:b.id,...b.position})).status,200);
 const after=await current();
 assert.deepEqual(after.players.find((p:any)=>p.id===a.id).position,b.position);
 assert.deepEqual(after.players.find((p:any)=>p.id===b.id).position,a.position);
 assert.equal((await move('clear',{revision:placed.layout.revision})).status,409);
 assert.equal((await move('layout',{count:1,size:2})).status,409);
 await move('remove',{id:c.id});
 await move('fill');
 assert.deepEqual((await current()).players.find((p:any)=>p.id===a.id).position,b.position);
 const player=(await api(db,'GET','/api/club',undefined,auth)).body as any;
 const mine=player.events.find((t:any)=>t.id===e.id);
 assert.ok(mine.mine.position);
 assert.equal(mine.players,undefined);
 assert.equal(mine.layout,undefined);
 assert.equal((await call('/seat',{eventId:e.id,id:mine.mine.id,revision:mine.mine.revision,out:true,rebuy:0,reentries:0,addon:0})).status,200);
 assert.equal((await current()).mine.position,undefined);
 assert.equal((await move('move',{id:mine.mine.id,...mine.mine.position})).status,409);
});

test('Pending applications cannot be seated and cancellation frees the seat',async t=>{
 const {db}=await setup(t,false);
 const auth=createAuth({mode:'dev',demoManager:true});
 const call=async(path:string,body:any)=>api(db,'POST','/api/club'+path,body,auth);
 const event=draft();
 const find=(r:any)=>r.body.events.find((e:any)=>e.id===event.id);
 const created=find(await call('/manage/event',event));
 const pending=find(await call('/booking',{eventId:event.id,eventRevision:created.revision,revision:0,action:'register'})).mine;
 const req={action:'move',eventId:event.id,revision:0,id:pending.id,table:1,seat:2};
 assert.equal((await call('/manage/seating',req)).status,409);
 const confirmed=find(await call('/manage/booking',{action:'confirm',eventId:event.id,id:pending.id,revision:pending.revision})).mine;
 assert.equal((await call('/manage/seating',req)).status,200);
 const cancelled=find(await call('/booking',{action:'cancel',eventId:event.id,revision:confirmed.revision}));
 assert.equal(cancelled.mine.position,undefined);
});

test('Local Telegram journal tracks confirmations, seat changes, first start and personal results',async t=>{
 const {db}=await setup(t,false);
 const auth=createAuth({mode:'dev',demoManager:true});
 const call=async(path:string,body?:unknown)=>{
  const reply=await api(db,body?'POST':'GET','/api/club'+path,body,auth);
  assert.equal(reply.status,200,JSON.stringify(reply.body).slice(0,120));
  return reply.body as any;
 };
 const journal=async()=> (await call('/manage/notifications')).messages as {kind:string;body:string;delivery:string}[];
 const e=draft();
 const find=(r:any)=>r.events.find((t:any)=>t.id===e.id);
 const created=find(await call('/manage/event',e));
 const pending=find(await call('/booking',{eventId:e.id,eventRevision:created.revision,revision:0,action:'register'})).mine;
 assert.equal((await journal()).length,0);
 await call('/manage/booking',{action:'confirm',eventId:e.id,id:pending.id,revision:pending.revision});
 const move={action:'move',eventId:e.id,id:pending.id,table:1,seat:2};
 await call('/manage/seating',{...move,revision:0});
 await call('/manage/seating',{...move,revision:1});
 await call('/manage/seating',{...move,seat:3,revision:2});
 await call('/manage/start',{eventId:e.id});
 await call('/manage/start',{eventId:e.id});
 const rows=await journal();
 assert.deepEqual(rows.map(r=>r.kind),['start','seat','seat','confirm']);
 assert.ok(rows.every(r=>r.delivery==='preview'));
 assert.match(rows[0].body,/Стол 1 · Место 3/);
 const active=(await call('/manage')).events.find((t:any)=>t.started&&!t.finishedAt&&t.attended===3);
 const finished=await call('/manage/finish',{eventId:active.id,revision:active.revision,reserved:3,attended:3});
 const p=finished.events.find((t:any)=>t.id===active.id).players[0];
 for(const revision of [p.revision,p.revision+1]){
  await call('/manage/result',{eventId:active.id,id:p.id,revision,stats:sample});
 }
 assert.equal((await journal()).length,4);
 const finalEvent=finished.events.find((t:any)=>t.id===active.id);
 for(const [i,row] of finalEvent.players.slice(1).entries())await call('/manage/result',{eventId:active.id,id:row.id,revision:row.revision,stats:{...sample,place:i+2}});
 await call('/manage/publish',{eventId:active.id,revision:finalEvent.revision});
 await call('/manage/result',{eventId:active.id,id:p.id,revision:p.revision+2,stats:{...sample,points:50}});
 assert.equal((await journal()).length,7);
 assert.ok((await journal()).some(r=>r.body.includes('Место · 1')));
 assert.equal((await api(db,'GET','/api/club/manage/notifications',undefined,createAuth({mode:'dev'}))).status,403);
});

test('Local delivery targets only the configured private chat and cannot replay previews',async t=>{
 const {db}=await setup(t,false);
 const {localTelegram,dispatchOne}=await import('../src/server/local-notifications.ts');
 const settings=localTelegram({FHL_LOCAL_SEND:'yes',FHL_LOCAL_BOT_TOKEN:'123:fake',FHL_LOCAL_TEST_CHAT:'4455'});
 assert.equal(settings.target('tg:555'),null);
 assert.equal(settings.target('guest:123'),null);
 const auth=createAuth({mode:'dev',demoManager:true});
 const path='/api/club/manage/';
 const event={...draft(),capacity:2};
 const response=await api(db,'POST',path+'event',event,auth);
 const revision=(response.body as any).events.find((e:any)=>e.id===event.id).revision;
 const guest=(playerId:string)=>api(db,'POST',path+'guest',{playerId,eventId:event.id,revision},auth);
 await guest('pilot:vera');
 db.localRecipient=settings.target;
 await guest('local-demo');
 let calls=0;
 const mock:typeof fetch=async(url,options)=>{
  calls++;assert.match(String(url),/\/sendMessage$/);
  assert.equal(JSON.parse(String(options?.body)).chat_id,'4455');
  return Response.json({ok:true});
 };
 await dispatchOne(db,settings,mock);
 await dispatchOne(db,settings,mock);
 assert.equal(calls,1);
 const result=await api(db,'GET',path+'notifications',undefined,auth);
 assert.deepEqual((result.body as any).messages.map((x:any)=>x.delivery),['sent','preview']);
 assert.ok(!JSON.stringify(result.body).includes('123:fake'));
});

for(const pg of pgURL?[false,true]:[false])test('Desktop login, role revocation and TV isolation '+(pg?'PostgreSQL':'SQLite'),async t=>{
 const {db,staff,user}=await setup(t,pg);
 const {desktopRoutes}=await import('../src/server/desktop.ts');
 const {createApiServer}=await import('../src/server/app.ts');
 const auth={...createAuth({mode:'telegram',botToken:'test',sessionSecret:'x'.repeat(32)}),identify:(v?:string)=>v==='Bearer test'?'tg:100':null};
 const origin='https://club.example',headers={host:'club.example',origin};
 const app=createApiServer({...db,close:async()=>{}},auth,origin);
 desktopRoutes(app,db,auth,origin,'ADMIN','TV','MOBILE');
 t.after(()=>app.close());
 const issue=()=>app.inject({method:'POST',url:'/api/desktop/code',headers:{...headers,authorization:'Bearer test'},payload:{}});
 assert.equal((await issue()).statusCode,403);
 await staff();
 const {code}=(await issue()).json();assert.ok(code);
 const login=()=>app.inject({method:'POST',url:'/admin/login',headers,payload:{code}});
 const first=await login();
 assert.equal(first.statusCode,200);assert.equal((await login()).statusCode,403);
 const cookie=String(first.headers['set-cookie']).split(';')[0];
 const request=(url:string,payload?:object)=>app.inject({method:payload?'POST':'GET',url,headers:{...headers,cookie},payload});
 assert.equal((await request('/admin')).body,'ADMIN');
 assert.equal((await app.inject({url:'/admin/club/',headers})).statusCode,401);
 const event={...draft(),desktop:true,name:'Тест',entryRub:500,registration:0,coverId:'classic'};
 const created=await request('/admin/club/event',event);
 assert.equal(created.statusCode,200,created.body.slice(0,200));
 assert.ok((await user('tg:101')()).events.some((e:any)=>e.id===event.id));
 assert.equal((await request('/admin/club/guest',{eventId:event.id,revision:1,name:'Гость'})).statusCode,200);
 assert.equal((await request('/admin/mobile')).body,'MOBILE');
 const phone=(section:string,fields={})=>request('/admin/mobile',{eventId:event.id,section,...fields});
 assert.equal((await app.inject({method:'POST',url:'/admin/mobile',headers,payload:{}})).statusCode,401);
 const roster=(await phone('roster')).json();
 assert.equal(roster.event.players.length,1);
 assert.equal(roster.event.players[0].label,'Гость');
 assert.equal(roster.event.players[0].playerId,undefined);
 assert.deepEqual(Object.keys(roster),['event']);
 assert.equal((await phone('access')).statusCode,403);
 assert.equal((await phone('clock',{action:'save'})).statusCode,403);
 const guest=roster.event.players[0];
 const attend={action:'attend',id:guest.id,revision:guest.revision};
 assert.equal((await phone('booking',attend)).json().event.attended,1);
 assert.equal((await phone('booking',attend)).statusCode,409);
 assert.equal((await request('/admin/club/start',{eventId:event.id})).statusCode,200);
 assert.deepEqual((await request('/admin/club/notifications')).json().messages.map((x:any)=>x.kind),['start','confirm']);
 if(pg){
  const clock={version:'v1',index:0,phase:'ready',config:{title:'Тест',rows:[{min:10}]}};
  const cast=await request('/admin/cast',{action:'start',id:event.id,clock});
  assert.equal(cast.statusCode,200,cast.body);
  const key=new URL(cast.json().link).hash.slice(1);
  assert.equal((await app.inject({url:'/tv/state',headers})).statusCode,403);
  const view=await app.inject({url:'/tv/state',headers:{...headers,'x-viewer':key}});
  assert.deepEqual(view.json().clock,clock);
  assert.equal((await app.inject({url:'/admin/cast',headers:{...headers,'x-viewer':key}})).statusCode,401);
 }
 const move={action:'move',revision:roster.event.layout.revision,id:guest.id,table:1,seat:2};
 assert.deepEqual((await phone('seating',move)).json().event.players[0].position,{table:1,seat:2});
 assert.equal((await phone('seating',move)).statusCode,409);
 assert.equal((await phone('clock',{action:'read'})).json().clock.phase,'ready');
 await staff('tg:100','player');
 assert.equal((await phone('roster')).statusCode,403);
 assert.equal((await request('/admin/club/')).statusCode,403);
 assert.notEqual((await request('/admin')).body,'ADMIN');
});

for(const pg of pgURL?[false,true]:[false])test('Structure snapshots survive edits and deletion '+(pg?'PostgreSQL':'SQLite'),async t=>{
 const {db,user,staff}=await setup(t,pg);
 await staff();
 const {clubApi}=await import('../src/server/club.ts');
 const call=async(path:string,body:any,status=200,id='tg:100')=>{
  const r=await clubApi(db,id,false,'POST','/api/club/manage/'+path,body,Date.now,true);
  assert.equal(r.status,status,JSON.stringify(r.body).slice(0,120));
  return r.body as any;
 };
 const rows=[{sb:50,bb:100,ante:0,min:18},{rest:true,min:7},{sb:100,bb:200,ante:200,min:12}];
 const input={title:'Клубный',action:'create',rows};
 await call('structures',input,403,'tg:101');
 await call('structures',{...input,rows:rows.slice(1)},400);
 await call('structures',{...input,rows:[{...rows[0],bb:1}]},400);
 const [s]=(await call('structures',input)).structures;
 const event={...draft(),desktop:true,name:'Тест',entryRub:0,registration:0,structureId:s.id,structureRevision:s.revision};
 await call('event',event);
 const change={...s,action:'edit',rows:[rows[0]]};
 await call('structures',change);
 await call('structures',change,409);
 await call('event',{...event,id:randomUUID()},409);
 await call('structures',{...s,action:'delete',revision:2});
 const result=await user('tg:101')();
 assert.equal(result.structures,undefined);
 assert.deepEqual(result.events.find((e:any)=>e.id===event.id).rules.structure.rows,rows);
});

for(const pg of pgURL?[false,true]:[false])test('Owner changes access and invalidates codes and sessions '+(pg?'PostgreSQL':'SQLite'),async t=>{
 const {db,staff}=await setup(t,pg);
 const {desktopRoutes}=await import('../src/server/desktop.ts');
 const {createApiServer}=await import('../src/server/app.ts');
 await staff('tg:100','owner');await staff('tg:101','player');await staff('tg:102','owner');
 const auth={...createAuth({mode:'telegram',botToken:'test',sessionSecret:'x'.repeat(32)}),identify:(v?:string)=>v||null};
 const origin='https://club.example',headers={host:'club.example',origin};
 const app=createApiServer({...db,close:async()=>{}},auth,origin);
 desktopRoutes(app,db,auth,origin,'ADMIN','TV');t.after(()=>app.close());
 const issue=async(authorization:string)=>(await app.inject({method:'POST',url:'/api/desktop/code',headers:{...headers,authorization},payload:{}})).json();
 const login=(payload:object)=>app.inject({method:'POST',url:'/admin/login',headers,payload});
 const session=async(id:string)=>String((await login(await issue(id))).headers['set-cookie']).split(';')[0];
 const access=(cookie:string,payload?:object)=>app.inject({method:payload?'POST':'GET',url:'/admin/club/access',headers:{...headers,cookie},payload});
 const owner=await session('tg:100'),grant={id:'tg:101',role:'manager',revision:0};
 assert.equal((await access(owner,{...grant,id:'tg:100'})).statusCode,400);
 assert.equal((await access(owner,{...grant,id:'tg:102'})).statusCode,403);
 assert.equal((await access(owner,{...grant,role:'owner'})).statusCode,400);
 assert.equal((await access(owner,grant)).statusCode,200);
 const manager=await session(grant.id),code=await issue(grant.id);
 assert.equal((await access(manager)).statusCode,403);
 assert.equal((await access(manager,{...grant,revision:1,role:'administrator'})).statusCode,403);
 assert.equal((await access(owner,{...grant,role:'player'})).statusCode,409);
 const revoke=await access(owner,{...grant,role:'player',revision:1});
 assert.equal(revoke.json().history.length,2);
 assert.equal((await access(owner,{...grant,revision:2})).statusCode,200);
 assert.equal((await login(code)).statusCode,403);
 assert.equal((await access(manager)).statusCode,401);
});

test('Balance plans minimize moves, preserve seats and skip unseated fields',async()=>{
 const {balancePlans}=await import('../src/server/balance.ts');
 const plan=(counts:number[],size=9)=>{
  const players=counts.flatMap((n,i)=>Array.from({length:n},(_,j)=>({id:i+'-'+j,position:{table:i+1,seat:j+1}})));
  const layout={count:counts.length,size,revision:7};
  const plans=balancePlans('test',layout,players);
  assert.deepEqual(plans,balancePlans('test',layout,[...players].reverse()));
  assert.deepEqual(balancePlans('test',layout,[...players,{id:'waiting'}]),[]);
  for(const p of plans){
   const positions=players.map(x=>p.moves.find(m=>m.id===x.id)?.to??x.position);
   assert.equal(new Set(positions.map(v=>v.table+'-'+v.seat)).size,players.length);
   assert.ok(positions.every(v=>v.seat<=size&&v.table<=p.keep));
   const totals=counts.map((_,i)=>positions.filter(v=>v.table===i+1).length);
   assert.deepEqual(totals,p.after);
   const active=totals.slice(0,p.keep);
   assert.ok(Math.max(...active)-Math.min(...active)<=1);
   assert.equal(p.moves.length,counts.reduce((sum,n,i)=>sum+Math.max(0,n-totals[i]),0));
  }
  return plans;
 };
 const [regular]=plan([9,5,7]);
 assert.deepEqual(regular.after,[7,7,7]);assert.equal(regular.moves.length,2);
 assert.equal(plan([7,6,6]).length,0);
 assert.equal(plan([8,3,2])[1].keep,2);
 assert.equal(plan([5,4])[0].keep,1);
 assert.equal(plan([4,0])[1].moves.length,0);
 assert.deepEqual(plan([4,3,1],4)[0].after,[3,3,2]);
});

for(const pg of pgURL?[false,true]:[false])test('Confirmed balance is atomic across controllers '+(pg?'PostgreSQL':'SQLite'),async t=>{
 const {db,staff,user}=await setup(t,pg);
 const {mobileApi}=await import('../src/server/mobile.ts');
 await staff();
 const call=async(path='',body?:object)=>clubApi(db,'tg:100',false,body?'POST':'GET','/api/club/manage'+path,body,Date.now,true);
 const current=async()=>((await call()).body as any).events.find((e:any)=>e.started&&!e.finishedAt&&e.attended===3);
 const e=await current(),eventId=e.id;
 const move=async(action:string,params={})=>call('/seating',{action,eventId,revision:(await current()).layout.revision,...params});
 await move('layout',{count:2,size:3});
 for(const [i,p] of e.players.entries())await move('move',{id:p.id,table:1,seat:i+1});
 const preview=(await current()).layout;
 const plan=preview.plans[0];
 assert.equal(plan.moves.length,1);
 const notices=async()=>db.club(q=>q("SELECT registration_id FROM local_notifications WHERE event_id=? AND kind='seat' ORDER BY id",eventId));
 assert.equal((await move('balance',{token:plan.token})).status,409);
 assert.equal((await move('balance',{token:'invalid',confirmed:true})).status,409);
 assert.deepEqual((await current()).layout,preview);
 assert.equal((await notices()).length,3);
 const fields={eventId,action:'balance',revision:preview.revision,token:plan.token,confirmed:true};
 const both=await Promise.all([call('/seating',fields),mobileApi(db,'tg:100',false,eventId,{...fields,section:'seating'})]);
 assert.deepEqual(both.map(r=>r.status).sort(),[200,409]);
 const saved=await current();
 assert.equal(saved.layout.revision,preview.revision+1);
 const moved=plan.moves[0];
 assert.equal((await notices()).length,4);
 assert.equal((await notices()).at(-1)?.registration_id,moved.id);
 const player=e.players.find((p:any)=>p.id===moved.id);
 const mini=(await user(player.playerId)()).events.find((x:any)=>x.id===eventId);
 assert.deepEqual(mini.mine.position,moved.to);
 assert.equal(mini.layout,undefined);
 const history=(await call('/seating',{eventId,action:'history'})).body as any;
 assert.deepEqual(history.history[0].moves,plan.moves);
 const final=saved.layout.plans[0];
 assert.equal(final.keep,1);
 const result=await mobileApi(db,'tg:100',false,eventId,{section:'seating',action:'balance',revision:saved.layout.revision,token:final.token,confirmed:true});
 assert.equal(result.status,200);
 assert.equal((await current()).layout.count,1);
});

test('Scoring uses hundredths and validates the coefficients',async()=>{
 const {validateFormula,score100}=await import('../src/server/scoring.ts');
 const f=validateFormula({base:0.1,beaten:0.2,knockout:0.03,bonuses:[0.07]});
 assert.equal(score100(f,3,1,2),63);
 assert.equal(score100(f,3,3,0),10);
 assert.equal(score100(f,3,null,1),null);
 for(const v of [-1,1.005,'2',null,Infinity,NaN])assert.throws(()=>validateFormula({...f,base:v}));
 assert.throws(()=>validateFormula({...f,bonuses:Array(201).fill(1)}));
 assert.throws(()=>score100({...f,knockout:100000},3,1,9999));
});

for(const pg of pgURL?[false,true]:[false])test('Automatic scores, knockout reversal, publication and club defaults '+(pg?'PostgreSQL':'SQLite'),async t=>{
 const {db,staff,user}=await setup(t,pg);
 await staff('tg:100','owner');await staff('tg:101','manager');
 const call=async(path='',body?:object,expected=200,actor='tg:100')=>{
  const r=await clubApi(db,actor,false,body?'POST':'GET','/api/club/manage'+path,body,Date.now,true);
  assert.equal(r.status,expected,JSON.stringify(r.body).slice(0,200));
  return r.body as any;
 };
 const live=(await call()).events.find((e:any)=>e.started&&!e.finishedAt&&e.attended===3);
 const eventId=live.id;
 const current=async()=> (await call()).events.find((e:any)=>e.id===eventId);
 const [a,b,c]=live.players;
 const player=user(c.playerId);
 const total=async()=> (await player()).standing.points;
 const before=await total();
 const formula={base:2.5,beaten:1.25,knockout:0.5,bonuses:[10,5]};
 const config={eventId,formula,revision:live.revision,formulaRevision:0,clubRevision:0,useForNew:true};
 await call('/scoring',config,403,'tg:101');
 await call('/scoring',config);
 await call('/scoring',config,409);
 const next=draft();
 await call('/event',next);
 assert.deepEqual((await call()).events.find((e:any)=>e.id===next.id).scoring.formula,formula);
 const get=(e:any,id:string)=>e.players.find((p:any)=>p.id===id);
 const seat=async(id:string,out:boolean,winner?:string,reentries=0,status=200)=>{
  await call('/seat',{eventId,id,revision:get(await current(),id).revision,out,winner,reentries,rebuy:0,addon:0},status);
 };
 await seat(a.id,true,a.id,0,409);
 await seat(a.id,true,c.id);
 assert.equal(get(await current(),c.id).seat.knockouts,1);
 await seat(a.id,false);
 assert.equal(get(await current(),c.id).seat.knockouts,0);
 await seat(a.id,true,c.id);
 await seat(a.id,true,undefined,1);
 assert.equal(get(await current(),c.id).seat.knockouts,1);
 await seat(a.id,true,c.id,1);
 await seat(b.id,true,c.id);
 const revisions=(e:any)=>Object.fromEntries(e.players.map((p:any)=>[p.id,p.revision]));
 const final=await current();
 await call('/finish',{eventId,revision:final.revision,attended:3,reserved:3,revisions:revisions(final)});
 const draftScores=await current();
 assert.equal(get(draftScores,c.id).stats.points,16.5);
 assert.equal(get(draftScores,b.id).stats.points,8.75);
 assert.equal(get(draftScores,a.id).stats.points,2.5);
 assert.equal(await total(),before);
 const update={...config,useForNew:false,revision:draftScores.revision,formulaRevision:1,recalculate:true,formula:{...formula,base:3}};
 await call('/scoring',{...update,revisions:{}},409);
 await call('/scoring',{...update,revisions:revisions(draftScores)});
 const changed=await current();
 assert.equal(get(changed,c.id).stats.points,17);
 assert.deepEqual((await call()).events.find((e:any)=>e.id===next.id).scoring.formula,formula);
 const publish={eventId,revision:changed.revision,revisions:revisions(changed)};
 await call('/publish',{...publish,revisions:revisions(draftScores)},409);
 await call('/publish',publish);
 assert.equal(await total(),before+17);
 await call('/publish',publish,409);
 const locked=await current();
 await call('/scoring',{...update,revision:locked.revision,formulaRevision:locked.scoring.revision,revisions:revisions(locked)},409);
 assert.equal(await total(),before+17);
});
