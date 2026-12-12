import { randomUUID } from 'node:crypto';
import { createPostgresStore } from '../src/server/postgres.ts';
import pg from 'pg';

export async function pgSandbox(){
 const uri=process.env.FHL_TEST_DATABASE_URL;
 if(!uri)throw new Error('Set FHL_TEST_DATABASE_URL to an isolated local test database');
 const url=new URL(uri);
 if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw new Error('QA is local only');
 const schema='fhl_qa_'+randomUUID().replaceAll('-','');
 const client=new pg.Client({connectionString:url.href});
 await client.connect();
 const cleanup=async()=>{try{await client.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');}finally{await client.end();}};
 try{
  await client.query('CREATE SCHEMA '+schema);
  url.searchParams.set('options','-c search_path='+schema);
  const db=await createPostgresStore(url.href);
  return {db,cleanup};
 }catch(error){await cleanup();throw error;}
}
