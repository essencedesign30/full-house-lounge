import {ClubError,type Event} from '../core/club.ts';
import {DEV_USER} from './store.ts';
import type {Query} from './club.ts';

export async function directory(q:Query){
 const people=await q("SELECT u.id,p.nickname,p.display_name FROM users u LEFT JOIN local_profiles p ON u.id=p.user_id WHERE u.role='player' OR EXISTS (SELECT 1 FROM pilot_registrations r WHERE r.player_id=u.id)");
 return people.map(p=>{
  const id=String(p.id);
  const fallback=id===DEV_USER?'essence':id.startsWith('guest:')?id.slice(43):id==='pilot:vera'?'Вера':id==='pilot:roman'?'Роман':'Игрок';
  return {id,name:String(p.display_name||fallback),nickname:String(p.nickname||fallback),telegramId:id.startsWith('tg:')?id.slice(3):null};
 });
}

export async function seats(q:Query,eventId?:string){
 const records=await q(`SELECT r.id,r.event_id,s.reentries,s.rebuy,s.addon,s.eliminated,
 (SELECT COUNT(*) FROM knockout_credits k WHERE k.event_id=r.event_id AND k.winner=r.id) AS knockouts
 FROM pilot_registrations r LEFT JOIN local_seats s ON s.registration_id=r.id
 WHERE r.attended=1 AND r.status='confirmed'`+(eventId?' AND r.event_id=?':'')+' ORDER BY s.eliminated',...(eventId?[eventId]:[]));
 const counts=new Map<string,number>(),active=new Map<string,number>(),seen=new Map<string,number>();
 for(const r of records){const key=String(r.event_id);counts.set(key,(counts.get(key)??0)+1);if(r.eliminated==null)active.set(key,(active.get(key)??0)+1)}
 return records.map(r=>{
  const key=String(r.event_id),n=counts.get(key)!,out=r.eliminated!=null;
  const rank=n-(seen.get(key)??0);
  if(out)seen.set(key,n-rank+1);
  return {id:String(r.id),eventId:key,out,place:out?rank:active.get(key)===1?1:null,
   knockouts:Number(r.knockouts),reentries:Number(r.reentries),rebuy:Number(r.rebuy),addon:Number(r.addon)};
 });
}
export function extras(s:{reentries:number;rebuy:number;addon:number},stack:number){
 return (s.reentries+s.rebuy)*stack+s.addon;
}
export async function updateSeat(q:Query,event:Event,b:Record<string,unknown>,stamp:string){
 const players=await seats(q,event.id);
 const old=players.find(s=>s.id===b.id);
 if(!old||event.finishedAt||event.rules.kind!=='Турнир')throw new ClubError(409,'Нужна явка на действующий турнир.');
 const field=(k:string,max:number)=>{
  const n=b[k];if(typeof n!=='number'||!Number.isInteger(n)||n<0||n>max)throw new ClubError(400,'Проверь показатели игрока.');
  return n;
 };
 const next={reentries:field('reentries',9999),rebuy:field('rebuy',9999),addon:field('addon',100000000)};
 if(typeof b.out!=='boolean')throw new ClubError(400,'Укажи статус игрока.');
 const out=b.out&&next.reentries<=old.reentries;
 if(out&&!old.out&&players.filter(s=>!s.out).length===1)throw new ClubError(409,'Последний игрок остаётся победителем.');
 const [current]=await q('SELECT revision FROM pilot_registrations WHERE id=?',old.id);
 if(current.revision!==b.revision)throw new ClubError(409,'Данные уже изменились. Обнови список.');
 // A re-entry preserves the previous knockout. Undoing a bust removes only that entry's credit.
 if(next.reentries<old.reentries){
  await q('DELETE FROM knockout_credits WHERE victim=? AND entry_no>=?',old.id,next.reentries);
 }else if(old.out&&!out&&next.reentries===old.reentries){
  await q('DELETE FROM knockout_credits WHERE victim=? AND entry_no=?',old.id,old.reentries);
 }
 if(out&&!old.out&&b.winner){
  const winner=players.find(p=>p.id===b.winner&&!p.out&&p.id!==old.id);
  if(!winner)throw new ClubError(409,'Выберите другого игрока, который ещё в игре.');
  await q('INSERT INTO knockout_credits VALUES(?,?,?,?)',event.id,old.id,next.reentries,winner.id);
 }
 const [prev]=await q('SELECT eliminated FROM local_seats WHERE registration_id=?',old.id);
 const order=out?Number(prev?.eliminated??(await q('SELECT COALESCE(MAX(eliminated),0)+1 AS n FROM local_seats'))[0].n):null;
 await q(`INSERT INTO local_seats(registration_id,reentries,rebuy,addon,eliminated) VALUES(?,?,?,?,?)
 ON CONFLICT(registration_id) DO UPDATE SET reentries=excluded.reentries,rebuy=excluded.rebuy,addon=excluded.addon,eliminated=excluded.eliminated`,old.id,next.reentries,next.rebuy,next.addon,order);
 await q('UPDATE pilot_registrations SET revision=revision+1,updated_at=? WHERE id=?',stamp,old.id);
 return {old,next:{...next,out,winner:out&&!old.out?b.winner:undefined}};
}
