import {legacyScoring,scoringRules,saveRules,score100,validateFormula,recalculate} from './scoring.ts';
import {balancePlans,seatingHistory} from './balance.ts';
import {sharedClock} from './shared-clock.ts';
import {accessPanel} from './access.ts';
import {listStructures,saveStructure} from './structures.ts';
import {ranking} from './ranking.ts';
import {notifier,noticeList} from './local-notifications.ts';
import {arrange,readSeating,releasePosition,defaultLayout} from './local-seating.ts';
import {directory,seats,extras,updateSeat} from './local-players.ts';
import { randomUUID } from 'node:crypto';
import { changeBooking, ClubError, eventTime, templates, tournamentStats, validateEvent, type Event, type Registration } from '../core/club.ts';
import { DEV_USER, type Store } from './store.ts';

type Row = Record<string,unknown>;
export type Query = (sql:string,...args:(string|number|null)[])=>Promise<Row[]>;
export type ClubTransaction = <T>(run:(query:Query)=>Promise<T>)=>Promise<T>;
const iso=(ms:number)=>new Date(ms).toISOString();
const uuid=(id:unknown):id is string=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
const readEvent=(r:Row):Event=>({id:String(r.id),rules:JSON.parse(String(r.rules_json)),capacity:Number(r.capacity),startsAt:String(r.starts_at),publishedAt:r.published_at?String(r.published_at):null,finishedAt:r.finished_at?String(r.finished_at):null,revision:Number(r.revision)});
const readBooking=(r:Row):Registration=>({id:String(r.id),status:r.status as Registration['status'],attended:r.attended===1,revision:Number(r.revision)});
const statsOf=(r:Row)=>r.registration_id?{place:r.place,knockouts:r.knockouts,reentries:r.reentries,extraChips:r.extra_chips,points:r.points100===null?null:Number(r.points100)/100}:null;
const writeResult='INSERT INTO pilot_results(event_id,registration_id,place,knockouts,reentries,extra_chips,points100,updated_at) VALUES (?,?,?,?,?,?,?,?)';
const insertEvent='INSERT INTO pilot_events(id,rules_json,starts_at,capacity) VALUES (?,?,?,?)';
// Display-only sample from the supplied tournament poster. These terms never
// change a template's stack, capacity, deadlines or records, and are not payments.
const sampleAnnouncement={
 address:'г. Астрахань, ул. Чернышевского, 8',
 entryRub:1000,
 bonuses:['Crazy Hand 7/2: +10 000 к стеку','Бонус за пунктуальность: +5 000 к стеку',
  'Отзыв в 2ГИС: +10 000 к стеку','Кальянный бонус: +10 000 к стеку']
};
export function pilotSeed(now=Date.now()){
 const day=86400000,evening=Math.floor((now+4*3600000)/day)*day+15*3600000;
 const schedule=[Math.ceil((now+30*60000)/300000)*300000,evening+day,evening+3*day];
 return templates.map((rules,i)=>({sql:insertEvent,args:[randomUUID(),JSON.stringify(rules),iso(schedule[i]),rules.capacity]}));
}

// Two finished fixtures for the same demo player and a table ready for closing.
export function pilotExamples(now=Date.now()){
 const commands:{sql:string;args:(string|number)[]}[]=[];
 const add=(sql:string,...args:(string|number)[])=>commands.push({sql,args});
 for(const id of [DEV_USER,'pilot:vera','pilot:roman'])add("INSERT INTO users(id,role) VALUES (?,'player') ON CONFLICT DO NOTHING",id);
 for(const [index,offset] of [8,3,0].entries()){
  const id=randomUUID(),start=iso(now-offset*86400000-2*3600000);
  add(insertEvent,id,JSON.stringify(templates[index===0?1:2]),start,8);
  if(offset)add('UPDATE pilot_events SET finished_at=? WHERE id=?',iso(now-offset*86400000),id);
  for(const [seat,user] of [DEV_USER,'pilot:vera','pilot:roman'].entries()){
   const reg=randomUUID();
   add("INSERT INTO pilot_registrations(id,event_id,player_id,status,attended,updated_at) VALUES (?,?,?,'confirmed',1,?)",reg,id,user,start);
   if(offset){
    const place=([ [2,1,3],[1,3,2] ][index])[seat];
    add(writeResult,id,reg,place,place===1?2:place===2&&index===1?1:0,index===1&&seat===0?1:0,
     index===1&&seat===0?5000:0,[10000,6500,2500][place-1],iso(now-offset*86400000));
   }
  }
 }
 return commands;
}

