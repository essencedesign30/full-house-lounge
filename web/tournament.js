import {modes,modeFor,modeCover} from '../src/core/formats.ts';
// Icon nodes from Lucide 1.8.0. See docs/LUCIDE-LICENSE.txt.
const icons={"gift":[["path",{"d":"M12 7v14"}],["path",{"d":"M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"}],["path",{"d":"M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"}],["rect",{"x":"3","y":"7","width":"18","height":"4","rx":"1"}]],"chevron":[["path",{"d":"m6 9 6 6 6-6"}]]};
const dateFormat=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Astrakhan',day:'numeric',month:'long'});
const timeFormat=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Astrakhan',hour:'2-digit',minute:'2-digit'});
const number=new Intl.NumberFormat('ru-RU');
const seatsForm=new Intl.PluralRules('ru-RU');
const places=n=>({one:'место',few:'места',many:'мест'}[seatsForm.select(n)]??'мест');
const serverNow=club=>Date.parse(club.data.now)+Math.max(0,Date.now()-club.receivedAt);
const formatTime=iso=>timeFormat.format(new Date(iso));
const pad=n=>String(n).padStart(2,'0');

export function countdownParts(deadline,now){
 const seconds=Math.max(0,Math.ceil((deadline-now)/1000));
 return [pad(Math.floor(seconds/3600)),pad(Math.floor(seconds/60)%60),pad(seconds%60)];
}

// Start when the renderer mounts the clock, including after an asynchronous
// React commit. Updating only its digits preserves the reader's scroll and focus.
function clockRef(club,refresh){
 let timer,frame;
 return clock=>{
  clearTimeout(timer);
  cancelAnimationFrame(frame);
  if(!clock)return;
  const deadline=Number(clock.dataset.tournamentDeadline);
  function tick(){
   if(!clock.isConnected)return;
   const now=serverNow(club);
   const values=countdownParts(deadline,now);
   clock.querySelectorAll('[data-tick]').forEach((el,i)=>{
    if(el.textContent!==values[i])el.textContent=values[i];
   });
   if(now>=deadline){refresh();return;}
   timer=setTimeout(tick,Math.min(1000,(deadline-now)%1000+25));
  }
  frame=requestAnimationFrame(tick);
 };
}

export const tournamentCovers=[
 ...modes.filter(m=>m.status==='tournament').map(m=>({id:modeCover(m.id),label:m.title})),
 {id:'turbo',label:'Турбо'},{id:'classic',label:'Классика (прежняя обложка)'},
 {id:'mystery-bounty',label:'Mystery Bounty (прежняя обложка)'},{id:'ghost-seat',label:'Ghost Seat (прежняя обложка)'}
];
export function coverFor(rules){
 if(tournamentCovers.some(c=>c.id===rules.coverId))return rules.coverId;
 const mode=modeFor(rules);
 if(mode)return modeCover(mode.id);
 const title=rules.name.toLowerCase();
 if(/mystery|мистери/.test(title))return modeCover('bounty');
 if(/ghost|(?:^|\s)гост(?:[ -]?сит)?(?:\s|$)|призрак/.test(title))return modeCover('ghost');
 if(/турбо|turbo/.test(title))return 'turbo';
 if(/классик|классическ|classic/.test(title))return 'classic';
 return tournamentCovers.find(c=>c.id===rules.id)?.id??'portrait';
}

// Reused on the practice link when there is no upcoming tournament.
export function coverArt(h){
 const span=(className,...children)=>h('span',{className},...children);
 const index=suit=>span('ace-index','A',span('ace-suit',suit));
 const ace=(cls,suit)=>span('fan-card '+cls,index(suit),span('ace-pip',suit),index(suit));
 const chip=cls=>span('chip '+cls,span('chip-print',cls==='chip-red'?'♦':'♠'));
 return h('span',{className:'cover-art','aria-hidden':'true'},
  ace('ace-heart','♥'),ace('ace-spade','♠'),chip('chip-dark'),chip('chip-red'));
}

