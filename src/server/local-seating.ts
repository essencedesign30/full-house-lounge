import {balancePlans} from './balance.ts';
import {randomInt} from 'node:crypto';
import {ClubError,type Event} from '../core/club.ts';
import type {Query} from './club.ts';

type Spot={table:number;seat:number};
type Layout={count:number;size:number;revision:number};
export function defaultLayout(capacity:number):Layout{
 return {count:Math.ceil(capacity/9),size:9,revision:0};
}
export async function releasePosition(q:Query,eventId:string,id:string){
 const removed=await q('DELETE FROM local_positions WHERE event_id=? AND registration_id=? RETURNING registration_id',eventId,id);
 if(removed.length)await q('UPDATE local_layouts SET revision=revision+1 WHERE event_id=?',eventId);
}
export async function readSeating(q:Query,eventId?:string){
 const where=eventId?' WHERE event_id=?':'',args=eventId?[eventId]:[];
 const layouts=new Map<string,Layout>(),positions=new Map<string,Spot>();
 for(const r of await q('SELECT * FROM local_layouts'+where,...args))
  layouts.set(String(r.event_id),{count:Number(r.table_count),size:Number(r.seats_per_table),revision:Number(r.revision)});
 for(const r of await q('SELECT * FROM local_positions'+where,...args))
  positions.set(String(r.registration_id),{table:Number(r.table_no),seat:Number(r.seat_no)});
 return {layouts,positions};
}
function shuffle<T>(list:T[]){
 for(let i=list.length-1;i>0;i--){
  const j=randomInt(i+1);[list[i],list[j]]=[list[j],list[i]];
 }
 return list;
}
export async function arrange(q:Query,event:Event,b:Record<string,unknown>){
 if(event.finishedAt||event.rules.archived||event.rules.kind!=='Турнир')throw new ClubError(409,'Рассадка недоступна.');
 const {layouts,positions}=await readSeating(q,event.id);
 const layout=layouts.get(event.id)??defaultLayout(event.capacity);
 if(layout.revision!==b.revision)throw new ClubError(409,'Рассадка изменилась. Обновите список.');
 const before={...layout,positions:Object.fromEntries(positions)};
 const ids=(await q(`SELECT r.id FROM pilot_registrations r LEFT JOIN local_seats s ON s.registration_id=r.id
 WHERE r.event_id=? AND r.status='confirmed' AND s.eliminated IS NULL`,event.id)).map(r=>String(r.id));
 function number(value:unknown,min:number,max:number){
  if(typeof value!=='number'||!Number.isInteger(value)||value<min||value>max)throw new ClubError(400,'Проверьте номер стола или места.');
  return value;
 }
 const {action,id}=b;
 if(action==='balance'){
  const plans=balancePlans(event.id,layout,ids.map(id=>({id,position:positions.get(id)})));
  const plan=plans.find(p=>p.token===b.token);
  if(!plan||b.confirmed!==true)throw new ClubError(409,'План устарел или не подтверждён. Откройте расчёт заново.');
  layout.count=plan.keep;
  for(const move of plan.moves)positions.set(move.id,move.to);
 }else if(action==='layout'){
  layout.count=number(b.count,1,100);layout.size=number(b.size,2,10);
  if([...positions.values()].some(p=>p.table>layout.count||p.seat>layout.size))
   throw new ClubError(409,'Сначала освободите места, которые хотите убрать.');
 }else if(action==='auto'||action==='fill'){
  if(ids.length>layout.count*layout.size)throw new ClubError(409,'Недостаточно мест. Добавьте стол или увеличьте число мест.');
  if(action==='auto')positions.clear();
  const tables=Array.from({length:layout.count},(_,i)=>{
   const busy=new Set([...positions.values()].filter(p=>p.table===i+1).map(p=>p.seat));
   return {table:i+1,free:shuffle(Array.from({length:layout.size},(_,j)=>j+1).filter(n=>!busy.has(n)))};
  });
  for(const player of shuffle(ids.filter(i=>!positions.has(i)))){
   const t=tables.reduce((a,b)=>a.free.length>=b.free.length?a:b);
   positions.set(player,{table:t.table,seat:t.free.pop()!});
  }
 }else if(action==='clear')positions.clear();
 else if(action==='move'||action==='remove'||action==='swap'){
  if(typeof id!=='string'||!ids.includes(id))throw new ClubError(409,'Игрок недоступен для рассадки.');
  if(action==='remove')positions.delete(id);
  else{
   const table=number(b.table,1,layout.count),seat=number(b.seat,1,layout.size);
   const other=[...positions].find(([,p])=>p.table===table&&p.seat===seat)?.[0];
   const old=positions.get(id);
   if(action==='swap'){
    if(!other||other!==b.other||!old)throw new ClubError(409,'Для обмена нужны два занятых места.');
    positions.set(other,old);
   }else if(other&&other!==id)throw new ClubError(409,'Место уже занято.');
   positions.set(id,{table,seat});
  }
 }else throw new ClubError(400,'Неизвестная команда рассадки.');
 layout.revision++;
 await q(`INSERT INTO local_layouts VALUES(?,?,?,?) ON CONFLICT(event_id) DO UPDATE SET
 table_count=excluded.table_count,seats_per_table=excluded.seats_per_table,revision=excluded.revision`,event.id,layout.count,layout.size,layout.revision);
 await q('DELETE FROM local_positions WHERE event_id=?',event.id);
 for(const [player,p] of positions)await q('INSERT INTO local_positions VALUES(?,?,?,?)',event.id,player,p.table,p.seat);
 return {before,after:{...layout,positions:Object.fromEntries(positions)}};
}
