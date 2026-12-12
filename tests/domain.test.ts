import test from 'node:test';
import assert from 'node:assert/strict';
import { rankFive,bestHand,compareHands,potMath,legalActions,evaluateCall } from '../src/core/poker.ts';
import { getLesson,gradeAttempt } from '../src/core/learning.ts';
const state={potBefore:12000,opponentBet:6000,heroStack:6000,opponentAllIn:true};
test('pot odds: 12k + 6k + 6k = 24k, 25%',()=>{
 assert.deepEqual(potMath(state),{currentPot:18000,callCost:6000,finalPot:24000,requiredEquity:.25});
 assert.deepEqual(legalActions(state),['fold','call']);
 assert.throws(()=>legalActions({...state,heroStack:10000}));
});
test('expected value is based on assumptions, not showdown',()=>{
 assert.equal(evaluateCall(state,{bluffs:3,total:8}).callEV,3000);
 assert.deepEqual(evaluateCall(state,{bluffs:3,total:8}).best,['call']);
 assert.deepEqual(evaluateCall(state,{bluffs:1,total:4}).best,['fold','call']);
 assert.throws(()=>evaluateCall(state,{bluffs:5,total:4}));
});
test('ace-low straight, kicker, royal flush and tie',()=>{
 assert.deepEqual(rankFive(['As','2h','3d','4c','5s']),[4,5]);
 assert.equal(compareHands(rankFive(['As','Ah','Kd','Qc','2s']),rankFive(['Ad','Ac','Jd','Qc','2h'])),1);
 assert.deepEqual(bestHand(['As','Ks','Qs','Js','Ts','2h','3c']),[8,14]);
 assert.equal(compareHands(bestHand(['As','Ks','Qs','Js','Ts','2h','3c']),bestHand(['As','Ks','Qs','Js','Ts','4h','5c'])),0);
 assert.throws(()=>bestHand(['As','As','Qs','Js','Ts','2h','3c']));
});
test('all nine hand classes',()=>{
 const cases=[['As','Kd','Qh','7c','2s'],['As','Ah','Qd','7c','2s'],['As','Ah','Qd','Qc','2s'],['As','Ah','Ad','7c','2s'],['9s','8h','7d','6c','5s'],['As','Ks','9s','7s','2s'],['As','Ah','Ad','7c','7s'],['As','Ah','Ad','Ac','2s'],['9s','8s','7s','6s','5s']];
 cases.forEach((cards,i)=>assert.equal(rankFive(cards)[0],i));
});
test('private practice does not return answer or cards; new scenario is distinct',()=>{
 const {practice,demonstration}=getLesson();
 assert.notEqual(practice.id,demonstration.id);
 for(const key of ['opponentCards','analysis','grade','best','explanation']) assert.ok(!(key in practice));
 assert.deepEqual(demonstration.opponentCards,['Kd','Js']);
 assert.equal(demonstration.heroHand,'Пара');assert.equal(demonstration.opponentHand,'Две пары');
});
test('independent practice: fold preferred, call risky, EV -1800',()=>{
 const s=getLesson().practice;
 const input={scenarioId:s.id,version:s.version,attemptId:'ac1'};
 const fold=gradeAttempt({...input,action:'fold'}),call=gradeAttempt({...input,action:'call'});
 assert.equal(fold.grade,'optimal');assert.equal(call.grade,'disputable');assert.ok(call.assessment.risk.length>0);
 assert.equal(call.analysis.callEV,-1800);assert.equal(call.analysis.requiredEquity,.25);
 assert.equal(call.analysis.equity,.2);assert.equal(call.opponentHand,'Две пары');
 assert.throws(()=>gradeAttempt({...input,version:2,action:'fold'}),/UNKNOWN_SCENARIO/);
});
