import {modes,modeCover} from './formats.ts';
const legacyTemplates = [
 {id:'intro',version:1,name:'Вводный вечер',kind:'Обучение',capacity:8,
  description:'Познакомимся с картами, разберём порядок ходов и сыграем первые раздачи с подсказками ведущего.',
  stack:5000,lateMinutes:0,levels:['25 / 50','50 / 100','75 / 150','100 / 200'],minutes:15,breaks:'10 минут после второго уровня',ante:'Без анте',rebuys:'Нет',addons:'Нет'},
 {id:'classic',version:1,name:'Классический холдем',kind:'Турнир',capacity:24,
  description:'Спокойный темп для отработки позиции и выбора ставки. Каждый начинает с одинаковым запасом учебных фишек.',
  stack:20000,lateMinutes:40,levels:['100 / 200','200 / 400','300 / 600','400 / 800','600 / 1 200','800 / 1 600'],minutes:20,breaks:'10 минут после третьего уровня',ante:'Большой блайнд с третьего уровня',rebuys:'Нет',addons:'Нет'},
 {id:'turbo',version:1,name:'Турбо',kind:'Турнир',capacity:16,
  description:'Обязательные ставки растут каждые 10 минут. Потренируемся принимать решения с небольшим запасом фишек.',
  stack:10000,lateMinutes:20,levels:['100 / 200','200 / 400','400 / 800','600 / 1 200','1 000 / 2 000'],minutes:10,breaks:'5 минут после третьего уровня',ante:'Без анте',rebuys:'До конца второго уровня',addons:'На первом перерыве'}
];
export type Rules=typeof legacyTemplates[number]&{coverId?:string};
const settings:Record<string,Partial<Rules>>={
 bounty:{description:'Mystery Bounty — загадочная награда и рулетка за каждые два нокаута.',rebuys:'По регламенту клуба'},
 ghost:{description:'Ghost Seat — в игре участвует призрачная рука с дополнительными картами.'},
 deep:{description:'Увеличенный стартовый стек для более глубокой игры.',stack:40000},
 knockout:{description:'Bounty K.O. — награды за выбитых соперников.'},
 reentry:{description:'Повторный вход в турнир по прогрессивному регламенту клуба.',rebuys:'Повторный вход до конца поздней регистрации'},
 roulette:{description:'Roulette Re-Buy — дополнительные условия ребая определяет рулетка.',rebuys:'По регламенту клуба'},
 pro:{description:'Турнир для опытных игроков с более глубоким стеком.',stack:30000},
 freeroll_classic:{description:'Классический турнир со свободным входом.'},
 freeroll_ko:{description:'Фриролл с форматом Bounty K.O.'}
};
export const templates:Rules[]=[
 ...legacyTemplates,
 {...legacyTemplates[0],id:'academy',name:'Академия покера'},
 ...modes.filter(m=>m.status==='tournament'&&m.id!=='holdem').map(m=>({
  ...legacyTemplates[1],...settings[m.id],id:m.id,name:m.title,capacity:36,coverId:modeCover(m.id)
 }))
];
export type Event={id:string;rules:Rules;startsAt:string;capacity:number;finishedAt:string|null;revision:number};
export type Registration={id:string;status:'pending'|'confirmed'|'cancelled';attended:boolean;revision:number};

export class ClubError extends Error {
 status:number;
 constructor(status:number,message:string){super(message);this.status=status;}
}
export function eventTime(event:Event,now:number) {
 const start=Date.parse(event.startsAt);
 const closes=start+event.rules.lateMinutes*60000;
 return {open:!event.finishedAt&&now<closes,started:now>=start,canCheckIn:!event.finishedAt&&now>=start-3600000,closesAt:new Date(closes).toISOString()};
}
export function validateEvent(startsAt:unknown,capacity:unknown,reserved:number,now:number){
 if(typeof startsAt!=='string'||!Number.isFinite(Date.parse(startsAt))||new Date(startsAt).toISOString()!==startsAt||Date.parse(startsAt)<=now)
  throw new ClubError(400,'Выбери дату и время в будущем по Астрахани.');
 if(typeof capacity!=='number'||!Number.isInteger(capacity)||capacity<1||capacity>200)
  throw new ClubError(400,'Лимит должен быть от 1 до 200 мест.');
 if(capacity<reserved)throw new ClubError(409,'Лимит меньше числа занятых мест. Сначала проверь заявки.');
}
export function changeBooking(event:Event,current:Registration,action:unknown,now:number){
 const {open,canCheckIn}=eventTime(event,now);
 const next={...current,revision:current.revision+1};
 if(current.status!=='cancelled'&&!current.attended){
  if(action==='confirm'&&current.status==='pending'&&(open||canCheckIn))return {...next,status:'confirmed' as const};
  if(action==='cancel'&&(open||canCheckIn))return {...next,status:'cancelled' as const};
 }
 if(current.status==='confirmed'&&canCheckIn){
  if(action==='attend'&&!current.attended)return {...next,attended:true};
  if(action==='undo'&&current.attended)return {...next,attended:false};
 }
 throw new ClubError(409,'Действие недоступно. Обнови данные и проверь статус заявки.');
}

export function tournamentStats(input:unknown,attended:number){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new ClubError(400,'Проверь показатели участника.');
 const r=input as Record<string,unknown>;
 const number=(field:string,label:string,max:number,min=0,factor=1)=>{
  const v=r[field];
  if(v===null)return null;
  if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||Math.round(v*factor)/factor!==v)
   throw new ClubError(400,label+' — от '+min+' до '+max+(factor===1?', целым числом.':', до двух знаков после запятой.'));
  return Math.round(v*factor);
 };
 const fields={place:number('place','Место',attended,1),knockouts:number('knockouts','Выбитые соперники',9999),
  reentries:number('reentries','Повторные входы',9999),extraChips:number('extraChips','Дополнительные фишки',1_000_000_000),
  points100:number('points','Турнирные очки',10_000_000,0,100)};
 if(Object.values(fields).every(v=>v===null))throw new ClubError(400,'Укажи хотя бы один показатель.');
 return fields;
}
