import {playerView,frameCatalog,formatCollection} from './player.js';
import { calculatorView } from './calculators.js';
const num=n=>Number(n).toLocaleString('ru-RU');
const pct=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2,style:'percent'}).format(n);
const money=n=>(n>0?'+':'')+num(n);
const suits={s:'♠',h:'♥',d:'♦',c:'♣'},suitNames={s:'пики',h:'червы',d:'бубны',c:'трефы'};
const rankNames={T:'10',J:'валет',Q:'дама',K:'король',A:'туз'};
const names={fold:'Сбросить карты (фолд)',call:'Уравнять ставку (колл)'};
const readable=text=>String(text??'').replace(/(?<!\()\bBB\b(?!\))/g,'большой блайнд (BB)').replace(/(?<!\()\bBTN\b(?!\))/g,'баттон (BTN)');
const resultStyle=grade=>grade==='optimal'?'correct':grade==='disputable'?'caution':'incorrect';
const resultShort=grade=>grade==='optimal'?'Верно':grade==='disputable'?'С риском':'Ошибка правил';
const themes={mathematics:'Математика',table_control:'Позиции',foundation:'Комбинации',game_reading:'Чтение игры',strategy:'Стратегия',pot_management:'Управление банком'};
export function view(h,state,a){
 const e=(tag,props,...children)=>h(tag,props,...children);
 const btn=(label,onClick,props={})=>e('button',{type:'button',className:'button',onClick,...props},label);
 const eyebrow=text=>e('div',{className:'eyebrow'},text);
 const heading=(title,sub)=>e('header',{className:'section-head'},eyebrow(sub),e('h1',null,title));
 const cards=(list=[],hidden=false)=>e('div',{className:'cards'},...(hidden?['?','?']:list).map((c,i)=>hidden?
  e('div',{className:'pcard back',key:i,'aria-label':'Закрытая карта'},e('span',null,'◆')):
  e('div',{className:'pcard '+(['h','d'].includes(c[1])?'red':''),key:c,'aria-label':(rankNames[c[0]]??c[0])+' '+suitNames[c[1]]},e('span',{className:'rank'},c[0]==='T'?'10':c[0]),e('span',{className:'suit'},suits[c[1]]))));
 const stat=(label,value)=>e('div',{className:'stat'},e('span',null,label),e('strong',null,value));
 const positionName=position=>position==='BTN'?'Дилер (BTN)':position==='BB'?'Большой блайнд (BB)':position??'';
 const dealer=(small=false)=>e('span',{className:'dealer-chip'+(small?' small':''),'aria-hidden':'true'},'D');
 const seat=(position,who,hand,hidden,extra=null,kind='hero')=>e('div',{className:'seat '+kind,'data-position':position},
  e('div',{className:'seat-label'},e('strong',null,who),e('span',{className:'position-label'},positionName(position)),extra),
  e('div',{className:'seat-hand'},cards(hand,hidden),position==='BTN'?e('div',{className:'dealer-marker','aria-label':'Фишка дилера у игрока '+who},dealer(),e('span',null,'Дилер')):null));
 const tableGuide=s=>s.board?e('div',{className:'table-legend'},
  e('div',null,dealer(true),e('span',null,e('strong',null,'Фишка дилера (баттон)'), ' — обозначает место дилера, а не ставку.')),
  e('div',null,e('span',{className:'bb-key'},'BB'),e('span',null,e('strong',null,'Большой блайнд'), ' — место игрока, внёсшего обязательную ставку в начале раздачи.'))):null;
 const terms={
  position:[['Флоп','Три первые общие карты.'],['Тёрн','Четвёртая общая карта.'],['Позиция','Место за столом относительно фишки дилера; влияет на порядок ходов.']],
  'river-pot-odds':[['Ривер','Пятая, последняя общая карта.'],['Банк','Все фишки, вложенные в текущую раздачу.'],['Колл','Уравнять размер ставки соперника.'],['Фолд','Сбросить карты и выйти из раздачи.'],['Чек','Пропустить ход без ставки, если никто ещё не поставил.'],['Олл-ин','Поставить все оставшиеся фишки.'],['Блеф','Ставка со слабой рукой в надежде, что соперник сбросит карты.']],
  'flush-draw':[['Флеш','Пять карт одной масти.'],['Флеш-дро','Не хватает одной карты до флеша.'],['Аут','Карта, которая может дать нужную комбинацию.'],['Тёрн','Четвёртая общая карта.'],['Колл / фолд','Уравнять ставку / сбросить карты.'],['Олл-ин','Поставить все оставшиеся фишки.']],
  'board-reading':[['Доска','Общие карты, доступные всем игрокам.'],['Рука','Две личные карты игрока.'],['Буквы на картах','J — валет, Q — дама, K — король, A — туз.'],['Кикер','Дополнительная карта для сравнения одинаковых по силе комбинаций, когда это применимо.'],['Фулл-хаус','Три карты одного достоинства и пара.']],
  'value-river':[['Чек','Пропустить ход без ставки, если никто ещё не поставил.'],['Ставка на добор','Ставка, чтобы получить дополнительные фишки от более слабых рук.'],['Колл','Уравнять ставку.'],['Рейз','Повысить текущую ставку.']],
  'side-pots':[['Олл-ин','Поставить все оставшиеся фишки.'],['Основной банк','Общий банк, в котором участвуют все оставшиеся претенденты с соответствующими вкладами.'],['Побочный банк','Дополнительные фишки, на которые претендуют только вложившие их игроки.'],['Вскрытие','Игроки показывают карты, чтобы определить победителя.']]
 };
 const glossary=id=>e('details',{className:'glossary'},e('summary',null,'Что означают покерные слова?'),e('dl',null,...(terms[id]??terms['river-pot-odds']).map(([term,meaning])=>e('div',{key:term},e('dt',null,term),e('dd',null,meaning)))));
 const beginner=e('details',{className:'glossary beginner'},e('summary',null,'Новичок? Как читать покерный стол'),e('p',null,'Две карты у игрока — личные. До пяти карт в центре — общие. Из них собирают лучшие пять карт. J — валет, Q — дама, K — король, A — туз.'),e('div',{className:'table-legend'},e('div',null,dealer(true),e('span',null,'D — фишка дилера (баттон, BTN).')),e('div',null,e('span',{className:'bb-key'},'BB'),e('span',null,'Большой блайнд — обязательная ставка до общих карт.'))),e('p',null,'Колл — уравнять ставку, фолд — сбросить карты, чек — пропустить ход без ставки. В каждом уроке есть подсказки.'));
 const table=(s,opponentCards=null)=>{
  if(!s.board)return null;
  const street=s.board.length===3?'ФЛОП · 3 общие карты':s.board.length===4?'ТЁРН · 4 общие карты':'РИВЕР · 5 общих карт';
  return e('section',{className:'poker-table','aria-label':'Учебная раздача'},
   seat(s.opponentPosition,'Соперник',opponentCards??[],!opponentCards,s.math||s.id?.startsWith('flush-')?e('span',{className:'allin'},'ОЛЛ-ИН'):null,'opponent'),
   e('div',{className:'board-line'},e('div',{className:'street-label'},street),s.math?e('div',{className:'pot-label'},'БАНК · ',e('strong',null,num(s.math.currentPot))):null,cards(s.board)),
   seat(s.heroPosition,'Ты',s.heroCards,false,s.heroStack?e('span',null,num(s.heroStack)+' фишек'):null,'hero'));
 };
 const history=s=>s.history?e('div',{className:'history'},...s.history.map((line,i)=>e('span',{key:i},line))):null;
 const metrics=s=>s.math?e('div',{className:'stats'},stat('Банк до ставки',num(s.potBefore)),stat('Уравнять',num(s.math.callCost)),stat('Банк после ответа',num(s.math.finalPot))):null;
 const error=state.error?e('div',{className:'notice error',role:'alert'},state.error):null;
 const topPages=['home','practice-list','calculator','club','profile','frames','formats'];
 const activePage=['frames','formats'].includes(state.page)?'profile':state.page==='practice-list'?'home':state.page;
 const isTop=topPages.includes(state.page);
 const top=e('div',{className:'topbar'},['frames','formats'].includes(state.page)?btn('← В профиль',()=>a.nav('profile'),{className:'back-button'}):!isTop&&!['loading','load-error'].includes(state.page)?btn('← Академия',a.home,{className:'back-button',disabled:state.busy}):e('span',{className:'brand-label'},'ФУЛ ХАУС ЛАУНДЖ'),e('span',{className:'mode'},'УЧЕБНЫЙ РЕЖИМ'));
 const navIcon=d=>e('svg',{className:'nav-glyph',viewBox:'0 0 24 24',width:22,height:22,fill:'none',stroke:'currentColor',strokeWidth:'1.55',strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':'true'},e('path',{d}));
 const nav=isTop?e('nav',{className:'bottom-nav','aria-label':'Основная навигация'},...[
  ['club','Главная','M3 10L12 2L21 10V20Q21 21 20 21H15V14H9V21H4Q3 21 3 20Z'],
  ['home','Академия','M12 6Q8 3 2 5V19Q8 17 12 20Q16 17 22 19V5Q16 3 12 6V20'],
  ['calculator','Калькулятор','M6 2H18Q20 2 20 4V20Q20 22 18 22H6Q4 22 4 20V4Q4 2 6 2ZM8 7H16M8 12H8.1M12 12H12.1M16 12H16.1M8 17H8.1M12 17H12.1M16 17H16.1'],
  ['profile','Профиль','M16 7A4 4 0 1 1 8 7A4 4 0 1 1 16 7ZM4 21V19Q4 14 12 14T20 19V21Z']
 ].map(([id,label,glyph])=>e('button',{key:id,type:'button',className:'nav-button '+(activePage===id?'active':''),'aria-current':activePage===id?'page':undefined,onClick:()=>a.nav(id),disabled:state.busy},navIcon(glyph),label))):null;
 const academyTabs=()=>e('nav',{className:'academy-tabs','aria-label':'Разделы Академии'},
  ...[['home','Уроки','M12 6Q8 3 2 5V19Q8 17 12 20Q16 17 22 19V5Q16 3 12 6V20'],['practice-list','Практика','M12 2C10 6 3 9 3 13A4.5 4.5 0 0 0 11 16L9 22H15L13 16A4.5 4.5 0 0 0 21 13C21 9 14 6 12 2Z']].map(([id,label,glyph])=>e('button',{key:id,type:'button',className:'academy-tab'+(state.page===id?' active':''),'aria-current':state.page===id?'page':undefined,onClick:()=>a.nav(id),disabled:state.busy},navIcon(glyph),label)));
 const cardList=(direct=false)=>e('div',{className:'lesson-list'},...state.catalog.map((l,i)=>{
  const p=state.progress.lessons.find(x=>x.id===l.id),status=p?.completed?(p.lastGrade==='optimal'?'✓ Пройден':p.lastGrade==='disputable'?'Разобрать риски':'Повторить'):'Не начат';
  return e('button',{type:'button',key:l.id,className:'lesson-row',onClick:()=>direct?a.direct(l.id):a.start(l.id),disabled:state.busy},e('span',{className:'lesson-number'},String(i+1).padStart(2,'0')),e('span',{className:'lesson-row-main'},e('span',{className:'eyebrow'},(themes[l.skills[0]]??'Академия').toUpperCase()),e('strong',null,l.title),e('span',{className:'muted'},status)),e('span',{className:'lesson-arrow','aria-hidden':'true'},'→'));
 }));
 const taskInfo=s=>e('section',{className:'info-panel'},eyebrow('УСЛОВИЯ ЗАДАЧИ'),e('p',null,s.context),e('h2',null,s.prompt));
 const radar=skills=>{
  const center=154,r=103,point=(i,scale)=>[center+Math.cos(i*Math.PI/3-Math.PI/2)*r*scale,center+Math.sin(i*Math.PI/3-Math.PI/2)*r*scale];
  const polygon=scale=>skills.map((_,i)=>point(i,scale).join(',')).join(' ');
  const confirmed=skills.every(s=>s.score!==null);
  // Keep the first spoke visible even when both neighbouring axes are empty.
  const vertices=skills.map((s,i)=>point(i,s.evidenceCount?Math.min(s.evidenceCount/s.required,1):0.12));
  const hint='Золотой контур и точки показывают прогресс по заданиям. '+(confirmed?'Бордовая область — оценка навыков.':'Оценка каждого навыка появится после 3 разных ситуаций.');
  return e('div',{className:'radar-wrap'},
   e('svg',{viewBox:'0 0 308 308',className:'radar','aria-label':'Роза навыков. '+hint,role:'img'},
    ...[1/3,2/3,1].map((v,i)=>e('polygon',{key:'grid'+i,points:polygon(v),fill:'none',stroke:'#514a40',strokeWidth:'1'})),
    ...skills.map((s,i)=>{const [x,y]=point(i,1),[lx,ly]=point(i,1.16);return e('g',{key:s.id},e('line',{x1:center,y1:center,x2:x,y2:y,stroke:'#514a40',strokeWidth:'1'}),e('text',{x:lx,y:ly,fill:'#ebc679',fontSize:'13',fontWeight:'700',textAnchor:'middle',dominantBaseline:'middle'},String(i+1)));}),
    e('polygon',{className:'radar-progress',points:vertices.map(v=>v.join(',')).join(' '),fill:'#21966b',fillOpacity:0.36,stroke:'#ebc679',strokeWidth:2,strokeLinejoin:'round'}),
    confirmed?e('polygon',{points:skills.map((s,i)=>point(i,s.score/100).join(',')).join(' '),fill:'#79292d',fillOpacity:0.72,stroke:'#ed8580',strokeWidth:1.5,strokeLinejoin:'round'}):null,
    ...skills.map((s,i)=>{const [cx,cy]=vertices[i];return s.evidenceCount>0?e('circle',{key:'dot-'+s.id,cx,cy,r:5,fill:'#ebc679',stroke:'#171515',strokeWidth:'2'}):null;}),
    e('circle',{cx:center,cy:center,r:3,fill:'#ebc679'})),
   e('p',{className:'muted'},hint));
 };
 let body;
 if(state.page==='loading')body=e('div',{className:'notice',role:'status'},'Загружаем расписание…');
 else if(state.page==='load-error')body=e('div',{className:'page'},heading('Не удалось подключиться','FULL HOUSE LOUNGE'),error,btn('Повторить',a.load));
 else if(state.page==='home'||state.page==='practice-list'){
  const p=state.progress,r=state.catalog.find(l=>l.id===p.recommendedLessonId);
  const selfPractice=state.page==='practice-list';
  body=e('div',{className:'page academy-page'},e('section',{className:'hero-copy'},eyebrow('FROM ROOKIE TO PLAYER'),e('h1',null,'Академия'),e('p',null,'Понимай игру. Принимай решения осознанно.')),
   academyTabs(),
   e('section',{className:'progress-card'},e('div',{className:'progress-row'},e('span',null,'Твой прогресс'),e('strong',null,p.completedCount+' / '+p.totalLessons)),e('progress',{className:'native-progress',value:p.completedCount,max:p.totalLessons,'aria-label':'Прогресс Академии'}),e('div',{className:'muted'},'Пройдено тем: '+p.completedCount+' · Попыток: '+p.attemptCount)),
   selfPractice?e('section',{className:'section-head'},eyebrow('САМОСТОЯТЕЛЬНЫЕ ЗАДАНИЯ'),e('p',{className:'muted'},'Выбери тему и сразу проверь себя. Повторение полезно, но не создаёт нового подтверждения навыка.')):beginner,error,
   selfPractice?null:
   e('section',{className:'lesson-card'},e('div',{className:'lesson-top'},e('span',{className:'tag'},'СЛЕДУЮЩИЙ ШАГ'),e('span',{className:'muted'},r?'РЕКОМЕНДАЦИЯ':'ГОТОВО')),e('h2',null,r?.title??'Все темы пройдены'),e('p',null,r?'Короткое объяснение, открытый пример и новая задача.':'Закрепи материал в Практике.'),btn(p.completedCount===0?'Начать урок':r?'Продолжить обучение':'Повторить урок',()=>a.start(r?.id),{disabled:state.busy}),p.lastResult?btn('Последний разбор',a.last,{className:'button secondary',disabled:state.busy}):null),
   selfPractice?null:eyebrow('КАРТА ОБУЧЕНИЯ'),cardList(selfPractice),e('p',{className:'footnote'},'Тренировка на виртуальных фишках. Без денежных ставок.'));
 }else if(state.page==='calculator')body=calculatorView(h,state,a);
 else if(state.page==='club'){
  body=state.club?.view?state.club.view(h,state,a):e('div',{className:'page'},heading('Главная','АСТРАХАНЬ'),error,state.busy?e('p',{role:'status'},'Загружаем расписание…'):btn('Обновить расписание',()=>a.nav('club')));
 }
 else if(state.page==='frames')body=frameCatalog(h,state,a);
 else if(state.page==='formats')body=formatCollection(h,state);
 else if(state.page==='profile'){
  const p=state.progress;
  body=e('div',{className:'page profile-page'},playerView(h,state,a),e('h2',null,'Твои навыки'),e('div',{className:'stats two'},stat('Уроки',p.completedCount+' / '+p.totalLessons),stat('Попытки',p.attemptCount)),
   e('section',{className:'info-panel'},eyebrow('РОЗА НАВЫКОВ'),radar(p.skills),...p.skills.map((s,i)=>e('div',{className:'skill-row',key:s.id},e('span',{className:'skill-number'},String(i+1)),e('div',{className:'skill-main'},e('strong',null,s.label),e('span',{className:'muted'},s.score===null?'Недостаточно данных':s.score+'% · подтверждено')),e('strong',{className:'evidence-count'},s.evidenceCount+'/'+s.required)))),
   e('section',{className:'info-panel'},eyebrow('ИСТОРИЯ ТРЕНИРОВОК'),p.history.length?e('div',{className:'history-list'},...p.history.slice(0,8).map((r,i)=>e('div',{className:'history-row',key:i},e('span',null,state.catalog.find(l=>l.id===r.lessonId)?.title??'Урок'),e('span',{className:resultStyle(r.grade)},resultShort(r.grade))))):e('p',{className:'muted'},'Пока нет попыток.'),p.lastResult?btn('Последний разбор',a.last,{className:'button secondary',disabled:state.busy}):null),error);
 }else if(state.page==='demo'){
  const l=state.lesson,s=l.demonstration,isRiver=l.kind==='river';
  const x=s.analysis;
  body=e('div',{className:'page'},heading(l.lesson.title,'УРОК · ОБЪЯСНЕНИЕ'),e('p',{className:'lead'},l.lesson.theory),table(s,s.opponentCards),tableGuide(s),history(s),metrics(s),
   isRiver?e('section',{className:'info-panel'},eyebrow('ОТКРЫТАЯ РАЗДАЧА'),e('h2',null,'Когда выгодно уравнять?'),e('p',null,s.model.description),e('div',{className:'stats two'},stat('Нужно для колла',pct(x.requiredEquity)),stat('Шанс победить',pct(x.equity))),e('p',null,'В среднем ответ на ставку даёт '+money(x.callEV)+' фишек. '+s.explanation),e('p',{className:'muted'},'Твоя рука: '+s.heroHand+' · Соперник: '+s.opponentHand)):
   e('section',{className:'info-panel'},eyebrow('ОТКРЫТЫЙ ПРИМЕР'),e('p',null,s.context),e('h2',null,s.prompt),e('p',{className:'correct'},'✓ '+s.choices.filter(c=>s.correct.includes(c.id)).map(c=>c.label).join(' / ')),e('p',null,s.explanation)),
   glossary(l.lesson.id),btn('Попробовать самостоятельно →',a.practice));
 }else if(state.page==='practice'){
  const l=state.lesson,s=l.practice,isRiver=l.kind==='river';
  body=e('div',{className:'page'},heading('Твоё решение','УРОК · ПРАКТИКА'),table(s),tableGuide(s),history(s),metrics(s),
   isRiver?e('section',{className:'info-panel'},eyebrow('УСЛОВИЯ ЗАДАЧИ'),e('p',null,s.model.description),e('p',{className:'muted'},'У тебя хватает фишек только на ответ. Повысить ставку нельзя. Уравняй её или сбрось карты.')):taskInfo(s),glossary(l.lesson.id),error,
   e('div',{className:'decision-row '+(!isRiver&&s.choices.length>2?'stacked':'')},...(isRiver?s.legalActions.map(id=>({id,label:id==='call'?'Уравнять · '+num(s.math.callCost)+' (колл)':'Сбросить (фолд)'})):s.choices).map((c,i)=>btn(c.label,()=>a.choose(c.id),{key:c.id,className:'button '+(c.id==='fold'||!isRiver?'secondary':''),disabled:state.busy}))),
   state.busy?e('p',{className:'muted',role:'status'},'Сохраняем решение…'):null);
 }else if(state.page==='result'){
  const l=state.lesson,s=l.practice,r=state.result,x=r.analysis,correct=r.grade==='optimal',isRiver=l.kind==='river',assessment=r.assessment;
  const resultTitle=assessment?.title??(correct?'Верный ответ':r.grade==='disputable'?'Вариант с повышенным риском':'Ошибка в правилах');
  body=e('div',{className:'page result-page'},heading('Разбор решения','УРОК · РЕЗУЛЬТАТ'),table(s,r.opponentCards),tableGuide(s),
   e('section',{className:'result-panel',role:'status'},e('div',{className:'grip','aria-hidden':'true'}),e('div',{className:'result-label '+resultStyle(r.grade)},(correct?'✓ ':r.grade==='disputable'?'△ ':'× ')+resultTitle),e('h2',null,'Ты выбрал: '+readable(s.choices?.find(c=>c.id===r.action)?.label??names[r.action]??r.actionLabel??r.action)),e('p',null,readable(r.explanation)),
    isRiver?e('div',{className:'stats two'},stat('Нужно для колла',pct(x.requiredEquity)),stat('Шанс победить',pct(x.equity))):e('p',{className:'correct'},(assessment?'Предпочтительно в этой модели: ':'Верный ответ: ')+readable(r.correctLabels.join(' / '))),
    isRiver?e('div',{className:'formula'},e('span',null,'Средний результат колла'),e('strong',null,money(x.callEV)+' фишек')):null,
    isRiver?e('p',{className:'muted'},num(x.callCost)+' / '+num(x.finalPot)+' = '+pct(x.requiredEquity)+'. Фолд: 0 фишек относительно текущего решения.'):null,
    assessment?e('div',{className:'decision-assessment'},e('div',{className:'assessment-item'},e('strong',{className:'correct'},'Что может сработать'),e('p',null,assessment.upside)),e('div',{className:'assessment-item'},e('strong',{className:'caution'},'В чём риск'),e('p',null,assessment.risk)),e('div',{className:'assessment-item'},e('strong',null,'В спортивном покере'),e('p',null,assessment.context))):null,
    e('p',{className:'muted'},(isRiver?'Вскрытие: '+r.heroHand+' против '+r.opponentHand+'. ':'')+r.note),e('div',{className:'saved'},'✓ Попытка сохранена'),
    glossary(l.lesson.id),state.lessonOrigin==='practice-list'?null:btn('Следующий урок →',a.next,{disabled:state.busy}),btn('Вернуться в Академию',a.home,{className:state.lessonOrigin==='practice-list'?'button':'button secondary'}),btn('Повторить ситуацию',a.practice,{className:'button secondary'})));
 }else body=e('div',null,'Неизвестное состояние');
 return e('main',{className:'app-shell '+(isTop?'with-nav':'')},top,body,nav);
}
