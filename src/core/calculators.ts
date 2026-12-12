/**
 * Educational Texas Hold'em calculators; integer virtual chips only.
 * Side-pot contributions are totals at the end of betting, not per-street bets.
 */
export class CalculationError extends Error {}
const MAX=1_000_000_000;
function integer(value:unknown,name:string,min=0,max=MAX):number{
 if(typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max)throw new CalculationError(name+' — введи целое число от '+min+' до '+max+'.');
 return value;
}
function object(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw new CalculationError('Проверь поля калькулятора.');
 return value as Record<string,unknown>;
}
export function calculatePotOdds(input:unknown){
 const b=object(input),potBefore=integer(b.potBefore,'Банк до ставки'),opponentBet=integer(b.opponentBet,'Ставка соперника',1),callCost=integer(b.callCost,'Сумма для ответа',1);
 if(callCost>opponentBet)throw new CalculationError('Ответ не может превышать новую ставку соперника в этой модели.');
 // Heads-up, no other player covers the unmatched amount of an all-in.
 const unmatched=opponentBet-callCost,currentPot=potBefore+opponentBet-unmatched,finalPot=currentPot+callCost;
 return {potBefore,opponentBet,callCost,unmatched,currentPot,finalPot,requiredEquity:callCost/finalPot};
}
type Player={seat:number;contribution:number;folded:boolean;rank:number|null};
type Payment={seat:number;amount:number;oddUnits:number};
type Pot={kind:'main'|'side';index:number;from:number;to:number;contributors:number[];eligible:number[];winners:number[];amount:number;payments:Payment[];remainderUnits:number};
export function calculateSidePots(input:unknown){
 const b=object(input);
 if(!Array.isArray(b.players)||b.players.length<2||b.players.length>10)throw new CalculationError('Выбери от 2 до 10 игроков.');
 const n=b.players.length,button=integer(b.button,'Место баттона',1,n),unit=integer(b.unit,'Минимальный номинал',1,MAX);
 const players:Player[]=b.players.map((raw,i)=>{
  const x=object(raw),seat=i+1,contribution=integer(x.contribution,'Вклад игрока '+seat);
  if(typeof x.folded!=='boolean')throw new CalculationError('Укажи статус игрока '+seat+'.');
  if(contribution%unit!==0)throw new CalculationError('Вклад игрока '+seat+' должен делиться на минимальный номинал.');
  if(!x.folded&&contribution===0)throw new CalculationError('Активный претендент '+seat+' должен внести фишки; игрока без вклада можно отметить как сбросившего.');
  return {seat,contribution,folded:x.folded,rank:x.folded?null:integer(x.rank,'Место по силе руки игрока '+seat,1,n)};
 });
 if(players.every(p=>p.folded))throw new CalculationError('Нужен хотя бы один игрок, оставшийся в раздаче.');
 const total=players.reduce((s,p)=>s+p.contribution,0);
 if(!total)throw new CalculationError('Банк пуст.');
 const levels=[...new Set(players.map(p=>p.contribution).filter(x=>x>0))].sort((a,b)=>a-b);
 const clockwise=(seat:number)=>(seat-button+n-1)%n+1;
 const pots:Pot[]=[],refunds:{seat:number;amount:number}[]=[];
 let lower=0;
 for(const upper of levels){
  const contributing=players.filter(p=>p.contribution>=upper);
  const amount=(upper-lower)*contributing.length;
  if(contributing.length===1){
   const p=contributing[0];
   if(p.folded)throw new CalculationError('У сбросившего игрока '+p.seat+' осталась непокрытая ставка. Проверь итоговые вклады.');
   refunds.push({seat:p.seat,amount});lower=upper;continue;
  }
  const eligible=contributing.filter(p=>!p.folded);
  if(!eligible.length)throw new CalculationError('В части банка нет оставшихся претендентов. Проверь вклады и статусы игроков.');
  const best=Math.min(...eligible.map(p=>p.rank!));
  const winners=eligible.filter(p=>p.rank===best).sort((a,b)=>clockwise(a.seat)-clockwise(b.seat));
  const units=amount/unit,shareUnits=Math.floor(units/winners.length),remainderUnits=units%winners.length;
  const payments=winners.map((p,i)=>({seat:p.seat,amount:(shareUnits+(i<remainderUnits?1:0))*unit,oddUnits:i<remainderUnits?1:0}));
  pots.push({kind:pots.length?'side':'main',index:pots.length,from:lower,to:upper,contributors:contributing.map(p=>p.seat),eligible:eligible.map(p=>p.seat),winners:winners.map(p=>p.seat),amount,payments,remainderUnits});
  lower=upper;
 }
 const summary=players.map(p=>({seat:p.seat,contribution:p.contribution,folded:p.folded,won:pots.flatMap(x=>x.payments).filter(x=>x.seat===p.seat).reduce((s,x)=>s+x.amount,0),refund:refunds.filter(x=>x.seat===p.seat).reduce((s,x)=>s+x.amount,0)}));
 const totalAwarded=summary.reduce((s,p)=>s+p.won,0),totalRefunded=summary.reduce((s,p)=>s+p.refund,0);
 if(totalAwarded+totalRefunded!==total)throw new Error('Chip conservation failed');
 return {total,totalAwarded,totalRefunded,button,unit,pots,refunds,summary};
}
