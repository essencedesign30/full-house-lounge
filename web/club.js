import {tournamentCard,coverArt,coverFor,tournamentCovers} from './tournament.js';
import {career,portrait} from './player.js';
const zone='Europe/Astrakhan';
const fmt=(value,options)=>new Intl.DateTimeFormat('ru-RU',{timeZone:zone,...options}).format(new Date(value));
const time=value=>fmt(value,{hour:'2-digit',minute:'2-digit'});
const day=value=>fmt(value,{day:'numeric',month:'long',weekday:'short'});
const stamp=value=>day(value)+' '+fmt(value,{year:'numeric'}).replace(/\D/g,'')+' · '+time(value);
const code=id=>'№ '+id.slice(0,8).toUpperCase();
const status=r=>r?.attended?'Явка отмечена':({pending:'На рассмотрении',confirmed:'Заявка подтверждена',cancelled:'Заявка отменена'})[r?.status];
const metrics=[['place','Место'],['knockouts','Выбитые соперники'],['reentries','Повторные входы'],['extraChips','Дополнительные фишки'],['points','Турнирные очки']];
const number=n=>n==null?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const actionLabels={finish:'Событие завершено',result:'Добавлен результат',correct:'Исправлен результат',create:'Создано событие',copy:'Скопировано событие',edit:'Изменены условия',confirm:'Заявка подтверждена',cancel:'Заявка отменена',attend:'Отмечена явка',undo:'Снята отметка явки'};
const inputDate=value=>new Date(Date.parse(value)+4*3600000).toISOString().slice(0,16);
const draftStart=d=>new Date(d.date+'T'+d.time+':00+04:00');

