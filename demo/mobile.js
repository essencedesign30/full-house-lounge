import seed from '../club.json';
import {eventTime,changeBooking} from '../core/club.ts';
import {catalog,getAcademyLesson,gradeAcademyAttempt,progressOf,reviewSavedResult} from '../core/academy.ts';
import {calculatePotOdds,calculateSidePots} from '../core/calculators.ts';
import {calculateTable} from '../core/table.ts';

const key='fhl.mobile.045';
// In a local Wi-Fi preview randomUUID requires HTTPS, getRandomValues does not.
if(!globalThis.crypto.randomUUID) {
 globalThis.crypto.randomUUID=()=>{
  const b=crypto.getRandomValues(new Uint8Array(16));
  b[6]=(b[6]&15)|64;
  b[8]=(b[8]&63)|128;
  const hex=Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
 };
}
const copy=obj=>JSON.parse(JSON.stringify(obj));
let data;
try { data=JSON.parse(localStorage.getItem(key)) } catch {}
if (!data || !Array.isArray(data.history)) data={history:[]};
function save(){
 try {localStorage.setItem(key,JSON.stringify(data))}catch{}
}
const reply=(body,status=200)=>({ok:status<400,status,json:async()=>copy(body)});
const error=message=>reply({error:'CLUB',message},409);
function getClub(body) {
 const now=Date.now();
 if (!data.base || now-data.base>4*86400000 || now<data.base-60000) {
  data.base=now;data.bookings={};save();
 }
 const club=copy(seed);
 const date=new Date(data.base+4*3600000);
 const evening=Math.floor(+date/86400000)*86400000+15*3600000;
 const schedule=[Math.ceil((data.base+1800000)/300000)*300000,evening+86400000,evening+259200000];
 const iso=t=>new Date(t).toISOString();
 let future=0;
 for(const t of club.events){
  const shift=data.base-Date.parse(seed.now);
  t.startsAt=iso(t.open?schedule[future++]:Date.parse(t.startsAt)+shift);
  if(t.finishedAt)t.finishedAt=iso(Date.parse(t.finishedAt)+shift);
  Object.assign(t,eventTime(t,now));
  const saved=data.bookings[t.id];
  if(saved){
   t.mine=saved;
   if(saved.status!=='cancelled') t.available--;
  }
 }
 if(body){
  const t=club.events.find(t=>t.id===body.eventId);
  if(!t||t.revision!==body.eventRevision||(t.mine?.revision??0)!==body.revision)
   return error('Обнови расписание и повтори попытку.');
  if(body.action==='register'&&t.open&&t.available>0&&(!t.mine||t.mine.status==='cancelled')){
   data.bookings[t.id]={id:t.mine?.id??crypto.randomUUID(),status:'pending',revision:body.revision+1,attended:false,stats:null};
  }else if(body.action==='cancel'&&t.mine&&body.id===t.mine.id){
   try{data.bookings[t.id]=changeBooking(t,t.mine,'cancel',now)}catch(e){return error(e.message)}
  }else return error('Запись недоступна.');
  save();
  return getClub();
 }
 club.now=iso(now);
 return reply(club);
}
export async function mobileRequest(url,options){
 const input=options.body?JSON.parse(options.body):null;
 if(url==='/api/health')return reply({ok:true,mode:'local-development',version:'0.4.5'});
 if(url==='/api/club')return getClub();
 if(url==='/api/club/booking'&&input)return getClub(input);
 if(url==='/api/catalog')return reply({lessons:catalog});
 if(url==='/api/progress')return reply(progressOf(data.history));
 if(url.startsWith('/api/lesson/'))return reply(getAcademyLesson(decodeURIComponent(url.slice(12))));
 if(url==='/api/attempt'){
  let saved=data.history.find(r=>r.input.attemptId===input.attemptId);
  if(!saved){
   saved={input,result:gradeAcademyAttempt(input),createdAt:new Date().toISOString()};
   data.history.unshift(saved);
   save();
  }
  return reply(reviewSavedResult(saved.input,saved.result));
 }
 const calc={'/api/calculator/pot-odds':calculatePotOdds,'/api/calculator/side-pots':calculateSidePots,'/api/calculator/table':calculateTable}[url];
 if(calc)try{return reply(calc(input))}catch(e){return reply({error:'INVALID_CALCULATION',message:e.message},400)}
 return reply({error:'NOT_FOUND'},404);
}
