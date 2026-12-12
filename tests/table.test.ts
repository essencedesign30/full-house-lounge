import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTable } from '../src/core/table.ts';
import { bestFive } from '../src/core/poker.ts';
import { CalculationError } from '../src/core/calculators.ts';
test('flop/turn current rankings use exactly best five available cards, exact odds',()=>{
 const players=[['Js','7s'],['Qc','Kd']];
 const flop=calculateTable({board:['3s','8s','Qh'],players});
 assert.equal(flop.stage,'flop');assert.deepEqual(flop.leaders,[2]);assert.equal(flop.method,'exact');assert.equal(flop.runouts,990);
 const turn=calculateTable({board:['3s','8s','Qh','2d'],players});
 assert.deepEqual(turn.leaders,[2]);assert.equal(turn.runouts,44);assert.equal(turn.probabilities[0].win,9/44);
 assert.equal(turn.current![0].combination,'Старшая карта');assert.equal(turn.current![1].combination,'Пара');
 for(const r of [flop,turn])for(const p of r.probabilities)assert.ok(Math.abs(p.win+p.tie+p.loss-1)<1e-10);
 assert.equal(bestFive(['As','Ah','Kd','Qc','2s']).rank[0],1);
 assert.deepEqual(bestFive(['As','Ah','Kd','Qc','2s','7c']).rank,[1,14,13,12,7]);
});
test('river winner changes when draw arrives, kicker resolves equal category',()=>{
 const players=[['Js','7s'],['Qc','Kd']];
 const r=calculateTable({board:['3s','8s','Qh','2d','As'],players});
 assert.deepEqual(r.leaders,[1]);assert.equal(r.current![0].combination,'Флеш');assert.equal(r.probabilities[0].win,1);assert.equal(r.runouts,1);
 const kicker=calculateTable({board:['As','Kd','7h','4c','2s'],players:[['Ah','Qh'],['Ad','Jh']]});
 assert.deepEqual(kicker.leaders,[1]);assert.equal(kicker.current![0].combination,'Пара');assert.equal(kicker.current![1].combination,'Пара');
});
test('shared royal flush: all tie and share the pot',()=>{
 const r=calculateTable({board:['As','Ks','Qs','Js','Ts'],players:[['2h','3h'],['4d','5d'],['6c','7c']]});
 assert.deepEqual(r.leaders,[1,2,3]);assert.ok(r.current!.every(x=>x.combination==='Роял-флеш'));assert.ok(r.probabilities.every(x=>x.win===0&&x.tie===1&&x.equity===1/3));
});
test('preflop estimates are explicitly sampled, repeatable, no current winner',()=>{
 const input={board:[],players:[['Ah','Ad'],['Ks','Kd']]};
 const r=calculateTable(input);
 assert.equal(r.current,null);assert.deepEqual(r.leaders,[]);assert.equal(r.method,'sampled');assert.equal(r.runouts,2000);assert.ok(r.probabilities[0].win>.65);
 assert.deepEqual(calculateTable(input),r);
 assert.ok(Math.abs(r.probabilities.reduce((n,p)=>n+p.equity,0)-1)<1e-8);
});
test('invalid duplicate, incomplete, wrong stage and player count fail',()=>{
 for(const input of [
  {board:['As','3s','4h'],players:[['As','Kd'],['2d','5d']]},
  {board:['As'],players:[['Ah','Kd'],['2d','5d']]},
  {board:[],players:[['Ah',null],['2d','5d']]},
  {board:[],players:[['Ah','Kd']]},
  {board:[],players:[['Ah','ZZ'],['2d','5d']]}
 ])assert.throws(()=>calculateTable(input),CalculationError);
});
