import { tableCalculatorView } from './table-calculator.js';
const num=n=>Number(n).toLocaleString('ru-RU');
const pct=n=>new Intl.NumberFormat('ru-RU',{style:'percent',maximumFractionDigits:2}).format(n);
const playerList=seats=>seats.map(s=>'Игрок '+s).join(', ');
export function calculatorView(h,state,a){
 const e=(tag,props,...children)=>h(tag,props,...children);
 const c=state.calculator,r=c.result;
 const label=(id,text,control)=>e('div',{className:'calc-field'},e('label',{htmlFor:id},text),control);
 const input=(id,value,onChange,min=0)=>e('input',{id,type:'number',inputMode:'numeric',min,max:1000000000,step:1,value,disabled:state.busy,onChange:ev=>onChange(ev.target.value)});
 const select=(id,value,options,onChange,disabled=false)=>e('select',{id,value:String(value),disabled:state.busy||disabled,onChange:ev=>onChange(Number(ev.target.value))},...options.map(([v,t])=>e('option',{key:v,value:String(v)},t)));
 const button=(text,onClick,cls='button')=>e('button',{type:'button',className:cls,onClick,disabled:state.busy},text);
 const stat=(title,value)=>e('div',{className:'stat'},e('span',null,title),e('strong',null,value));
 const eye=text=>e('div',{className:'eyebrow'},text);
 const oddsResult=r=>e('section',{className:'calc-result',role:'status'},eye('РЕЗУЛЬТАТ РАСЧЁТА'),
  e('div',{className:'calc-hero-metric'},e('span',null,'Минимальный шанс победить'),e('strong',null,pct(r.requiredEquity)),e('p',null,'Порог, при котором ответ на ставку безубыточен по заданной модели.')),
  e('div',{className:'stats two'},stat('Банк перед твоим ответом',num(r.currentPot)),stat('Банк после ответа',num(r.finalPot))),
  r.unmatched?e('div',{className:'calc-refund'},'↩ '+num(r.unmatched)+' фишек возвращаются сопернику: твой ответ меньше его ставки, и других участников нет.'):null,
  e('div',{className:'calc-formula'},e('span',null,'Сумма ответа ÷ итоговый банк'),e('strong',null,num(r.callCost)+' ÷ '+num(r.finalPot)+' = '+pct(r.requiredEquity))),
  e('p',{className:'muted'},'Это не расчёт твоего реального шанса на победу. Предполагаем двух игроков, что после ответа больше не будет ставок и нет других участников банка. Сравнение — по ожидаемым фишкам; этап турнира и ценность стека не включены.'));
 const sideResult=r=>e('section',{className:'calc-result',role:'status'},eye('РАСПРЕДЕЛЕНИЕ ФИШЕК'),
  e('div',{className:'calc-hero-metric'},e('span',null,'Всего внесено'),e('strong',null,num(r.total)+' фишек'),e('p',null,'Распределено '+num(r.totalAwarded)+' · Возвращено '+num(r.totalRefunded))),
  ...r.pots.map(p=>e('section',{className:'pot-result',key:p.index},e('div',{className:'pot-result-title'},e('strong',null,p.kind==='main'?'Основной банк':'Побочный банк '+p.index),e('strong',null,num(p.amount))),e('p',{className:'muted'},num(p.to-p.from)+' × '+p.contributors.length+' игроков = '+num(p.amount)),e('div',{className:'calc-contributors'},...p.contributors.map(seat=>e('span',{key:seat,className:'contributor '+(p.eligible.includes(seat)?'':'folded')},'Игрок '+seat+(p.eligible.includes(seat)?'':' · сбросил')))),e('p',null,'Могут выиграть: '+playerList(p.eligible)+'.'),e('div',{className:'pot-winners'},...p.payments.map(pay=>e('div',{className:'payout-line',key:pay.seat},e('span',null,'Игрок '+pay.seat+(pay.oddUnits?' · + нечётная фишка':'')),e('strong',null,num(pay.amount))))),p.remainderUnits?e('p',{className:'muted'},'Ничья: остаток распределён по минимальному номиналу '+num(r.unit)+' по порядку слева от фишки D.'):p.winners.length>1?e('p',{className:'muted'},'Ничья: банк разделён поровну.'):null)),
  ...r.refunds.map(ref=>e('div',{className:'calc-refund',key:ref.seat},e('strong',null,'↩ Возврат игроку '+ref.seat+': '+num(ref.amount)),e('p',null,'Эта часть вклада не покрыта ни одним соперником.'))),
  e('div',{className:'info-panel'},eye('ИТОГ ПО ИГРОКАМ'),...r.summary.map(p=>e('div',{className:'payout-row',key:p.seat},e('div',null,e('strong',null,'Игрок '+p.seat+(p.folded?' · фолд':'')),e('span',{className:'muted'},'Внёс '+num(p.contribution)+' · возврат '+num(p.refund))),e('strong',{className:'payout-total'},num(p.won+p.refund)))),e('p',{className:'correct'},'✓ Проверка: '+num(r.totalAwarded)+' + '+num(r.totalRefunded)+' = '+num(r.total)+' фишек.')));
 return e('div',{className:'page calculator-page'},
  e('header',{className:'section-head'},eye('УЧЕБНЫЕ ИНСТРУМЕНТЫ'),e('h1',null,'Калькулятор'),e('p',{className:'muted'},'Разбирай ситуации после игры. Только виртуальные фишки.')),
  e('div',{className:'calc-tabs three'},button('Цена колла',()=>a.calcTab('pot-odds'),'calc-tab '+(c.tab==='pot-odds'?'active':'')),button('Распределение банка',()=>a.calcTab('side-pots'),'calc-tab '+(c.tab==='side-pots'?'active':'')),button('Покерный стол',()=>a.calcTab('table'),'calc-tab '+(c.tab==='table'?'active':''))),
  c.tab==='table'?tableCalculatorView(h,state,a):
  c.tab==='pot-odds'?e('section',{className:'info-panel'},eye('POT ODDS · ЦЕНА ОТВЕТА'),e('h2',null,'Стоит ли уравнивать ставку?'),e('p',{className:'muted'},'Введи фишки в банке и стоимость ответа. Если у тебя меньше фишек, чем поставил соперник, укажи реальный размер своего колла.'),
   label('odds-pot','Банк до ставки соперника',input('odds-pot',c.odds.potBefore,v=>a.calcOdds('potBefore',v))),
   label('odds-bet','Ставка соперника',input('odds-bet',c.odds.opponentBet,v=>a.calcOdds('opponentBet',v),1)),
   label('odds-call','Сколько нужно уравнять (колл)',input('odds-call',c.odds.callCost,v=>a.calcOdds('callCost',v),1)),
   button(state.busy?'Считаем…':'Рассчитать цену колла',a.calculate)):
  e('section',{className:'info-panel'},eye('SIDE POTS · НЕСКОЛЬКО ОЛЛ-ИНОВ'),e('h2',null,'Кто получит фишки?'),e('p',{className:'muted'},'Введи суммарный вклад каждого игрока за всю раздачу. Самостоятельно расставь руки по силе: 1 — сильнейшая, 2 — следующая; одинаковое место означает ничью.'),
   e('div',{className:'calc-presets'},button('Пример: 3 олл-ина',()=>a.calcPreset('allin'),'calc-preset'),button('Пример: ничья и возврат',()=>a.calcPreset('split'),'calc-preset')),
   e('div',{className:'calc-grid two'},label('side-count','Игроков',select('side-count',c.side.players.length,Array.from({length:9},(_,i)=>[i+2,''+(i+2)]),a.calcCount)),label('side-button','Фишка D у игрока',select('side-button',c.side.button,c.side.players.map((_,i)=>[i+1,'Игрок '+(i+1)]),v=>a.calcSide('button',v)))),
   label('side-unit','Минимальный номинал фишки',input('side-unit',c.side.unit,v=>a.calcSide('unit',v),1)),
   e('p',{className:'muted'},'Номера мест идут по часовой стрелке, от первого до последнего. Сбросивший карты игрок оставляет внесённые фишки в банке, но не может выиграть.'),
   e('div',{className:'calc-players'},...c.side.players.map((p,i)=>e('div',{className:'calc-player '+(p.folded?'is-folded':''),key:i},e('div',{className:'player-title'},e('strong',null,'Игрок '+(i+1)),c.side.button===i+1?e('span',{className:'dealer-chip small','aria-label':'Фишка дилера'},'D'):null,e('label',{className:'fold-control',htmlFor:'fold-'+i},e('input',{id:'fold-'+i,type:'checkbox',checked:p.folded,disabled:state.busy,onChange:ev=>a.calcPlayer(i,'folded',ev.target.checked)}),'Сбросил')),e('div',{className:'calc-grid two'},label('contrib-'+i,'Внесено фишек',input('contrib-'+i,p.contribution,v=>a.calcPlayer(i,'contribution',v))),label('rank-'+i,'Место по силе',select('rank-'+i,p.rank,c.side.players.map((_,j)=>[j+1,j===0?'1 — сильнейшая':''+(j+1)]),v=>a.calcPlayer(i,'rank',v),p.folded)))))),
   e('details',{className:'glossary'},e('summary',null,'Как делим нечётную фишку?'),e('p',null,'Учебное правило TDA: минимальные фишки остатка получают победители по кругу, начиная с ближайшего места слева от баттона. Каждый побочный банк делится отдельно. Регламент FULL HOUSE LOUNGE ещё не подтверждён.')),
   button(state.busy?'Считаем…':'Распределить банк',a.calculate)),
  c.error?e('div',{className:'notice error',role:'alert'},c.error):null,
  r&&c.tab!=='table'?(c.tab==='pot-odds'?oddsResult(r):sideResult(r)):null);
}