// A player only receives their own position, never other players' identities.
async function playerStanding(q:Query,userId:string){
 const where=userId.startsWith('tg:')?" AND r.player_id LIKE 'tg:%'":" AND r.player_id NOT LIKE 'tg:%'";
 const [row]=await q(`WITH scores AS (
   SELECT r.player_id,SUM(s.points100) AS score
   FROM pilot_registrations r
   JOIN pilot_results s ON s.registration_id=r.id AND s.event_id=r.event_id
   JOIN pilot_events e ON e.id=r.event_id
   WHERE e.finished_at IS NOT NULL AND e.published_at IS NOT NULL AND r.attended=1 AND r.status='confirmed'
    AND s.points100 IS NOT NULL${where}
   GROUP BY r.player_id
  ), standings AS (
   SELECT player_id,score,RANK() OVER(ORDER BY score DESC) AS position_in_club FROM scores
  )
  SELECT (SELECT COUNT(*) FROM scores) AS players,score,position_in_club
   FROM (SELECT 1 AS anchor) AS base LEFT JOIN standings ON player_id=?`,userId);
 return {rank:row.position_in_club==null?null:Number(row.position_in_club),players:Number(row.players),
  points:row.score==null?null:Number(row.score)/100};
}

export async function clubApi(store:Store,userId:string,localManager:boolean,method:string,path:string,body:unknown,clock=Date.now,serverDesktop=false,mobileEvent?:string){
 try{
  return await store.club(async q=>{
   const row=(await q('SELECT role FROM users WHERE id=?',userId))[0];
   const manage=['owner','administrator','manager'].includes(String(row?.role))||(userId===DEV_USER&&localManager);
   const admin=path==='/api/club/manage'||path.startsWith('/api/club/manage/');
   if(admin&&!manage)throw new ClubError(403,'Нужны права управляющего.');
   const now=clock(),stamp=iso(now);
   const b:Row=body&&typeof body==='object'&&!Array.isArray(body)?body as Row:{};
   const eventById=async(id:unknown)=>{
    const event=uuid(id)?(await q('SELECT * FROM pilot_events WHERE id=?',id))[0]:null;
    if(!event)throw new ClubError(404,'Событие не найдено.');
    return readEvent(event);
   };
   const reserved=async(id:string)=>Number((await q("SELECT COUNT(*) AS n FROM pilot_registrations WHERE event_id=? AND status<>'cancelled'",id))[0].n);
   const checkRevision=(expected:number)=>{if(b.revision!==expected)throw new ClubError(409,'Данные уже изменились. Обнови расписание.');};
   const audit=async(action:string,eventId:string,target:string,before:unknown,after:unknown)=>{
    await q('INSERT INTO pilot_audit(id,actor_id,action,event_id,target_id,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?,?)',
     randomUUID(),userId,action,eventId,target,before?JSON.stringify(before):null,JSON.stringify(after),stamp);
   };
   const desktop=admin&&manage&&!!store.saveProfile&&(serverDesktop||localManager&&userId===DEV_USER);
   if(mobileEvent!==undefined){
    if(!desktop)throw new ClubError(403,'Нужен доступ к пульту.');
    const event=await eventById(mobileEvent);
    if(event.finishedAt||event.rules.archived||event.rules.kind!=='Турнир')throw new ClubError(409,'Турнир недоступен.');
   }
   if(path==='/api/club/manage/access'){
    const demo=localManager&&userId===DEV_USER&&!serverDesktop;
    if(!desktop||(!demo&&row?.role!=='owner'))throw new ClubError(403,'Доступно только владельцу.');
    return accessPanel(q,userId,demo,method==='POST'?b:null,stamp);
   }
   if(desktop&&method==='GET'&&path==='/api/club/manage/notifications'){
    return {status:200,body:{messages:await noticeList(q),enabled:!!store.localRecipient,serverDesktop}};
   }
   if(desktop&&method==='POST'&&['/api/club/manage/start','/api/club/manage/clock'].includes(path)){
    const event=await eventById(b.eventId);
    if(event.finishedAt||event.rules.archived||event.rules.kind!=='Турнир')throw new ClubError(409,'Турнир недоступен.');
    const start=async()=>{
    const first=await q('INSERT INTO local_tournament_starts VALUES (?,?) ON CONFLICT DO NOTHING RETURNING event_id',event.id,stamp);
    if(first.length){
     const positions=(await readSeating(q,event.id)).positions;
     const notify=notifier(q,store,event,stamp);
     const players=await q("SELECT r.id FROM pilot_registrations r LEFT JOIN local_seats s ON s.registration_id=r.id WHERE r.event_id=? AND r.status='confirmed' AND s.eliminated IS NULL",event.id);
     for(const player of players)await notify('start',String(player.id),positions.get(String(player.id)));
     await audit('start',event.id,event.id,null,{players:players.length});
    }
    };
    if(path.endsWith('/clock'))return sharedClock(q,event,b,now,start,serverDesktop);
    await start();
    return {status:200,body:{started:true}};
   }
   if(desktop&&method==='POST'&&path==='/api/club/manage/scoring'){
    const event=await eventById(b.eventId);
    checkRevision(event.revision);
    if(event.rules.kind!=='Турнир'||event.rules.archived||event.publishedAt)throw new ClubError(409,'Формула опубликованных итогов зафиксирована.');
    const rules=await scoringRules(q),club=rules.get('club')!,previous=rules.get(event.id);
    if((previous?.revision??0)!==b.formulaRevision||(b.useForNew&&club.revision!==b.clubRevision))
     throw new ClubError(409,'Формула уже изменилась. Откройте настройки заново.');
    const formula=validateFormula(b.formula);
    if(b.useForNew===true){
     if(!['owner','administrator'].includes(String(row?.role))&&!(localManager&&userId===DEV_USER))throw new ClubError(403,'Изменить формулу клуба может владелец или администратор.');
     await saveRules(q,'club',formula);
    }
    if(event.finishedAt){
     if(b.recalculate!==true)throw new ClubError(409,'Подтвердите пересчёт черновика.');
     await recalculate(q,event.id,formula,stamp,b.revisions);
    }
    await saveRules(q,event.id,formula);
    await q('UPDATE pilot_events SET revision=revision+1 WHERE id=?',event.id);
    await audit('scoring',event.id,event.id,previous??legacyScoring,{formula,useForNew:b.useForNew===true});
   }else if(desktop&&method==='POST'&&path==='/api/club/manage/structures'){
    await saveStructure(q,b,userId,stamp);
   }else if(method==='POST'&&path==='/api/club/manage/seating'&&desktop){
    const event=await eventById(b.eventId);
    if(b.action==='history')return {status:200,body:{history:await seatingHistory(q,event.id)}};
    const change=await arrange(q,event,b);
    const notify=notifier(q,store,event,stamp);
    const old=change.before.positions,next=change.after.positions;
    for(const id of new Set([...Object.keys(old),...Object.keys(next)])){
     if(old[id]?.table!==next[id]?.table||old[id]?.seat!==next[id]?.seat)await notify('seat',id,next[id]);
    }
    await audit('seating',event.id,event.id,change.before,change.after);
   }else if(method==='POST'&&path==='/api/club/manage/seat'&&desktop){
    const event=await eventById(b.eventId);
    const change=await updateSeat(q,event,b,stamp);
    if(change.next.out)await releasePosition(q,event.id,change.old.id);
    await audit('seat',event.id,change.old.id,change.old,change.next);
   }else if(method==='POST'&&path==='/api/club/manage/guest'&&desktop){
    const event=await eventById(b.eventId);checkRevision(event.revision);
    if(!eventTime(event,now).open||event.rules.kind!=='Турнир'||await reserved(event.id)>=event.capacity)
     throw new ClubError(409,'Регистрация закрыта или мест больше нет.');
    if(typeof b.playerId==='string'&&desktop){
     if(!(await directory(q)).some(p=>p.id===b.playerId))throw new ClubError(404,'Игрок не найден.');
     const [reg]=await q('SELECT id,status FROM pilot_registrations WHERE event_id=? AND player_id=?',event.id,b.playerId);
     if(reg&&reg.status!=='cancelled')throw new ClubError(409,'Игрок уже в списке.');
     const id=reg?String(reg.id):randomUUID();
     if(reg)await q("UPDATE pilot_registrations SET status='confirmed',revision=revision+1,updated_at=? WHERE id=?",stamp,id);
     else await q("INSERT INTO pilot_registrations(id,event_id,player_id,status,updated_at) VALUES (?,?,?,'confirmed',?)",id,event.id,b.playerId,stamp);
     await audit('guest',event.id,id,null,{playerId:b.playerId});
     if(desktop)await notifier(q,store,event,stamp)('confirm',id);
    }else{
    if(typeof b.name!=='string'||!b.name.trim()||b.name.length>40)throw new ClubError(400,'Укажи имя игрока до 40 символов.');
    const id=randomUUID(),guest='guest:'+id+':'+b.name.trim();
    await q("INSERT INTO users(id,role) VALUES (?,'player')",guest);
    await q("INSERT INTO pilot_registrations(id,event_id,player_id,status,updated_at) VALUES (?,?,?,'confirmed',?)",id,event.id,guest,stamp);
    await audit('guest',event.id,id,null,{name:b.name.trim()});
     if(desktop)await notifier(q,store,event,stamp)('confirm',id);
    }
   }else if(method==='POST'&&path==='/api/club/manage/archive'&&desktop){
    const event=await eventById(b.id);checkRevision(event.revision);
    if(event.rules.kind!=='Турнир'||eventTime(event,now).started||await reserved(event.id))
     throw new ClubError(409,'Удалить можно только будущий турнир без заявок.');
    await q('UPDATE pilot_events SET rules_json=?,revision=revision+1 WHERE id=?',JSON.stringify({...event.rules,archived:true}),event.id);
    await audit('archive',event.id,event.id,event,await eventById(event.id));
   }else if(method==='POST'&&path==='/api/club/manage/finish'){
    const event=await eventById(b.eventId);checkRevision(event.revision);
    if(!eventTime(event,now).started||event.finishedAt)throw new ClubError(409,'Завершить можно только начавшееся событие.');
    if((await q("SELECT id FROM pilot_registrations WHERE event_id=? AND status='pending'",event.id)).length)
     throw new ClubError(409,'Сначала разбери заявки, которые ждут ответа.');
    const present=Number((await q('SELECT COUNT(*) AS n FROM pilot_registrations WHERE event_id=? AND attended=1',event.id))[0].n);
    if(present<1||b.attended!==present||b.reserved!==await reserved(event.id))
     throw new ClubError(409,'Проверь список участников и отметь явку перед завершением.');
    await q('UPDATE pilot_events SET finished_at=?,revision=revision+1 WHERE id=?',stamp,event.id);
    if(store.saveProfile&&event.rules.kind==='Турнир'){
     const rules=await scoringRules(q);
     const formula=(rules.get(event.id)??legacyScoring).formula;
     if(!rules.has(event.id))await saveRules(q,event.id,formula);
     const seatsNow=await seats(q,event.id);
     if(b.revisions){
      const current=await q('SELECT id,revision FROM pilot_registrations WHERE event_id=? AND attended=1',event.id);
      if(current.some(r=>(b.revisions as Row)[String(r.id)]!==r.revision))throw new ClubError(409,'Данные игроков изменились. Обновите результаты.');
     }
     for(const s of seatsNow){
      if(!desktop&&s.place===null)continue;
      await q(writeResult,event.id,s.id,s.place,s.knockouts,s.reentries,extras(s,event.rules.stack),score100(formula,present,s.place,s.knockouts),stamp);
     }
    }
    await audit('finish',event.id,event.id,event,await eventById(event.id));
   }else if(method==='POST'&&path==='/api/club/manage/publish'){
    const event=await eventById(b.eventId);checkRevision(event.revision);
    if(!event.finishedAt||event.rules.kind!=='Турнир')throw new ClubError(409,'Сначала завершите турнир.');
    const [existing]=await q('SELECT published_at FROM pilot_events WHERE id=?',event.id);
    if(existing.published_at)throw new ClubError(409,'Итоги уже опубликованы.');
    const entries=await q(`SELECT r.id,r.revision,s.* FROM pilot_registrations r LEFT JOIN pilot_results s ON s.registration_id=r.id
     WHERE r.event_id=? AND r.attended=1 AND r.status='confirmed'`,event.id);
    if(b.revisions&&entries.some(r=>(b.revisions as Row)[String(r.id)]!==r.revision))throw new ClubError(409,'Черновик изменился. Проверьте результаты перед публикацией.');
    if(!entries.length||entries.some(r=>r.place==null||r.points100==null))throw new ClubError(409,'Заполните место и очки для каждого участника с явкой.');
    await q('UPDATE pilot_events SET published_at=?,revision=revision+1 WHERE id=?',stamp,event.id);
    const notify=notifier(q,store,event,stamp);
    for(const entry of entries)await notify('result',String(entry.id),undefined,statsOf(entry)! as Parameters<typeof notify>[3]);
    await audit('publish',event.id,event.id,null,{count:entries.length});
   }else if(method==='POST'&&path==='/api/club/manage/result'){
    const event=await eventById(b.eventId);
    if(!event.finishedAt||event.rules.kind!=='Турнир')throw new ClubError(409,'Результаты доступны после завершения турнира.');
    const r=uuid(b.id)?(await q("SELECT * FROM pilot_registrations WHERE event_id=? AND id=? AND attended=1 AND status='confirmed'",event.id,b.id))[0]:null;
    if(!r)throw new ClubError(404,'Игрок не участвовал в этом турнире.');
    const current=readBooking(r);checkRevision(current.revision);
    const n=Number((await q('SELECT COUNT(*) AS n FROM pilot_registrations WHERE event_id=? AND attended=1',event.id))[0].n);
    const s=tournamentStats(b.stats,n);
    if(b.automatic===true){
     const rules=await scoringRules(q);
     s.points100=score100((rules.get(event.id)??legacyScoring).formula,n,s.place,s.knockouts??0);
    }
    if(s.place!==null&&(await q('SELECT registration_id FROM pilot_results WHERE event_id=? AND place=? AND registration_id<>?',event.id,s.place,current.id)).length)
     throw new ClubError(409,'Это место уже занято в данном турнире. Проверь результаты обоих игроков.');
    const old=(await q('SELECT * FROM pilot_results WHERE event_id=? AND registration_id=?',event.id,current.id))[0];
    await q(writeResult+' ON CONFLICT(registration_id) DO UPDATE SET place=excluded.place,knockouts=excluded.knockouts,reentries=excluded.reentries,extra_chips=excluded.extra_chips,points100=excluded.points100,updated_at=excluded.updated_at',
     event.id,current.id,s.place,s.knockouts,s.reentries,s.extraChips,s.points100,stamp);
    await q('UPDATE pilot_registrations SET revision=revision+1,updated_at=? WHERE id=?',stamp,current.id);
    await audit(old?'correct':'result',event.id,current.id,old?statsOf(old):null,{place:s.place,knockouts:s.knockouts,reentries:s.reentries,extraChips:s.extraChips,points:s.points100===null?null:s.points100/100});
   }else if(method==='POST'&&path==='/api/club/manage/event'){
    const edit=b.action==='edit',copy=b.action==='copy';
    if((!edit&&!copy&&b.action!=='create')||!uuid(b.id))throw new ClubError(400,'Проверь параметры события.');
    const source=edit||copy?await eventById(edit?b.id:b.sourceId):null;
    if(source)checkRevision(source.revision);
    let rules:Event['rules']|undefined=source?.rules??templates.find(t=>t.id===b.templateId);
    if(!rules)throw new ClubError(400,'Выбери один из шаблонов.');
    if(b.desktop===true){
     if(!desktop)throw new ClubError(403,'Нужен вход через панель управления.');
     const template=templates.find(t=>t.id===b.templateId&&t.kind==='Турнир');
     if(!template||rules.kind!=='Турнир'||typeof b.name!=='string'||!b.name.trim()||b.name.length>45||
        typeof b.entryRub!=='number'||!Number.isInteger(b.entryRub)||b.entryRub<0||b.entryRub>9999999||
        typeof b.registration!=='number'||![0,1,2].includes(b.registration))
      throw new ClubError(400,'Проверь название, взнос и статус турнира.');
     rules={...template,name:b.name.trim(),entryRub:b.entryRub,registration:b.registration};
    }
    if(b.structureId!==undefined){
     if(!desktop||source)throw new ClubError(400,'Выберите структуру при создании турнира.');
     const structure=(await listStructures(q)).find(s=>s.id===b.structureId);
     if(!structure||structure.revision!==b.structureRevision)throw new ClubError(409,'Структура изменилась. Выберите шаблон заново.');
     rules={...rules,structure};
    }else if(source?.rules.structure)rules={...rules,structure:source.rules.structure};
    if(b.coverId!==undefined){
     if(rules.kind!=='Турнир'||typeof b.coverId!=='string'||!['classic','turbo','ghost-seat','mystery-bounty'].includes(b.coverId))
      throw new ClubError(400,'Выбери обложку турнира из каталога.');
     rules={...rules,coverId:b.coverId};
    }
    if(edit&&source&&(eventTime(source,now).started||(await q('SELECT id FROM pilot_registrations WHERE event_id=? AND attended=1',source.id)).length))
     throw new ClubError(409,'После начала или отметки явки менять событие нельзя.');
    validateEvent(b.startsAt,b.capacity,edit?await reserved(b.id):0,now);
    const capacity=b.capacity as number,startsAt=b.startsAt as string;
    if(edit)await q('UPDATE pilot_events SET starts_at=?,capacity=?,rules_json=?,revision=revision+1 WHERE id=?',startsAt,capacity,JSON.stringify(rules),b.id);
    else{
     if((await q('SELECT id FROM pilot_events WHERE id=?',b.id)).length)throw new ClubError(409,'Событие уже создано. Обнови расписание.');
     await q(insertEvent,b.id,JSON.stringify(rules),startsAt,capacity);
     if(rules.kind==='Турнир'){
      const scores=await scoringRules(q);
      await saveRules(q,b.id,(copy&&source?scores.get(source.id):null)?.formula??scores.get('club')!.formula);
     }
    }
    await audit(String(b.action),b.id,b.id,source,await eventById(b.id));
   }else if(method==='POST'&&(path==='/api/club/booking'||path==='/api/club/manage/booking')){
    const event=await eventById(b.eventId);
    const raw=admin
     ?(uuid(b.id)?(await q('SELECT * FROM pilot_registrations WHERE event_id=? AND id=?',event.id,b.id))[0]:undefined)
     :(await q('SELECT * FROM pilot_registrations WHERE event_id=? AND player_id=?',event.id,userId))[0];
    const current=raw?readBooking(raw):null;
    if(!admin&&b.action==='register'){
     if(current&&current.status!=='cancelled')throw new ClubError(409,'У тебя уже есть заявка на это событие.');
     checkRevision(current?.revision??0);
     if(event.revision!==b.eventRevision)throw new ClubError(409,'Условия события изменились. Проверь расписание.');
     if(!eventTime(event,now).open)throw new ClubError(409,'Запись на это событие завершена.');
     if(await reserved(event.id)>=event.capacity)throw new ClubError(409,'Свободных мест уже нет.');
     if(current)await q("UPDATE pilot_registrations SET status='pending',revision=revision+1,updated_at=? WHERE id=?",stamp,current.id);
     else await q("INSERT INTO pilot_registrations(id,event_id,player_id,status,updated_at) VALUES (?,?,?,'pending',?)",randomUUID(),event.id,userId,stamp);
    }else{
     if(!admin&&b.action!=='cancel')throw new ClubError(403,'Игрок может только подать или отменить свою заявку.');
     if(!current)throw new ClubError(404,'Заявка не найдена.');
     checkRevision(current.revision);
     const next=changeBooking(event,current,b.action,now);
     if(store.saveProfile&&next.status==='cancelled')await releasePosition(q,event.id,current.id);
     if(store.saveProfile&&b.action==='undo'){
      await q('DELETE FROM knockout_credits WHERE victim=? OR winner=?',current.id,current.id);
      await q('DELETE FROM local_seats WHERE registration_id=?',current.id);
     }
     await q('UPDATE pilot_registrations SET status=?,attended=?,revision=?,updated_at=? WHERE id=?',next.status,next.attended?1:0,next.revision,stamp,next.id);
     if(desktop&&b.action==='confirm')await notifier(q,store,event,stamp)('confirm',current.id);
     if(admin)await audit(String(b.action),event.id,next.id,current,next);
    }
   }else if(method!=='GET'||(path!=='/api/club'&&path!=='/api/club/manage'))throw new ClubError(404,'Раздел не найден.');

   const rows=await q('SELECT * FROM pilot_events ORDER BY starts_at,id');
   const totals=await q("SELECT event_id,COUNT(*) AS reserved,SUM(attended) AS present FROM pilot_registrations WHERE status<>'cancelled' GROUP BY event_id");
   const scope=admin?"(r.status<>'cancelled' OR r.player_id=?)":'r.player_id=?';
   const regs=await q('SELECT r.*,s.registration_id,s.place,s.knockouts,s.reentries,s.extra_chips,s.points100 FROM pilot_registrations r LEFT JOIN pilot_results s ON r.event_id=s.event_id AND r.id=s.registration_id WHERE '+scope+' ORDER BY r.updated_at',userId);
   const scores=desktop&&!mobileEvent?await scoringRules(q):null;
   const defaults=scores?.get('club');
   const profiles=desktop?await directory(q):[];
   const seatData=desktop?await seats(q):[];
   const seating=store.saveProfile?await readSeating(q):null;
   const published=new Set(rows.filter(r=>r.published_at).map(r=>r.id));
   const person=(r:Row)=>({...(seating?.positions.has(String(r.id))?{position:seating.positions.get(String(r.id))}:{}),...(desktop?{playerId:r.player_id,seat:seatData.find(s=>s.id===r.id)}:{}),...readBooking(r),stats:admin||published.has(r.event_id)?statsOf(r):null,label:desktop?profiles.find(p=>p.id===r.player_id)?.name??'Игрок':localManager&&String(r.player_id).startsWith('guest:')?String(r.player_id).slice(43):r.player_id===userId?'Ты':r.player_id==='pilot:vera'?'Вера · тест':r.player_id==='pilot:roman'?'Роман · тест':'Игрок'});
   const events=rows.map(readEvent).filter(e=>!e.rules.archived).map(event=>{
    const people=regs.filter(r=>r.event_id===event.id),mine=people.find(r=>r.player_id===userId);
    const tally=totals.find(r=>r.event_id===event.id);
    const players=admin?people.filter(r=>r.status!=='cancelled').map(person):[];
    const layout=seating?.layouts.get(event.id)??defaultLayout(event.capacity);
    const plans=desktop&&!event.finishedAt&&event.rules.kind==='Турнир'
      ?balancePlans(event.id,layout,players.filter(p=>p.status==='confirmed'&&!p.seat?.out)):[];
    const pinned=scores?.get(event.id);
    return {...event,...eventTime(event,now),
     ...(defaults?{scoring:{formula:(pinned??legacyScoring).formula,revision:pinned?.revision??0,clubRevision:defaults.revision,club:defaults.formula,
      canSetDefault:['owner','administrator'].includes(String(row?.role))||localManager&&userId===DEV_USER}}:{}),
     ...(!event.finishedAt&&event.rules.kind==='Турнир'?{announcement:event.rules.entryRub==null?sampleAnnouncement:{address:sampleAnnouncement.address,entryRub:event.rules.entryRub,bonuses:[]}}:{}),
     available:event.capacity-Number(tally?.reserved??0),attended:Number(tally?.present??0),mine:mine?person(mine):null,
     ...(desktop?{layout:{...layout,plans},chips:seatData.filter(s=>s.eventId===event.id).reduce((sum,s)=>sum+event.rules.stack+extras(s,event.rules.stack),0)}:{}),
     ...(admin?{players}:{})};
   });
   if(mobileEvent!==undefined){
    const event=events.find(e=>e.id===mobileEvent)!;
    const {open,canCheckIn,available,revision,attended,layout,capacity}=event;
    const players=event.players!.map(({id,label,status,revision,position,seat,attended})=>({id,label,status,revision,position,seat,attended}));
    return {status:200,body:{event:{open,canCheckIn,available,revision,attended,layout,capacity,players}}};
   }
   const auditLog=admin?await q('SELECT action,event_id,target_id,created_at FROM pilot_audit ORDER BY created_at DESC LIMIT 50'):[];
   return {status:200,body:{sandbox:true,manage,...(desktop?{profiles,structures:await listStructures(q)}:{}),events,ranking:await ranking(q,userId,now),standing:await playerStanding(q,userId),now:stamp,...(admin?{templates,audit:auditLog}:{})}};
  });
 }catch(e){
  if(e instanceof ClubError)return {status:e.status,body:{error:'CLUB',message:e.message}};
  throw e;
 }
}