export function tournamentCard(h,t,state,a,{nearest=false,booking,status,code}){
 const club=state.club, rules=t.rules, r=t.mine;
 const active=!!r&&r.status!=='cancelled', canCancel=active&&!r.attended&&(t.open||t.canCheckIn);
 const reserved=t.capacity-t.available,expanded=club.expandedEvent===t.id;
 const now=serverNow(club),start=Date.parse(t.startsAt),close=Date.parse(t.closesAt);
 const started=t.started||now>=start, open=t.open&&now<close;
 const clockEnd=started?close:start;
 const label=started?'Турнир идёт':nearest?'Ближайший турнир':'Турнир';
 const detailsId='conditions-'+t.id,bonusId='perks-'+t.id;
 const meta=t.announcement??{};
 const bonuses=Array.isArray(meta.bonuses)?meta.bonuses:[];
 const span=(className,...children)=>h('span',{className},...children);
 const div=(className,...children)=>h('div',{className},...children);
 const btn=(className,text,fn,props={})=>h('button',{className,type:'button',onClick:fn,disabled:state.busy,...props},text);
 const icon=name=>h('svg',{className:'tour-icon',width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':'true'},
  ...icons[name].map(([tag,props],i)=>h(tag,{...props,key:i})));
 const stat=(key,value)=>h('div',{className:'tour-stat',key},h('dt',null,key),h('dd',null,value));
 const controls=()=>{
  if(active&&club.confirm===r.id&&canCancel)return div('tour-confirm',
   h('p',null,'Отменить заявку '+code(r.id)+' и освободить место?'),
   div('tour-controls confirm-pair',
    btn('tour-more','Оставить',()=>a.clubPage({confirm:null})),
    btn('tour-join withdraw','Да, отменить',()=>booking(t,r,'cancel'))));
  const statusLabel=r?.attended?'Явка отмечена':active?'Вы записаны':open?'Мест нет':'Запись закрыта';
  const canJoin=!active&&open&&t.available>0;
  return div('tour-controls',
   btn('tour-more',span('tour-more-copy','Подробнее',icon('chevron')),
    ()=>{
     a.clubPage({expandedEvent:expanded?null:t.id});
     requestAnimationFrame(()=>{
      const card=document.getElementById('more-'+t.id)?.closest('.tour-card');
      if(card&&card.getBoundingClientRect().top<0)card.scrollIntoView({block:'start'});
     });
    },{
     id:'more-'+t.id,'aria-expanded':String(expanded),'aria-controls':bonuses.length?bonusId+' '+detailsId:detailsId}),
   canCancel?btn('tour-join withdraw','Отменить заявку',()=>a.clubPage({confirm:r.id})):
    btn('tour-join',canJoin?'Записаться':statusLabel,()=>{if(canJoin)booking(t,r,'register');},
     {id:'join-'+t.id,disabled:state.busy||!canJoin,'aria-describedby':club.data.sandbox?'tour-test-note':undefined}));
 };
 const timer=()=>{
  if(started&&!open)return div('tour-ended','Турнир идёт · Запись закрыта');
  const [hours,minutes,seconds]=countdownParts(clockEnd,now);
  const unit=(num,text)=>span('tour-tick',h('strong',{'data-tick':text},num),h('small',null,text));
  return div('tour-footer',
   span('tour-clock-caption',started?'До конца записи':'До старта'),
   h('div',{className:'tour-ticks',role:'timer','aria-live':'off','data-tournament-deadline':clockEnd,
    ref:state.busy?undefined:clockRef(club,()=>{if(!state.error)a.loadClub(false);})},
    unit(hours,'ч'),span('tour-colon',':'),unit(minutes,'мин'),span('tour-colon',':'),unit(seconds,'сек')));
 };
 const late=rules.lateMinutes>0?
  (rules.lateMinutes%rules.minutes===0?'до конца '+rules.lateMinutes/rules.minutes+'-го уровня':'до '+formatTime(t.closesAt)):'Нет';
 return h('article',{className:'tour-card'+(nearest?' is-featured':' is-listing')+(expanded?' is-expanded':''),'aria-labelledby':'title-'+t.id,key:t.id},
  div('tour-main',
   div('tour-intro',
    h('span',{className:'tour-artwork','data-cover':coverFor(rules),'aria-hidden':'true'}),
    span('tour-label',label),
    h('h2',{className:rules.name.length>26?'tour-title is-long':'tour-title',id:'title-'+t.id},rules.name),
    div('tour-header',
     h('time',{className:'tour-start',dateTime:t.startsAt},formatTime(t.startsAt)),
     h('time',{className:'tour-date',dateTime:t.startsAt},dateFormat.format(new Date(t.startsAt))))),
   div('tour-location',meta.entryRub!=null?span('tour-fee','Взнос ',h('strong',null,number.format(meta.entryRub)+' ₽'),' · '):null,
    (meta.address||'г. Астрахань').replace(/, (?=\d+\S*$)/,',\u00a0')),
   bonuses.length?h('div',{id:bonusId,className:'tour-bonuses',hidden:!expanded},
    ...bonuses.map((b,i)=>h(/2\s*гис/i.test(b)?'a':'div',{className:'tour-perk',key:i,...(/2\s*гис/i.test(b)?{href:'https://2gis.ru/astrakhan/firm/70000001118792060/tab/reviews',target:'_blank',rel:'noopener noreferrer'}:{})},icon('gift'),span('perk-text',b)))):null,
   div('tour-attendance',
    h('progress',{className:'tour-meter',max:t.capacity,value:reserved,'aria-label':'Занятые места'}),
    div('tour-counts',span('tour-reserved','Записалось ',h('strong',null,reserved),' из ',t.capacity),
     span('tour-left','осталось ',h('strong',null,t.available),' '+places(t.available)))),
   h('section',{className:'tour-details',id:detailsId,hidden:!expanded},
    h('dl',{className:'tour-facts'},
     stat('Стартовый стек',number.format(rules.stack)),
     stat('Поздняя регистрация',late),
     stat('Ребай',rules.rebuys),stat('Аддон',rules.addons),stat('Макс. игроков',t.capacity)),
    h('h3',null,'Описание'),h('p',null,rules.description),
    h('details',{className:'tour-structure'},h('summary',null,'Структура турнира'),
     h('p',null,'Уровень — '+rules.minutes+' мин. '+(rules.lateMinutes?'Запись до '+formatTime(t.closesAt)+' по Астрахани.':'Запись до старта.')),
     h('p',null,'Блайнды — '+rules.levels.join(' → ')+'.'),
     h('p',null,'Перерыв — '+rules.breaks.toLowerCase()+'. Анте — '+rules.ante.toLowerCase()+'.'))),
   active?div('tour-status',h('span',{role:'status'},status(r)+' · '+code(r.id)),
    btn('tour-sync','Обновить статус',()=>a.loadClub(false))):null,
   controls()),
  timer());
}
