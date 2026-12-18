import {randomUUID} from 'node:crypto';
import {ClubError,type Event} from '../core/club.ts';
import {stages} from './structures.ts';
import {seats,extras} from './local-players.ts';
import type {Query} from './club.ts';

type Config={title:string;theme:string;chips:number;ante:boolean;rows:ReturnType<typeof stages>};
type Timer={version:string;phase:'ready'|'running'|'paused'|'end';index:number;at:number;left:number;transition:number|null;config:Config};
function ready(config:Config):Timer{
 return {config,index:0,version:randomUUID(),phase:'ready',at:0,left:config.rows[0].min*60000,transition:null};
}
export function advance(s:Timer,now:number){
 if(s.phase!=='running')return;
 const rows=s.config.rows;
 while(s.at<=now){
  if(s.index+1===rows.length){s.phase='end';s.left=0;s.transition=null;return}
  const prev=rows[s.index++];
  s.transition=!!prev.rest!==!!rows[s.index].rest?s.at:null;
  s.at+=rows[s.index].min*60000;
 }
 s.left=s.at-now;
}
export async function sharedClock(q:Query,event:Event,b:Record<string,unknown>,now:number,start:()=>Promise<void>,server:boolean){
 if(event.finishedAt||event.rules.archived||event.rules.kind!=='Турнир')throw new ClubError(409,'Турнир недоступен.');
 const [saved]=await q('SELECT state FROM shared_clocks WHERE event_id=?',event.id);
 const rules=event.rules;
 const chips=(await seats(q,event.id)).reduce((sum,p)=>sum+rules.stack+extras(p,rules.stack),0);
 const turbo=rules.id==='turbo';
 const defaultRows=(turbo?[100,300,500,0,600,800,1000]:[100,200,300,0,400,500,600]).map((sb,i)=>sb?{sb,bb:sb*2,ante:i>3?sb*2:turbo?[0,100,200][i]:i===2?100:0,min:turbo?10:20}:{rest:true,min:10});
 let s:Timer=saved?JSON.parse(String(saved.state)):ready({title:rules.name,theme:rules.coverId==='ghost-seat'?'ghost':'classic',ante:false,chips,rows:stages(rules.structure?.rows||defaultRows)});
 let changed=!saved||s.config.chips!==chips||s.config.title!==rules.name;
 s.config.chips=chips;s.config.title=rules.name;
 const action=b.action;
 if(action!=='read'){
  if(b.version!==s.version)throw new ClubError(409,'Другой пульт уже изменил таймер. Проверьте текущее состояние.');
  advance(s,now);
  if(action!=='save'&&(s.index!==b.index||s.phase!==b.phase))throw new ClubError(409,'Этап уже сменился. Повторите команду.');
  if(action==='save'){
   const cfg=b.config as Partial<Config>;
   if(!cfg||!['classic','ghost'].includes(String(cfg.theme))||typeof cfg.ante!=='boolean')throw new ClubError(400,'Проверьте оформление.');
   const rows=stages(cfg.rows);
   if((s.phase!=='ready'||s.index!==0)&&JSON.stringify(rows)!==JSON.stringify(s.config.rows))throw new ClubError(409,'Для изменения уровней сбросьте таймер.');
   s.config={...s.config,rows,ante:cfg.ante,theme:String(cfg.theme)};
   if(s.phase==='ready'&&!s.index)s=ready(s.config);
  }else if(action==='reset')s=ready(s.config);
  else if(action==='pause'&&s.phase==='running'){s.phase='paused';s.at=0;s.transition=null}
  else if(action==='play'&&(s.phase==='paused'||s.phase==='ready')){
   if(s.phase==='ready')await start();
   s.phase='running';s.at=now+s.left;s.transition=null;
  }else if(action==='next'||action==='back'){
   const prev=s.config.rows[s.index];
   s.index+=action==='next'?1:-1;
   const row=s.config.rows[s.index];
   if(!row)throw new ClubError(409,'Этап недоступен.');
   if(s.phase==='end')s.phase='paused';
   s.left=row.min*60000;s.at=s.phase==='running'?now+s.left:0;
   s.transition=s.phase==='running'&&!!prev.rest!==!!row.rest?now:null;
  }else throw new ClubError(400,'Команда недоступна.');
  changed=true;
 }
 if(changed){
  s.version=randomUUID();
  const state=JSON.stringify(s);
  await q('INSERT INTO shared_clocks VALUES(?,?) ON CONFLICT(event_id) DO UPDATE SET state=excluded.state',event.id,state);
  if(server)await q('UPDATE desktop_broadcast SET state=? WHERE event_id=?',state,event.id);
 }
 return {status:200,body:{clock:s,now}};
}
