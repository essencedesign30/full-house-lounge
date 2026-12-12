import { assertCards,bestFive,bestHand,compareHands,handName } from './poker.ts';
import { CalculationError } from './calculators.ts';
const deck=[...'shdc'].flatMap(s=>[...'23456789TJQKA'].map(r=>r+s));
const STAGES:Record<number,string>={0:'preflop',3:'flop',4:'turn',5:'river'};
const PRE_FLOP_SAMPLES=2000;
function validate(input:unknown):{board:string[];players:string[][]}{
 if(!input||typeof input!=='object'||Array.isArray(input))throw new CalculationError('Заполни карты на столе.');
 const v=input as Record<string,unknown>;
 if(!Array.isArray(v.board)||![0,3,4,5].includes(v.board.length))throw new CalculationError('На префлопе нет общих карт; на флопе их 3, на тёрне 4, на ривере 5.');
 if(!Array.isArray(v.players)||v.players.length<2||v.players.length>10||v.players.some(h=>!Array.isArray(h)||h.length!==2))throw new CalculationError('Нужны 2–10 игроков и по две карты у каждого.');
 const board=v.board,players=v.players as unknown[][];
 const known=[...board,...players.flat()];
 if(known.some(c=>typeof c!=='string'||!/^[2-9TJQKA][shdc]$/.test(c)))throw new CalculationError('Выбери все карты текущей стадии и личные карты игроков.');
 if(new Set(known).size!==known.length)throw new CalculationError('Одна карта не может одновременно находиться у двух игроков или на столе.');
 return {board:board as string[],players:players as string[][]};
}
function seedFrom(cards:string[]){
 let seed=2166136261;
 for(const ch of [...cards].sort().join('')){seed^=ch.charCodeAt(0);seed=Math.imul(seed,16777619);}
 return seed>>>0||1;
}
function randomGenerator(seed:number){return ()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};}
function winningIndices(ranks:number[][]){
 let best=0;
 for(let i=1;i<ranks.length;i++)if(compareHands(ranks[i],ranks[best])>0)best=i;
 return ranks.flatMap((r,i)=>compareHands(r,ranks[best])===0?[i]:[]);
}
export function calculateTable(input:unknown){
 const {board,players}=validate(input);
 const known=[...board,...players.flat()],remaining=deck.filter(c=>!known.includes(c));
 const stage=STAGES[board.length];
 const current=board.length>=3?players.map((hand,i)=>{
  const best=bestFive([...board,...hand]);
  return {seat:i+1,rank:best.rank,combination:best.rank[0]===8&&best.rank[1]===14?'Роял-флеш':handName(best.rank),bestFive:best.cards};
 }):null;
 const leaders=current?winningIndices(current.map(p=>p.rank)).map(i=>i+1):[];
 const records=players.map(()=>({win:0,tie:0,share:0}));
 let count=0;
 const consume=(runout:string[])=>{
  const ranks=players.map(hand=>bestHand([...board,...runout,...hand]));
  const winners=winningIndices(ranks);
  for(const i of winners){
   if(winners.length===1)records[i].win++;else records[i].tie++;
   records[i].share+=1/winners.length;
  }
  count++;
 };
 const needed=5-board.length;
 const method=needed===5?'sampled':'exact';
 if(needed===0)consume([]);
 else if(needed===1)for(const card of remaining)consume([card]);
 else if(needed===2)for(let i=0;i<remaining.length-1;i++)for(let j=i+1;j<remaining.length;j++)consume([remaining[i],remaining[j]]);
 else{
  const rng=randomGenerator(seedFrom(known));
  for(let sample=0;sample<PRE_FLOP_SAMPLES;sample++){
   const shuffled=remaining.slice();
   for(let i=0;i<5;i++){const j=i+Math.floor(rng()*(shuffled.length-i));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
   consume(shuffled.slice(0,5));
  }
 }
 return {stage,board,leaders,current,method,runouts:count,probabilities:records.map((r,i)=>({seat:i+1,win:r.win/count,tie:r.tie/count,loss:(count-r.win-r.tie)/count,equity:r.share/count}))};
}
