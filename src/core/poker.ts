import { calculatePotOdds } from './calculators.ts';
export type Action = 'fold' | 'call';
const ranks = '23456789TJQKA';
export function assertCards(cards: string[]): void {
  if (cards.some(c => typeof c !== 'string' || !/^[2-9TJQKA][shdc]$/.test(c)) || new Set(cards).size !== cards.length) throw new Error('Invalid or duplicate cards');
}
export function compareHands(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length,b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff) return Math.sign(diff);
  }
  return 0;
}
export function rankFive(cards: string[]): number[] {
  if (cards.length !== 5) throw new Error('Expected 5 cards');
  assertCards(cards);
  const values = cards.map(c => ranks.indexOf(c[0])+2).sort((a,b)=>b-a);
  const unique = [...new Set(values)];
  const flush = cards.every(c => c[1] === cards[0][1]);
  const straight = unique.length === 5 ? (unique[0]-unique[4]===4 ? unique[0] : unique.join(',')==='14,5,4,3,2' ? 5 : 0) : 0;
  const groups = unique.map(v=>({v,n:values.filter(x=>x===v).length})).sort((a,b)=>b.n-a.n || b.v-a.v);
  const g = groups.map(x=>x.v);
  if (flush && straight) return [8,straight];
  if (groups[0].n===4) return [7,...g];
  if (groups[0].n===3 && groups[1].n===2) return [6,...g];
  if (flush) return [5,...values];
  if (straight) return [4,straight];
  if (groups[0].n===3) return [3,...g];
  if (groups[0].n===2 && groups[1].n===2) return [2,...g];
  if (groups[0].n===2) return [1,...g];
  return [0,...values];
}
export function bestFive(cards: string[]): {rank:number[];cards:string[]} {
  const n=cards.length;
  if (n<5||n>7) throw new Error('Expected 5 to 7 cards');
  assertCards(cards);
  let best: number[] = [],selected:string[]=[];
  for(let a=0;a<n-4;a++) for(let b=a+1;b<n-3;b++) for(let c=b+1;c<n-2;c++) for(let d=c+1;d<n-1;d++) for(let e=d+1;e<n;e++){
    const five=[cards[a],cards[b],cards[c],cards[d],cards[e]],rank=rankFive(five);
    if (!best.length || compareHands(rank,best)>0) {best=rank;selected=five;}
  }
  return {rank:best,cards:selected};
}
export function bestHand(cards: string[]): number[] {
  if (cards.length!==7) throw new Error('Expected 7 cards');
  return bestFive(cards).rank;
}
const labels = ['Старшая карта','Пара','Две пары','Тройка','Стрит','Флеш','Фулл-хаус','Каре','Стрит-флеш'];
export function handName(rank: number[]): string { return labels[rank[0]]; }

export type RiverState = {potBefore:number;opponentBet:number;heroStack:number;opponentAllIn:boolean};
export function potMath(s: RiverState) {
  const {potBefore,opponentBet,heroStack}=s;
  if (![potBefore,opponentBet,heroStack].every(Number.isSafeInteger) || potBefore<0 || opponentBet<=0 || heroStack!==opponentBet || !s.opponentAllIn) throw new Error('Unsupported river state: matched heads-up all-in required');
  const {currentPot,callCost,finalPot,requiredEquity}=calculatePotOdds({potBefore,opponentBet,callCost:opponentBet});
  return {currentPot,callCost,finalPot,requiredEquity};
}
export function legalActions(s: RiverState): Action[] { potMath(s); return ['fold','call']; }
export function evaluateCall(s: RiverState, model: {bluffs:number;total:number}) {
  const math=potMath(s);
  if (!Number.isSafeInteger(model.bluffs)||!Number.isSafeInteger(model.total)||model.total<=0||model.bluffs<0||model.bluffs>model.total) throw new Error('Invalid model');
  const numerator=model.bluffs*math.currentPot-(model.total-model.bluffs)*math.callCost;
  if (!Number.isSafeInteger(numerator)) throw new Error('Unsafe EV');
  const equity=model.bluffs/model.total, callEV=numerator/model.total;
  const best: Action[]=numerator===0?['fold','call']:numerator>0?['call']:['fold'];
  return {...math,equity,callEV,best};
}
