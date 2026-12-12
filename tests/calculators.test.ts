import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePotOdds,calculateSidePots,CalculationError } from '../src/core/calculators.ts';
const p=(contribution:number,rank:number|null,folded=false)=>({contribution,rank,folded});
test('pot odds: agreed 12k/6k example and unmatched short call',()=>{
 const normal=calculatePotOdds({potBefore:12000,opponentBet:6000,callCost:6000});
 assert.deepEqual(normal,{potBefore:12000,opponentBet:6000,callCost:6000,unmatched:0,currentPot:18000,finalPot:24000,requiredEquity:.25});
 const short=calculatePotOdds({potBefore:12000,opponentBet:6000,callCost:3000});
 assert.equal(short.unmatched,3000);assert.equal(short.finalPot,18000);assert.equal(short.requiredEquity,1/6);
});
test('pot odds rejects invalid numbers, no response and impossible response size',()=>{
 for(const v of [
  null,{}, {potBefore:-1,opponentBet:1,callCost:1},{potBefore:1,opponentBet:0,callCost:0},{potBefore:1,opponentBet:2,callCost:3},
  {potBefore:1.5,opponentBet:2,callCost:1},{potBefore:'1',opponentBet:2,callCost:1},{potBefore:1e10,opponentBet:2,callCost:1}
 ])assert.throws(()=>calculatePotOdds(v),CalculationError);
});
test('side pots: three all-ins and strongest small stack',()=>{
 const r=calculateSidePots({button:3,unit:1,players:[p(3000,1),p(8000,3),p(8000,2)]});
 assert.equal(r.total,19000);assert.deepEqual(r.pots.map(x=>[x.amount,x.eligible,x.winners]),[[9000,[1,2,3],[1]],[10000,[2,3],[3]]]);
 assert.deepEqual(r.summary.map(x=>x.won),[9000,0,10000]);assert.equal(r.totalRefunded,0);
});
test('folded chips, tied side pots, odd chip and uncalled amount are handled separately',()=>{
 const players=[p(3,1),p(8,2),p(7,2),p(6,null,true),p(3,null,true)];
 const r=calculateSidePots({button:1,unit:1,players});
 assert.deepEqual(r.pots.map(x=>x.amount),[15,9,2]);
 assert.deepEqual(r.pots[1].contributors,[2,3,4]);assert.deepEqual(r.pots[1].eligible,[2,3]);
 assert.deepEqual(r.pots[1].payments,[{seat:2,amount:5,oddUnits:1},{seat:3,amount:4,oddUnits:0}]);
 assert.deepEqual(r.refunds,[{seat:2,amount:1}]);assert.equal(r.totalAwarded+r.totalRefunded,r.total);
 assert.deepEqual(r.summary.map(x=>[x.won,x.refund]),[[15,0],[6,1],[5,0],[0,0],[0,0]]);
 const reversed=calculateSidePots({button:2,unit:1,players});assert.equal(reversed.pots[1].payments[0].seat,3);assert.equal(reversed.pots[1].payments[0].amount,5);
});
test('odd remainder respects smallest denomination and winning seat left of button',()=>{
 const r=calculateSidePots({button:1,unit:25,players:[p(75,1),p(75,1),p(75,null,true)]});
 assert.deepEqual(r.pots[0].payments,[{seat:2,amount:125,oddUnits:1},{seat:1,amount:100,oddUnits:0}]);assert.equal(r.total,225);
});
test('reject invalid side-pot states and non-multiple denominations',()=>{
 const invalid=[
 {button:1,unit:1,players:[p(5,null,true),p(5,null,true)]},
 {button:1,unit:1,players:[p(2,1),p(4,null,true)]},
 {button:1,unit:1,players:[p(2,1),p(4,null,true),p(4,null,true)]},
 {button:3,unit:1,players:[p(5,1),p(5,2)]},
 {button:1,unit:25,players:[p(27,1),p(50,2)]},
 {button:1,unit:1,players:[p(2,3),p(4,1)]},
 {button:1,unit:1,players:[p(0,1),p(4,2)]}
 ];
 for(const v of invalid)assert.throws(()=>calculateSidePots(v),CalculationError);
});
test('all-in layer conservation across small combinations, independently checks each winner',()=>{
 for(let a=1;a<=5;a++)for(let b=1;b<=5;b++)for(let c=1;c<=5;c++){
  const players=[p(a,1),p(b,2),p(c,2)],r=calculateSidePots({button:2,unit:1,players});
  assert.equal(r.totalAwarded+r.totalRefunded,a+b+c);
  assert.equal(r.summary.reduce((n,p)=>n+p.won+p.refund,0),a+b+c);
  for(const pot of r.pots){
   assert.equal(pot.payments.reduce((n,x)=>n+x.amount,0),pot.amount);
   const best=Math.min(...pot.eligible.map(s=>players[s-1].rank!));
   assert.ok(pot.winners.every(s=>players[s-1].rank===best&&players[s-1].contribution>=pot.to));
  }
 }
});
