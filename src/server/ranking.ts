import type {Query} from './club.ts';
import {createHash} from 'node:crypto';

const month=(stamp:number)=>new Date(stamp+4*3600000).toISOString().slice(0,7);
export async function ranking(q:Query,user:string,now:number){
 const rows=await q(`SELECT r.player_id,e.starts_at,s.points100,s.place,p.nickname
 FROM pilot_results s JOIN pilot_registrations r ON r.id=s.registration_id
 JOIN pilot_events e ON e.id=s.event_id LEFT JOIN local_profiles p ON p.user_id=r.player_id
 WHERE e.finished_at IS NOT NULL AND e.published_at IS NOT NULL AND r.attended=1
 AND r.status='confirmed' AND s.points100 IS NOT NULL AND r.player_id ${user.startsWith('tg:')?'':'NOT'} LIKE 'tg:%'`);
 const current=month(now);
 const periods=new Map<string,Map<string,{name:string;mine:boolean;total:number;games:number;wins:number}>>();
 periods.set('all',new Map());periods.set(current,new Map());
 for(const row of rows){
  const id=String(row.player_id);
  for(const key of ['all',month(Date.parse(String(row.starts_at)))]){
   if(!periods.has(key))periods.set(key,new Map());
   const table=periods.get(key)!;
   const player=table.get(id)??{name:String(row.nickname||'Игрок '+createHash('sha256').update(id).digest('hex').slice(0,5)),mine:id===user,total:0,games:0,wins:0};
   player.total+=Number(row.points100);player.games++;if(row.place===1)player.wins++;
   table.set(id,player);
  }
 }
 return [...periods.keys()].sort().reverse().map(key=>{
  let rank=0,last=-1;
  const players=[...periods.get(key)!.values()].sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name,'ru')).map(({total,...p},i)=>{
   if(total!==last){last=total;rank=i+1}
   return {...p,rank,points:total/100};
  });
  return {key,players};
 });
}
