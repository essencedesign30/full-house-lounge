import { catalog,getAcademyLesson,gradeAcademyAttempt,progressOf,reviewSavedResult,type AttemptInput } from '../core/academy.ts';
import { type Store } from './store.ts';
import { createAuth,type Auth } from './auth.ts';
import { calculatePotOdds,calculateSidePots,CalculationError } from '../core/calculators.ts';
import { calculateTable } from '../core/table.ts';
import { clubApi } from './club.ts';
export type Reply={status:number;body:unknown};
const reply=(status:number,body:unknown):Reply=>({status,body});
const error=(status:number,code:string)=>reply(status,{error:code});
export async function api(store:Store,method:string,path:string,body:unknown,auth:Auth,authorization?:string):Promise<Reply>{
 if(method==='GET'&&path==='/api/health')return reply(200,{ok:true,mode:auth.mode,version:'0.4.5'});
 if(method==='POST'&&path==='/api/auth/telegram'){
  if(auth.mode!=='telegram')return error(403,'AUTH_DISABLED');
  if(!body||typeof body!=='object'||typeof (body as Record<string,unknown>).initData!=='string')return error(400,'INVALID_INPUT');
  let login;
  try{login=auth.login((body as {initData:string}).initData);}catch{return error(401,'INVALID_TELEGRAM_DATA');}
  await store.ensureUser(login.userId);
  await store.saveProfile?.(login.userId,login.player.nickname,login.displayName);
  return reply(200,{token:login.token,expiresAt:login.expiresAt,player:login.player});
 }
 const userId=auth.identify(authorization);
 if(!userId)return error(401,'AUTH_REQUIRED');
 await store.ensureUser(userId);
 if(path==='/api/club'||path.startsWith('/api/club/'))return clubApi(store,userId,auth.demoManager,method,path,body);
 if(method==='POST'&&(path==='/api/calculator/pot-odds'||path==='/api/calculator/side-pots'||path==='/api/calculator/table')){
  try{return reply(200,path.endsWith('pot-odds')?calculatePotOdds(body):path.endsWith('side-pots')?calculateSidePots(body):calculateTable(body));}
  catch(e){if(e instanceof CalculationError)return reply(400,{error:'INVALID_CALCULATION',message:e.message});throw e;}
 }
 if(method==='GET'&&path==='/api/catalog')return reply(200,{lessons:catalog});
 if(method==='GET'&&(path==='/api/lesson'||path.startsWith('/api/lesson/'))){
  const id=path==='/api/lesson'?undefined:path.slice(12);
  const lesson=getAcademyLesson(id);
  return lesson?reply(200,lesson):error(404,'UNKNOWN_LESSON');
 }
 if(method==='GET'&&path==='/api/progress')return reply(200,progressOf(await store.history(userId)));
 if(method==='POST'&&path==='/api/attempt'){
  if(!body||typeof body!=='object'||Array.isArray(body))return error(400,'INVALID_BODY');
  const b=body as Record<string,unknown>;
  if(typeof b.attemptId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(b.attemptId)||typeof b.scenarioId!=='string'||b.scenarioId.length>64||!Number.isSafeInteger(b.version)||typeof b.action!=='string'||!/^[a-z0-9-]{1,64}$/.test(b.action))return error(400,'INVALID_INPUT');
  const input:AttemptInput={attemptId:b.attemptId,scenarioId:b.scenarioId,version:b.version as number,action:b.action};
  const conflict=(prior:AttemptInput)=>prior.scenarioId!==input.scenarioId||prior.version!==input.version||prior.action!==input.action;
  const existing=await store.find(userId,input.attemptId);
  if(existing)return conflict(existing.input)?error(409,'ATTEMPT_CONFLICT'):reply(200,reviewSavedResult(existing.input,existing.result));
  let result;
  try{result=gradeAcademyAttempt(input);}catch(e){return error(400,e instanceof Error?e.message:'INVALID_ATTEMPT');}
  const saved=await store.save({userId,input,result,createdAt:new Date().toISOString()});
  return conflict(saved.input)?error(409,'ATTEMPT_CONFLICT'):reply(200,reviewSavedResult(saved.input,saved.result));
 }
 return error(404,'NOT_FOUND');
}
