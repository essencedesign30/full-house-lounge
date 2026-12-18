import pg from 'pg';
import { pilotExamples, pilotSeed, type ClubTransaction } from './club.ts';
const bind=(sql:string)=>{let n=0;return sql.replace(/\?/g,()=>'$'+(++n));};
import { readFileSync } from 'node:fs';
import { DEV_USER,fromRow,type Store,type SavedAttempt } from './store.ts';
export async function createPostgresStore(connectionString:string):Promise<Store>{
 const pool=new pg.Pool({connectionString,max:4});
 const ensureUser=async(id:string)=>{await pool.query('INSERT INTO users(id,role) VALUES ($1,$2) ON CONFLICT DO NOTHING',[id,'player']);};
 try{
  const db=await pool.connect();
  try{
   await db.query('BEGIN');await db.query('SELECT pg_advisory_xact_lock(19461211)');
   await db.query(readFileSync(new URL('./migrations/001.sql',import.meta.url),'utf8'));
   await db.query('CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY)');
   if(!(await db.query('SELECT 1 FROM schema_migrations WHERE version=2')).rowCount){
    await db.query(readFileSync(new URL('./migrations/002-postgres.sql',import.meta.url),'utf8'));
    await db.query('INSERT INTO schema_migrations VALUES(2)');
   }
   if(!(await db.query('SELECT 1 FROM schema_migrations WHERE version=3')).rowCount){
    await db.query(readFileSync(new URL('./migrations/003-club.sql',import.meta.url),'utf8'));
    for(const {sql,args} of pilotSeed())await db.query(bind(sql),args);
    await db.query('INSERT INTO schema_migrations VALUES(3)');
   }
   if(!(await db.query('SELECT 1 FROM schema_migrations WHERE version=4')).rowCount){
    await db.query(readFileSync(new URL('./migrations/004-results.sql',import.meta.url),'utf8'));
    for(const {sql,args} of pilotExamples())await db.query(bind(sql),args);
    await db.query('INSERT INTO schema_migrations VALUES(4)');
   }
   for(const [version,file] of [[6,'006-local-players'],[7,'007-local-seating'],[8,'008-local-notifications'],[9,'009-broadcast'],[10,'010-publication'],[11,'011-structures'],[12,'012-access'],[13,'013-shared-clock'],[14,'014-scoring']] as const){
    if((await db.query('SELECT 1 FROM schema_migrations WHERE version=$1',[version])).rowCount)continue;
    const sql=readFileSync(new URL('./migrations/'+file+'.sql',import.meta.url),'utf8');
    await db.query(version===8?sql.replace('id INTEGER PRIMARY KEY','id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY'):sql);
    await db.query('INSERT INTO schema_migrations VALUES($1)',[version]);
   }
   await db.query('COMMIT');
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
  await ensureUser(DEV_USER);
 }catch(e){await pool.end();throw e;}
 const club:ClubTransaction=async run=>{
  const db=await pool.connect();
  try{
   await db.query('BEGIN');
   // Serialize the small pilot schedule across API instances, including the last seat.
   await db.query('SELECT pg_advisory_xact_lock(19461212)');
   const result=await run(async(sql,...args)=>(await db.query(bind(sql),args)).rows);
   await db.query('COMMIT');return result;
  }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
 };
 const find=async(userId:string,id:string)=>{const q=await pool.query('SELECT * FROM attempts WHERE user_id=$1 AND attempt_id=$2',[userId,id]);return q.rows[0]?fromRow(q.rows[0]):undefined;};
 return {club,ensureUser,find,async saveProfile(id,nickname,name){
  await club(q=>q('INSERT INTO local_profiles VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET nickname=excluded.nickname,display_name=excluded.display_name',id,nickname,name));
 },async save(row:SavedAttempt){await pool.query('INSERT INTO attempts(user_id,attempt_id,scenario_id,scenario_version,action,result_json,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING',[row.userId,row.input.attemptId,row.input.scenarioId,row.input.version,row.input.action,JSON.stringify(row.result),row.createdAt]);const saved=await find(row.userId,row.input.attemptId);if(!saved)throw new Error('Persistence failed');return saved;},async history(id){const q=await pool.query('SELECT * FROM attempts WHERE user_id=$1 ORDER BY created_at DESC,attempt_id DESC',[id]);return q.rows.map(fromRow);},async close(){await pool.end();}};
}
