import { DatabaseSync } from 'node:sqlite';
import { readFileSync,mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { pilotExamples, pilotSeed, type ClubTransaction } from './club.ts';
import { DEV_USER,fromRow,type Store,type SavedAttempt } from './store.ts';
export function createSqliteStore(path:string):Store{
 if(path!==':memory:')mkdirSync(dirname(path),{recursive:true});
 const db=new DatabaseSync(path);
 db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
 if(path!==':memory:')db.exec('PRAGMA journal_mode=WAL;');
 db.exec(readFileSync(new URL('./migrations/001.sql',import.meta.url),'utf8'));
 db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY);');
 db.exec('BEGIN IMMEDIATE');
 try{
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=2').get()){
   db.exec(readFileSync(new URL('./migrations/002-sqlite.sql',import.meta.url),'utf8'));
   db.prepare('INSERT INTO schema_migrations VALUES (2)').run();
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=3').get()){
   db.exec(readFileSync(new URL('./migrations/003-club.sql',import.meta.url),'utf8'));
   for(const {sql,args} of pilotSeed())db.prepare(sql).run(...args);
   db.prepare('INSERT INTO schema_migrations VALUES (3)').run();
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=4').get()){
   db.exec(readFileSync(new URL('./migrations/004-results.sql',import.meta.url),'utf8'));
   for(const {sql,args} of pilotExamples())db.prepare(sql).run(...args);
   db.prepare('INSERT INTO schema_migrations VALUES (4)').run();
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=6').get()){
   db.exec(readFileSync(new URL('./migrations/006-local-players.sql',import.meta.url),'utf8'));
   db.prepare('INSERT INTO schema_migrations VALUES (6)').run();
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=7').get()){
   db.exec(readFileSync(new URL('./migrations/007-local-seating.sql',import.meta.url),'utf8'));
   db.prepare('INSERT INTO schema_migrations VALUES (7)').run();
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=8').get()){
   db.exec(readFileSync(new URL('./migrations/008-local-notifications.sql',import.meta.url),'utf8'));
   db.prepare('INSERT INTO schema_migrations VALUES (8)').run();
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=10').get()){
   db.exec(readFileSync(new URL('./migrations/010-publication.sql',import.meta.url),'utf8'));
   db.prepare('INSERT INTO schema_migrations VALUES (10)').run();
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=11').get()){
   db.exec(readFileSync(new URL('./migrations/011-structures.sql',import.meta.url),'utf8'));
   db.prepare('INSERT INTO schema_migrations VALUES (11)').run();
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=12').get()){
   db.exec(readFileSync(new URL('./migrations/012-access.sql',import.meta.url),'utf8'));
   db.prepare('INSERT INTO schema_migrations VALUES (12)').run();
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=9').get()){
   db.exec(readFileSync(new URL('./migrations/009-broadcast.sql',import.meta.url),'utf8'));
   db.prepare('INSERT INTO schema_migrations VALUES (9)').run();
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=13').get()){
   db.exec(readFileSync(new URL('./migrations/013-shared-clock.sql',import.meta.url),'utf8'));
   db.prepare('INSERT INTO schema_migrations VALUES (13)').run();
  }
  if(!db.prepare('SELECT 1 FROM schema_migrations WHERE version=14').get()){
   db.exec(readFileSync(new URL('./migrations/014-scoring.sql',import.meta.url),'utf8'));
   db.prepare('INSERT INTO schema_migrations VALUES (14)').run();
  }
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');db.close();throw e;}
 const user=db.prepare('INSERT INTO users(id,role) VALUES (?,?) ON CONFLICT DO NOTHING');
 let tail=Promise.resolve();
 const club:ClubTransaction=run=>{
  const task=tail.then(async()=>{
   db.exec('BEGIN IMMEDIATE');
   try{
    const result=await run(async(sql,...params)=>db.prepare(sql).all(...params));
    db.exec('COMMIT');return result;
   }catch(e){db.exec('ROLLBACK');throw e;}
  });
  tail=task.then(()=>{},()=>{});
  return task;
 };
 user.run(DEV_USER,'player');
 const lookup=db.prepare('SELECT * FROM attempts WHERE user_id=? AND attempt_id=?');
 const add=db.prepare('INSERT INTO attempts(user_id,attempt_id,scenario_id,scenario_version,action,result_json,created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT DO NOTHING');
 const list=db.prepare('SELECT * FROM attempts WHERE user_id=? ORDER BY created_at DESC,rowid DESC');
 const find=async(userId:string,id:string)=>{const row=lookup.get(userId,id);return row?fromRow(row):undefined;};
 return {club,async saveProfile(id,nickname,name){
  await club(q=>q('INSERT INTO local_profiles VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET nickname=excluded.nickname,display_name=excluded.display_name',id,nickname,name));
 },async ensureUser(id){user.run(id,'player');},find,async save(row:SavedAttempt){add.run(row.userId,row.input.attemptId,row.input.scenarioId,row.input.version,row.input.action,JSON.stringify(row.result),row.createdAt);const saved=await find(row.userId,row.input.attemptId);if(!saved)throw new Error('Persistence failed');return saved;},async history(userId){return list.all(userId).map(fromRow);},async close(){db.close();}};
}
