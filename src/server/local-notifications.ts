import type {Query} from './club.ts';
import {DEV_USER,type Store} from './store.ts';
import type {Event} from '../core/club.ts';
import {directory} from './local-players.ts';

type Kind='confirm'|'start'|'seat'|'result';
type Spot={table:number;seat:number};
type Stats={place:number|null;points:number|null;knockouts:number|null;reentries:number|null;extraChips:number|null};
const titles={confirm:'Регистрация подтверждена',start:'Турнир начался',seat:'Ваше место',result:'Результаты турнира'};
const fmt=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Astrakhan',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
const number=(n:number)=>n.toLocaleString('ru-RU');
export function message(kind:Kind,event:Event,spot?:Spot,stats?:Stats){
 const header=kind==='seat'&&!spot?'Рассадка изменена':titles[kind];
 const lines=['♠ Фул Хаус Лаундж',header,'«'+event.rules.name+'»'];
 if(kind==='confirm')lines.push(fmt.format(new Date(event.startsAt))+' · Астрахань (UTC+4)');
 if(kind==='start'||kind==='seat'){
  lines.push(spot?'Стол '+spot.table+' · Место '+spot.seat:kind==='start'?'Подойдите к организатору за номером стола.':'Прежнее место освобождено. Дождитесь нового назначения.');
 }
 if(kind==='result'&&stats){
  for(const [field,label] of Object.entries({place:'Место',points:'Очки',knockouts:'Нокауты',reentries:'Повторные входы',extraChips:'Дополнительные фишки'})){
   const value=stats[field as keyof Stats];
   if(value!=null)lines.push(label+' · '+number(value));
  }
 }
 return lines.join('\n');
}
export function localTelegram(env:NodeJS.ProcessEnv){
 const token=env.FHL_LOCAL_BOT_TOKEN||'';
 const demo=env.FHL_LOCAL_TEST_CHAT||'';
 const allowed=new Set((env.FHL_LOCAL_TELEGRAM_IDS||'').split(',').map(s=>s.trim()).filter(s=>/^[1-9]\d{0,15}$/.test(s)));
 const enabled=env.FHL_LOCAL_SEND==='yes'&&/^\d+:[\w-]+$/.test(token)&&(/^[1-9]\d{0,15}$/.test(demo)||allowed.size>0);
 function target(player:string){
  if(!enabled)return null;
  if(player===DEV_USER&&/^[1-9]\d{0,15}$/.test(demo))return demo;
  return player.startsWith('tg:')&&allowed.has(player.slice(3))?player.slice(3):null;
 }
 return {target,enabled,token,test:true};
}
export function notifier(q:Query,store:Store,event:Event,stamp:string){
 return async(kind:Kind,id:string,spot?:Spot,stats?:Stats)=>{
  if(event.rules.kind!=='Турнир')return;
  const [reg]=await q("SELECT player_id FROM pilot_registrations WHERE event_id=? AND id=? AND status='confirmed'",event.id,id);
  if(!reg)return;
  const body=message(kind,event,spot,stats);
  if(kind==='result'){
   const [last]=await q('SELECT body FROM local_notifications WHERE registration_id=? AND kind=? ORDER BY id DESC LIMIT 1',id,kind);
   if(last?.body===body)return;
  }
  const target=store.localRecipient?.(String(reg.player_id))??null;
  await q('INSERT INTO local_notifications(event_id,registration_id,kind,body,created_at,delivery,target) VALUES (?,?,?,?,?,?,?)',
   event.id,id,kind,body,stamp,target?'queued':'preview',target);
 };
}
export async function noticeList(q:Query){
 const people=await directory(q);
 const rows=await q(`SELECT n.id,n.kind,n.body,n.created_at,n.delivery,n.reason,n.sent_at,r.player_id
 FROM local_notifications n JOIN pilot_registrations r ON n.registration_id=r.id ORDER BY n.id DESC LIMIT 200`);
 return rows.map(({player_id,...row})=>({...row,recipient:people.find(p=>p.id===player_id)?.name??'Игрок'}));
}
export async function dispatchOne(store:Store,settings:ReturnType<typeof localTelegram>,request=fetch){
 if(!settings.enabled)return;
 const item=await store.club(async q=>{
  const [r]=await q(`SELECT n.*,r.player_id,r.status FROM local_notifications n JOIN pilot_registrations r ON r.id=n.registration_id
   WHERE n.delivery='queued' ORDER BY n.id LIMIT 1`);
  if(!r)return;
  const id=Number(r.id);
  if(r.status!=='confirmed'||settings.target(String(r.player_id))!==r.target||Date.now()-Date.parse(String(r.created_at))>300000){
   await q("UPDATE local_notifications SET delivery='skipped' WHERE id=?",id);return;
  }
  await q("UPDATE local_notifications SET delivery='sending' WHERE id=?",id);
  return r;
 });
 if(!item)return;
 let reason:string|null='Нет подтверждения от Telegram';
 try{
  const response=await request('https://api.telegram.org/bot'+settings.token+'/sendMessage',{
   method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(8000),
   body:JSON.stringify({chat_id:item.target,text:(settings.test?'[Локальный тест]\n':'')+item.body})
  });
  const result=await response.json() as {ok?:boolean};
  reason=response.ok&&result.ok===true?null:'Telegram · HTTP '+response.status;
 }catch{/* Never log a URL containing a token. */}
 await store.club(q=>q('UPDATE local_notifications SET delivery=?,sent_at=?,reason=? WHERE id=?',reason?'failed':'sent',reason?null:new Date().toISOString(),reason,Number(item.id)));
}