export function clubView(h,state,a){
 const {data,managing,screen,id,draft,confirm,notice,participant,values}=state.club;
 const {events,manage,templates}=data, event=events.find(t=>t.id===id);
 const el=(tag,props,...children)=>h(tag,props,...children);
 const div=(className,...children)=>el('div',{className},...children);
 const p=(s,cls='muted')=>el('p',{className:cls},s);
 const btn=(label,fn,cls='button secondary',props={})=>el('button',{type:'button',className:cls,onClick:fn,disabled:state.busy,...props},label);
 const small=(label,fn)=>btn(label,fn,'club-link');
 const title=(label,above)=>el('header',{className:'section-head'},div('eyebrow',above),el('h1',null,label));
 const go=(screen,patch={})=>a.clubPage({screen,...patch});
 const refresh=()=>a.loadClub(managing,{screen:'list',fromArchive:false,fromProfile:false});
 const back=()=>state.club.fromArchive?small('← К итогам',()=>go('archive')):small('← К расписанию',()=>go('list'));
 const viewEvent=t=>go('event',{id:t.id,expandedEvent:null,fromArchive:screen==='archive'});
 const pending=t=>t.players?.filter(r=>r.status==='pending').length??0;
 const test=div('pilot-note',el('strong',null,'Тестовый режим'),el('span',null,'События и результаты учебные. Место в клубе не бронируется.'));
 const count=t=>t.available+' из '+t.capacity+' мест свободно';
 const badge=r=>el('strong',{className:'booking-state '+(r.attended||r.status==='confirmed'?'correct':r.status==='pending'?'caution':'muted')},status(r));
 function item(t){
  const summary=t.finishedAt?(managing?'Участники · '+t.attended:t.mine?.stats?'Место '+number(t.mine.stats.place)+' из '+t.attended+' · '+number(t.mine.stats.points)+' очк.':t.rules.kind==='Турнир'?'Итоги ещё не внесены':'Встреча завершена'):managing?(pending(t)?'Ждут ответа · '+pending(t):'Участники · '+t.players.length):
    t.mine?.position?'Стол '+t.mine.position.table+' · Место '+t.mine.position.seat:t.mine?status(t.mine):!t.open?'Запись закрыта':t.available?count(t):'Свободных мест нет';
  return btn(el('span',{className:'event-row-inner'},
   el('span',{className:'date-tile'},el('strong',null,fmt(t.startsAt,{day:'2-digit'})),el('span',null,fmt(t.startsAt,{month:'short'}).replace('.',''))),
   el('span',{className:'event-text'},el('span',{className:'eyebrow'},(t.finishedAt?fmt(t.startsAt,{year:'numeric'}).replace(/\D/g,''):fmt(t.startsAt,{weekday:'short'}))+' · '+time(t.startsAt)+' · '+t.rules.kind),
   el('strong',null,t.rules.name),el('span',{className:managing&&pending(t)||!managing&&t.mine?'booking-state':'muted'},summary)),
   el('span',{className:'event-arrow','aria-hidden':'true'},'›')),()=>viewEvent(t),'event-row',{key:t.id});
 }
 function card(t){
  const r=t.rules;
  return el('section',{className:'info-panel club-card'},
   r.kind==='Турнир'&&!t.finishedAt?el('div',{className:'club-poster','data-cover':coverFor(r)},
    div('eyebrow',r.kind+' · Астрахань'),el('h2',null,r.name)):
    div('club-stack',div('eyebrow',r.kind+' · Астрахань'),el('h2',null,r.name)),
   el('time',{dateTime:t.startsAt},stamp(t.startsAt)),!t.finishedAt?p(r.description,'club-description'):null,
   div('club-capacity',el('strong',null,t.finishedAt?'Завершено · участвовали '+t.attended:count(t)),el('span',null,r.structure?r.structure.title:r.minutes+' мин / уровень')),
   t.finishedAt?null:!t.open&&t.started?p('Запись завершена.'):p(r.lateMinutes?'Запись до '+time(new Date(Date.parse(t.startsAt)+r.lateMinutes*60000))+' по Астрахани с учётом поздней регистрации.':'Запись закрывается в момент старта.'),
   el('details',{className:'club-rules'},el('summary',null,'Как проходит встреча'),
    p('На старте у каждого '+r.stack.toLocaleString('ru-RU')+' учебных фишек.'),
    r.structure?div('club-stack',...r.structure.rows.map(x=>p((x.rest?'Перерыв':x.sb+' / '+x.bb+' · Анте '+x.ante)+' · '+x.min+' мин'))):div('club-stack',
    p('Блайнды — обязательные ставки двух игроков. Каждые '+r.minutes+' минут они растут.'),
    p(r.levels.join('  →  '),'club-levels'),p('Перерыв — '+r.breaks.toLowerCase()+'.'),
    p('Анте (дополнительный обязательный взнос) — '+r.ante.toLowerCase()+'.')),
    p('Повторный вход — '+r.rebuys.toLowerCase()+'. Дополнительные фишки — '+r.addons.toLowerCase()+'.')));
 }
 function booking(t,r,action){
  a.loadClub(managing,{notice:action==='register'?'Тестовая заявка отправлена.':actionLabels[action]},{
   path:'booking',body:{eventId:t.id,eventRevision:t.revision,id:r?.id,revision:r?.revision??0,action}
  });
 }
 function cancel(t,r){
  return confirm===r.id?div('cancel-confirm',p('Отменить заявку '+code(r.id)+' и освободить место?','club-description'),
   div('club-pair',btn('Оставить',()=>a.clubPage({confirm:null})),btn('Да, отменить',()=>booking(t,r,'cancel'),'button'))):
   btn('Отменить заявку',()=>a.clubPage({confirm:r.id}),'button secondary danger');
 }
 function statCard(t,r){
  const stats=r.stats;
  return div('info-panel tournament-stats',div('eyebrow','ТОЛЬКО ЭТОТ ТУРНИР'),
   el('h2',null,t.rules.name),p(stamp(t.startsAt)+' · Астрахань · Игроков — '+t.attended),
   div('result-person',el('strong',null,r.label),el('span',null,code(r.id))),
   ...metrics.map(([key,label])=>el('div',{key,className:'metric-row'},el('span',null,label),el('strong',null,number(stats?.[key])))),
   !stats?p('Итоги ещё не опубликованы.'):Object.values(stats).includes(null)?p('Прочерк означает, что показатель ещё не внесён.'):null,
   managing?btn(stats?'Исправить показатели':'Внести показатели',()=>go('stats-form',{values:Object.fromEntries(metrics.map(([key])=>[key,String(stats?.[key]??'')]))}),'button'):null);
 }
 function editStats(t,r){
  const save=()=>{
   const stats=Object.fromEntries(metrics.map(([key])=>{
    const v=values[key].trim().replace(',','.');
    return [key,v===''?null:/^\d+(?:\.\d{1,2})?$/.test(v)?Number(v):'invalid'];
   }));
   a.loadClub(true,{screen:'stats',notice:'Показатели сохранены только за этот турнир.'},{path:'result',body:{eventId:t.id,id:r.id,revision:r.revision,stats}});
  };
  return div('club-stack',small('← К результату',()=>go('stats')),title('Результат игрока',t.rules.name+' · '+stamp(t.startsAt)),
   div('info-panel',div('club-capacity',el('strong',null,r.label),el('span',null,code(r.id))),
    p('Участников за столами — '+t.attended+'. Пустое поле оставит прочерк. Ноль сохранится как результат.'),
    ...metrics.map(([k,label])=>el('div',{className:'calc-field',key:k},el('label',{htmlFor:'stat-'+k},label),el('input',{
     id:'stat-'+k,type:'text',inputMode:k==='points'?'decimal':'numeric',maxLength:12,placeholder:'—',value:values[k],disabled:state.busy,
     onChange:e=>a.clubPage({values:{...values,[k]:e.target.value}})}))),
    p('Впиши очки по правилам клуба. Приложение не начисляет их автоматически.'),
    btn('Сохранить результат',save,'button')));
 }
 function roster(t){
  const players=t.players.filter(r=>r.attended).sort((a,b)=>(a.stats?.place??Infinity)-(b.stats?.place??Infinity));
  return div('club-stack',div('club-capacity',el('h2',null,'Участники · '+players.length),small('Скопировать',()=>editor('copy',t))),
   ...players.map(r=>btn(el('span',{className:'participant-inner'},
    el('span',{className:'place'},r.stats?.place??'—'),
    el('span',{className:'event-text'},el('strong',null,r.label),el('span',{className:'muted'},code(r.id))),
    el('span',{className:'score'},r.stats?number(r.stats.points)+' очк.':'Внести итог'),el('span',{className:'event-arrow','aria-hidden':'true'},'›')),
    ()=>go('stats',{participant:r.id}),'event-row participant',{key:r.id})),
   t.players.length>players.length?p('Без отметки явки — '+(t.players.length-players.length)+'.'):null);
 }
 function playerActions(t){
  const r=t.mine,live=r&&r.status!=='cancelled';
  return div('info-panel',r?div('club-capacity',badge(r),el('span',null,code(r.id))):null,
   live?p(r.attended?'Тестовая отметка доступна в истории.':r.status==='pending'?'Пока управляющий проверяет заявку, место в тестовой группе за тобой.':'При встрече назови управляющему код заявки.'):null,
   live?(!r.attended&&(!t.started||t.open||t.canCheckIn)?cancel(t,r):null):t.open&&t.available?
    btn(r?'Подать заявку повторно':'Подать тестовую заявку',()=>booking(t,r,'register'),'button'):p(t.open?'Свободных мест нет.':'Запись закрыта.'),
   small('Обновить статус',()=>a.loadClub(false)));
 }
 function editor(action,t){
  const start=t?.startsAt??new Date(Date.parse(data.now)+86400000).toISOString();
  const next=action==='copy'?new Date(Math.max(Date.parse(data.now),Date.parse(start))+7*86400000).toISOString():start;
  const local=inputDate(next),rules=t?.rules??templates[0];
  go('form',{draft:{id:action==='edit'?t.id:crypto.randomUUID(),sourceId:t?.id,revision:t?.revision,action,
   date:local.slice(0,10),time:local.slice(11),capacity:String(t?.capacity??rules.capacity),rules}});
 }
 function staffActions(t){
  const present=t.attended;
  return div('club-stack',
   div('club-pair',!t.started&&!present?btn('Изменить',()=>editor('edit',t)):null,btn('Скопировать',()=>editor('copy',t))),
   div('club-capacity',el('h2',null,'Участники · '+t.players.length),el('span',null,'Пришли · '+present)),
   !t.canCheckIn?p('Отмечать явку можно за час до начала и до завершения встречи.'):null,
   !t.players.length?p('Заявок пока нет.'):null,
   ...t.players.map(r=>el('section',{className:'info-panel',key:r.id},div('club-capacity',el('strong',null,r.label+' · '+code(r.id)),badge(r)),
    r.status==='pending'&&(!t.started||t.open||t.canCheckIn)?btn('Подтвердить заявку',()=>booking(t,r,'confirm'),'button'):null,
    r.status==='confirmed'&&t.canCheckIn?btn(r.attended?'Снять отметку явки':'Отметить явку',()=>booking(t,r,r.attended?'undo':'attend'),'button'):null,
    !r.attended&&(!t.started||t.open||t.canCheckIn)?cancel(t,r):null)),
   small('Обновить участников',()=>a.loadClub(true)),
   t.started?pending(t)||!present?p('Для завершения разбери все заявки и отметь явку.'):
    confirm==='finish'?div('info-panel',p('Участвовали '+present+' из '+t.players.length+'. После завершения список и явка фиксируются. Показатели можно будет исправить.','club-description'),
     btn('Подтвердить завершение',()=>a.loadClub(true,{notice:'Событие завершено.'},{path:'finish',body:{eventId:t.id,revision:t.revision,attended:present,reserved:t.players.length}}),'button'),
     small('Вернуться к проверке',()=>a.clubPage({confirm:null}))):
    btn(t.rules.kind==='Турнир'?'Завершить турнир':'Завершить встречу',()=>a.clubPage({confirm:'finish'}),'button'):null);
 }
 function form(){
  const set=patch=>a.clubPage({draft:{...draft,...patch,invalid:''}});
  const field=(label,key,type,props={})=>el('div',{className:'calc-field'},el('label',{htmlFor:'event-'+key},label),el('input',{
   id:'event-'+key,type,value:draft[key],onChange:e=>set({[key]:e.target.value}),disabled:state.busy,...props}));
  const preview=()=>{
   const at=draftStart(draft),capacity=Number(draft.capacity);
   const problem=!Number.isFinite(at.getTime())||at.getTime()<=Date.parse(data.now)?'Укажи будущую дату и время по Астрахани.':
    !Number.isInteger(capacity)||capacity<1||capacity>200?'Выбери от 1 до 200 мест.':
    draft.action==='edit'&&capacity<event.players.length?'Лимит меньше числа занятых мест.':'';
   if(problem)a.clubPage({draft:{...draft,invalid:problem}});
   else go('preview');
  };
  return div('club-stack',small('← Назад',()=>go(draft.sourceId?'event':'list')),
   title(({create:'Новое событие',edit:'Изменить событие',copy:'Копия события'})[draft.action],'УПРАВЛЕНИЕ'),
   div('info-panel',draft.action==='create'?el('div',{className:'calc-field'},el('label',{htmlFor:'event-template'},'Шаблон'),
    el('select',{id:'event-template',value:draft.rules.id,onChange:e=>{const rules=templates.find(r=>r.id===e.target.value);set({rules,capacity:String(rules.capacity)});}},
     ...templates.map(r=>el('option',{key:r.id,value:r.id},r.name)))):el('h2',null,draft.rules.name),
    draft.rules.kind==='Турнир'?el('fieldset',{className:'poster-field'},
     el('legend',null,'Обложка турнира'),
     div('poster-picker',...tournamentCovers.map(c=>el('button',{id:'cover-'+c.id,key:c.id,className:'poster-option',
      disabled:state.busy,type:'button','data-cover':c.id,'aria-pressed':String(coverFor(draft.rules)===c.id),
      onClick:()=>set({rules:{...draft.rules,coverId:c.id}})},el('span',null,c.label)))),
     p('Меняется только фон. Название и правила задаёт шаблон.','poster-caption')):null,
    draft.action==='copy'?p('Условия сохранены. Список участников будет пустым.'):null,
    field('Дата','date','date'),field('Начало по Астрахани','time','time'),field('Количество мест','capacity','number',{min:1,max:200,step:1,inputMode:'numeric'}),
    draft.invalid?el('p',{className:'incorrect',role:'alert'},draft.invalid):null,
    btn('Предпросмотр карточки',preview,'button')));
 }
 function preview(){
  const {action,id,sourceId,revision,rules}=draft;
  const startsAt=draftStart(draft).toISOString(),capacity=Number(draft.capacity);
  const body={action,id,sourceId,revision,templateId:rules.id,coverId:rules.coverId,startsAt,capacity};
  return div('club-stack',small('← К параметрам',()=>go('form')),title('Предпросмотр','КАК УВИДИТ ИГРОК'),
   card({rules,startsAt,capacity,available:capacity-(action==='edit'?event.players.length:0)}),
   btn('Сохранить в расписании',()=>a.loadClub(true,{screen:'event',id,fromArchive:false,notice:'Событие сохранено в тестовом расписании.'},{path:'event',body}),'button'));
 }
 function welcome(){
  const {level,win}=career(state.progress,state.member);
  return div('welcome',
   btn(portrait(h,state.player,win,true),()=>a.nav('profile'),'avatar-edit',{'aria-label':'Открыть профиль'}),
   div('greeting',el('h1',null,'Привет, ',el('span',{className:'welcome-name'},state.player.nickname),'!'),
    el('span',null,'Уровень '+level+' · Астрахань')),
   manage?small('Управление',()=>a.loadClub(true,{screen:'list'})):null);
 }
 function tournament(t,nearest=false){
  return div('tour-block',tournamentCard(h,t,state,a,{nearest,booking,status,code}),
   data.sandbox?el('p',{id:'tour-test-note',className:'tour-test-note'},'Тестовая запись · Без оплаты и брони места в клубе'):null);
 }
 function practiceCover(){
  const span=(className,...children)=>el('span',{className},...children);
  return btn(span('cover-inner',
    coverArt(h),
    span('cover-tag','Академия'),
    el('strong',{className:'cover-title'},'Тренировка за столом'),
    span('no-event','Новых турниров пока нет.'),
    span('cover-seats','Разбери учебную раздачу.'),
    span('cover-action','К практике',el('svg',{viewBox:'0 0 24 12',width:23,height:12,stroke:'currentColor',strokeWidth:1.35,fill:'none','aria-hidden':'true'},el('path',{d:'M0 6H22M16 1L22 6L16 11'})))),
   ()=>a.nav('practice-list'),'tournament-cover felt',{key:'practice'});
 }
 function list(){
  const upcoming=events.filter(t=>!t.finishedAt&&(!t.started||t.open));
  const live=events.filter(t=>!t.finishedAt&&t.started&&!t.open&&(managing||t.mine&&t.mine.status!=='cancelled'));
  const past=events.filter(t=>t.finishedAt&&(managing||t.mine?.attended)).reverse();
  // The API returns chronological order. A lesson or a running tournament is never the next start.
  const next=managing?null:upcoming.find(t=>!t.started&&t.rules.kind==='Турнир');
  const rest=upcoming.filter(t=>t!==next);
  return div('club-stack',managing?div('club-capacity',title('Управление','АСТРАХАНЬ · UTC+4'),
   small('К игроку',()=>a.loadClub(false,{screen:'list'}))):welcome(),
   !managing&&data.ranking?btn('Рейтинг клуба',()=>go('ranking')):null,
   !managing?(next?tournament(next,true):practiceCover()):null,
   managing?div('club-stack',state.desktop?btn('Код для входа в админку',a.desktopCode):null,btn('Создать событие',()=>editor('create'),'button'),
    div('club-pair',btn('Итоги турниров',()=>go('archive')),btn('Журнал действий',()=>go('log')))):null,
   div('club-capacity schedule-head',el('h2',null,'Расписание'),
    btn(el('span',{className:'refresh-link'},el('svg',{viewBox:'0 0 24 24',width:14,height:14,fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':'true'},el('path',{d:'M21 4V10H15 M20.5 10A8.5 8.5 0 1 0 20 16'})),'Обновить'),refresh,'club-link')),
   ...(rest.length?rest.map(item):[p(next?'Других встреч пока нет.':'Ближайших встреч пока нет.')]),
   !managing&&!next?el('p',{className:'pilot-inline'},'Запись тестовая. Место в клубе не бронируется.'):null,
   live.length?div('club-stack',el('h2',null,'За столами'),...live.map(item)):null,
   !managing&&past.length?div('club-stack',el('h2',null,'Мои результаты'),...past.map(item)):null);
 }
 const archive=()=>div('club-stack',small('← К расписанию',()=>go('list',{fromArchive:false})),title('Итоги турниров','ЗАВЕРШЁННЫЕ СОБЫТИЯ'),
  p('Выбери дату, затем участника. У каждой встречи свой список и свои результаты.'),
  ...events.filter(t=>t.finishedAt).reverse().map(item));
 const log=()=>div('club-stack',back(),title('Журнал действий','ПОСЛЕДНИЕ 50 ИЗМЕНЕНИЙ'),
  !data.audit.length?p('Пока нет изменений.'):null,...data.audit.map((entry,i)=>{
   const t=events.find(t=>t.id===entry.event_id);
   return el('div',{className:'audit-item',key:i},el('strong',null,actionLabels[entry.action]),
    p(stamp(entry.created_at)+' · '+t?.rules.name+(entry.target_id===entry.event_id?'':' · '+code(entry.target_id))));
  }));
 const r=event?.players?.find(person=>person.id===participant);
 const history=()=>{const mine=events.filter(t=>t.finishedAt&&t.mine?.attended&&t.rules.kind==='Турнир').reverse();
  return div('club-stack',small('← В профиль',()=>a.nav('profile')),title('Мои турниры','РЕЗУЛЬТАТЫ ПО ДАТАМ'),...mine.map(item),!mine.length?p('Здесь появятся турниры, на которых управляющий отметил твоё участие.'):null);};
 const finished=event?.finishedAt&&event.rules.kind==='Турнир';
 const showTournament=screen==='event'&&!managing&&event?.rules.kind==='Турнир'&&!event.finishedAt;
 function leaderboard(){
  const periods=data.ranking,selected=periods.find(x=>x.key===state.club.period)||periods[0];
  const label=k=>k==='all'?'За всё время':new Date(k+'-15').toLocaleDateString('ru-RU',{month:'long',year:'numeric'});
  return div('club-stack',small('← К расписанию',()=>go('list')),title('Рейтинг клуба','ОПУБЛИКОВАННЫЕ ИТОГИ'),
   el('select',{className:'season-picker',value:selected.key,'aria-label':'Сезон',onChange:e=>go('ranking',{period:e.target.value})},...periods.map(x=>el('option',{key:x.key,value:x.key},label(x.key)))),
   ...selected.players.map(x=>div('rank-player'+(x.mine?' rank-me':''),el('b',null,'#'+x.rank),div('',el('strong',null,x.mine?'Вы':x.name),el('small',null,'Турниров · '+x.games+'　Побед · '+x.wins)),el('b',null,x.points.toLocaleString('ru-RU')+' очк.'))),
   !selected.players.length?p('В этом сезоне ещё нет опубликованных результатов.'):null)
 }
 function publish(t){
  if(t.publishedAt)return p('Итоги опубликованы. Исправления видны сразу, без повторного уведомления.');
  return btn('Опубликовать результаты',()=>{if(window.confirm('Обновить рейтинг и отправить итоги участникам?'))a.loadClub(true,{notice:'Итоги опубликованы.'},{path:'publish',body:{eventId:t.id,revision:t.revision}})},'button')
 }
 const content=screen==='ranking'&&data.ranking?leaderboard():showTournament?div('club-stack',back(),tournament(event)):screen==='archive'?archive():screen==='history'?history():screen==='log'?log():screen==='form'?form():screen==='preview'?preview():
  screen==='stats-form'&&r?editStats(event,r):screen==='stats'&&r?div('club-stack',small('← К участникам',()=>go('event')),statCard(event,r)):
  screen==='event'&&event?div('club-stack',state.club.fromProfile?small('← Мои турниры',()=>go('history')):back(),
   finished&&!managing&&event.mine?.attended?statCard(event,event.mine):card(event),
   finished?managing?div('club-stack',publish(event),roster(event)):null:event.finishedAt?p('Встреча завершена.'):managing?staffActions(event):playerActions(event)):list();
 return div('page club-page'+(!managing&&screen==='list'?' player-home':''),(screen==='list'&&!managing)||showTournament?null:test,
  state.error?el('div',{className:'notice error',role:'alert'},state.error,small('Обновить расписание',refresh)):null,
  notice?el('p',{className:'correct',role:'status'},notice):null,content);
}
