import {createHash} from 'node:crypto';
import type {Query} from './club.ts';

type Spot={table:number;seat:number};
type Layout={count:number;size:number;revision:number};
type Player={id:string;position?:Spot};
type Move={id:string;from:Spot;to:Spot};
const digest=(text:string)=>createHash('sha256').update(text).digest('hex');

// Only seated, confirmed players participate. Never assign a waiting player implicitly.
export function balancePlans(eventId:string,layout:Layout,players:Player[]){
 const {count,size,revision}=layout;
 if(count<2||players.length<2||players.some(p=>!p.position))return [];
 const tables=Array.from({length:count},(_,i)=>({table:i+1,players:[] as {id:string;from:Spot;rank:string}[]}));
 for(const p of players){
  const from=p.position!;
  tables[from.table-1].players.push({id:p.id,from,rank:digest(eventId+':'+revision+':'+p.id)});
 }
 // Stable draw for the same layout on every device, independent of query order.
 for(const t of tables)t.players.sort((a,b)=>a.rank.localeCompare(b.rank));
 const before=tables.map(t=>t.players.length);
 const minimum=Math.ceil(players.length/size);
 const plans=[];
 for(const keep of new Set([count,minimum])){
  // Layouts use consecutive table numbers. Give the larger targets to the fullest retained tables.
  const order=tables.slice(0,keep).sort((a,b)=>b.players.length-a.players.length||a.table-b.table);
  const after=before.map(()=>0);
  order.forEach((t,i)=>after[t.table-1]=Math.floor(players.length/keep)+Number(i<players.length%keep));
  const movers=tables.flatMap(t=>t.players.slice(after[t.table-1]));
  if(!movers.length&&keep===count)continue;
  const moves:Move[]=[];
  for(const t of order){
   const occupied=new Set(t.players.map(p=>p.from.seat));
   for(let seat=1;occupied.size<after[t.table-1];seat++){
    if(occupied.has(seat))continue;
    const {id,from}=movers[moves.length];
    moves.push({id,from,to:{table:t.table,seat}});
    occupied.add(seat);
   }
  }
  const token=digest(JSON.stringify([eventId,revision,size,keep,tables,moves]));
  plans.push({token,keep,before,after,moves});
 }
 return plans;
}

export async function seatingHistory(q:Query,eventId:string){
 const rows=await q("SELECT created_at,before_json,after_json FROM pilot_audit WHERE event_id=? AND action='seating' ORDER BY created_at DESC LIMIT 50",eventId);
 return rows.flatMap(row=>{
  const before=JSON.parse(String(row.before_json)),after=JSON.parse(String(row.after_json));
  const moves=Object.entries<Spot>(after.positions).flatMap(([id,to])=>{
   const from=before.positions[id];
   return from&&(from.table!==to.table||from.seat!==to.seat)?[{id,from,to}]:[];
  });
  return moves.length||after.count<before.count?[{at:row.created_at,moves,keep:after.count,count:before.count}]:[];
 });
}
