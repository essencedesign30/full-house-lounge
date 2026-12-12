const suits={s:'♠',h:'♥',d:'♦',c:'♣'},suitNames={s:'Пики',h:'Червы',d:'Бубны',c:'Трефы'};
const rankNames={T:'10',J:'Валет',Q:'Дама',K:'Король',A:'Туз'};
const playerName=seat=>seat===1?'Ты':'Соперник '+(seat-1);
const pct=(n,approx=false)=>new Intl.NumberFormat('ru-RU',{style:'percent',maximumFractionDigits:approx?1:2}).format(n);
export function tableCalculatorView(h,state,a){
 const e=(tag,props,...children)=>h(tag,props,...children),t=state.calculator.table,r=state.calculator.result;
 const card=(code,mini=false)=>e('span',{className:'sim-card-face '+(['h','d'].includes(code[1])?'red':'')+(mini?' mini':''),'aria-label':(rankNames[code[0]]??code[0])+' '+suitNames[code[1]]},e('strong',null,code[0]==='T'?'10':code[0]),e('span',null,suits[code[1]]));
 const btn=(text,onClick,cls='button',disabled=false)=>e('button',{type:'button',className:cls,onClick,disabled:state.busy||disabled},text);
 const eye=s=>e('div',{className:'eyebrow'},s);
 const slot=(kind,index,player,code,active=true)=>{
  const title=kind==='board'?'Общая карта '+(index+1):playerName(player+1)+', карта '+(index+1);
  return e('button',{type:'button',key:index,id:kind==='board'?'sim-board-'+index:'sim-player-'+player+'-'+index,className:'table-slot '+(active?'':'later'),disabled:state.busy,'aria-label':title+(code?', '+(rankNames[code[0]]??code[0])+' '+suitNames[code[1]]:', выбрать'),onClick:()=>{if(kind==='board'&&!active)a.tableStage(index<3?3:index===3?4:5);a.tableOpenSlot(kind,index,player);}},code?card(code):e('span',{className:'slot-empty'},e('strong',null,'+'),e('small',null,active?'Карта':index<3?'Флоп':index===3?'Тёрн':'Ривер')));
 };
 const complete=t.board.slice(0,t.stage).every(Boolean)&&t.players.every(hand=>hand.every(Boolean));
 const picker=()=>{
  if(!t.picker)return null;
  const p=t.picker,current=p.kind==='board'?t.board[p.index]:t.players[p.player][p.index],used=new Set([...t.board,...t.players.flat()].filter(x=>x&&x!==current));
  const selected=p.kind==='board'?'Общая карта '+(p.index+1):playerName(p.player+1)+' · карта '+(p.index+1);
  return e('div',{className:'card-picker-overlay'},
   e('button',{type:'button',className:'picker-backdrop','aria-label':'Закрыть выбор карты',onClick:a.tableClosePicker}),
   e('section',{className:'card-picker-sheet',role:'dialog','aria-modal':'true','aria-label':'Выбрать карту',onKeyDown:ev=>{if(ev.key==='Escape')a.tableClosePicker();}},
    e('div',{className:'picker-grip'}),e('div',{className:'picker-title'},e('div',null,eye('ВЫБОР КАРТЫ'),e('h2',null,selected)),btn('×',a.tableClosePicker,'picker-close')),
    e('div',{className:'picker-suits'},...Object.entries(suits).map(([s,g])=>e('button',{type:'button',key:s,id:'suit-'+s,className:'picker-suit '+(s===t.suit?'active ':'')+(['h','d'].includes(s)?'red':''),onClick:()=>a.tableSuit(s),'aria-pressed':t.suit===s},e('span',null,g),e('small',null,suitNames[s])))),
    e('div',{className:'picker-ranks'},...[...'23456789TJQKA'].map(rank=>{const code=rank+t.suit;return e('button',{type:'button',key:code,id:'pick-'+code,className:'picker-card '+(code===current?'chosen':''),disabled:used.has(code),'aria-label':(rankNames[rank]??rank)+' '+suitNames[t.suit]+(used.has(code)?', уже используется':''),onClick:()=>a.tableChooseCard(code)},card(code));})),
    e('p',{className:'muted'},'Занятые карты недоступны — одна карта может быть только в одном месте.'),
    current?btn('Убрать выбранную карту',()=>a.tableChooseCard(null),'button secondary'):null));
 };
 const outcome=r=>{
  const river=r.stage==='river',approx=r.method==='sampled',leaderNames=r.leaders.map(playerName).join(' и ');
  return e('section',{className:'table-results calc-result',role:'status'},eye('РЕЗУЛЬТАТ РАЗДАЧИ'),
   r.current?e('div',{className:'calc-hero-metric'},e('span',null,river?'Победитель на ривере':'Кто лидирует сейчас'),e('strong',null,r.leaders.length>1?'Ничья':leaderNames),e('p',null,r.leaders.length>1?leaderNames+' имеют одинаковую по силе комбинацию.':r.current.find(p=>p.seat===r.leaders[0]).combination+(river?' — сильнейшая комбинация.':' — самая сильная комбинация на текущей стадии.'))):
    e('div',{className:'calc-hero-metric'},e('span',null,'Префлоп'),e('strong',null,'Победителя ещё нет'),e('p',null,'Общие карты не открыты. Ниже — приблизительная оценка шансов к риверу.')),
   r.current?e('div',{className:'sim-standing-list'},...r.current.map(p=>e('div',{className:'sim-standing '+(r.leaders.includes(p.seat)?'leading':''),key:p.seat},e('div',{className:'standing-title'},e('strong',null,playerName(p.seat)),r.leaders.includes(p.seat)?e('span',{className:'tag'},river?(r.leaders.length>1?'ДЕЛЁЖ':'ПОБЕДИТЕЛЬ'):'ЛИДЕР'):null),e('p',null,p.combination),e('div',{className:'best-five'},...p.bestFive.map(c=>card(c,true))),e('small',{className:'muted'},'Лучшие пять доступных карт')))):null,
   !river?e('section',{className:'info-panel'},eye('ШАНСЫ К РИВЕРУ'),e('p',{className:'muted'},approx?'Приблизительная оценка: 2 000 случайных полных досок. Это не точный процент.':'Точный перебор '+r.runouts.toLocaleString('ru-RU')+' возможных вариантов оставшихся общих карт.'),
    ...r.probabilities.map(p=>e('div',{className:'sim-probability',key:p.seat},e('div',{className:'standing-title'},e('strong',null,playerName(p.seat)),e('strong',{className:'prob-value'},pct(p.win,approx))),e('progress',{className:'native-progress',value:p.win,max:1,'aria-label':'Вероятность победы '+playerName(p.seat)}),e('div',{className:'prob-detail'},e('span',null,'Выигрыш: '+pct(p.win,approx)),e('span',null,'Ничья: '+pct(p.tie,approx)),e('span',null,'Проигрыш: '+pct(p.loss,approx))))),
    e('p',{className:'muted'},'Шансы рассчитаны при известных картах всех выбранных участников. Ничья — совместная победа и делёж. Расчёт не учитывает возможные фолды, ставки, стратегию и неизвестные карты других игроков.')):null);
 };
 return e('div',{className:'table-calc-layout'},e('section',{className:'info-panel'},eye('TEXAS HOLD’EM · СИЛА РУК'),e('h2',null,'Покерный стол'),e('p',{className:'muted'},'Выбирай карты касанием. Добавь соперников, открой нужную стадию и сравни комбинации.'),
  e('div',{className:'calc-presets'},btn('Пример: флеш-дро',()=>a.tablePreset(true),'calc-preset'),btn('Очистить стол',()=>a.tablePreset(false),'calc-preset')),
  e('div',{className:'sim-stages'},...[[0,'Префлоп'],[3,'Флоп'],[4,'Тёрн'],[5,'Ривер']].map(([n,name])=>e('button',{type:'button',key:n,className:'calc-tab '+(t.stage===n?'active':''),disabled:state.busy,onClick:()=>a.tableStage(n),'aria-pressed':t.stage===n},name))),
  e('div',{className:'sim-felt'},e('div',{className:'sim-board-label'},'ОБЩИЕ КАРТЫ · '+t.stage+' / 5'),e('div',{className:'sim-board'},...t.board.map((c,i)=>slot('board',i,null,c,i<t.stage))),e('p',{className:'muted'},'Затемнённые места — будущие карты, они не учитываются на текущей стадии. Нажми на место, чтобы открыть его.')),
  e('div',{className:'sim-players'},...t.players.map((hand,i)=>e('div',{className:'sim-player',key:i},e('div',{className:'sim-player-info'},e('strong',null,playerName(i+1)),e('small',{className:'muted'},i===0?'Твои карты':'Карты соперника')),e('div',{className:'sim-hand'},...hand.map((c,j)=>slot('player',j,i,c))),i>0&&t.players.length>2?e('button',{type:'button',className:'remove-player',disabled:state.busy,onClick:()=>a.tableRemove(i),'aria-label':'Удалить '+playerName(i+1)},'×'):null))),
  btn('+ Добавить соперника ('+t.players.length+'/10)',a.tableAdd,'button secondary',t.players.length>=10),
  complete?e('p',{className:'muted'},'Все карты заполнены. Можно рассчитать.'):e('p',{className:'muted'},'Выбери все карты текущей стадии и по две карты у каждого игрока.'),
  btn(state.busy?'Считаем…':'Рассчитать победителя',a.calculate,'button',!complete)),
  r?outcome(r):null,picker());
}
