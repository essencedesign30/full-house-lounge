import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog, getAcademyLesson, gradeAcademyAttempt, progressOf, type AttemptInput, type AttemptResult } from '../src/core/academy.ts';
import { bestHand, compareHands } from '../src/core/poker.ts';
import { randomUUID } from 'node:crypto';
const answer:Record<string,string>={'river-pot-odds':'fold','position':'opponent','flush-draw':'fold','board-reading':'two-pair','value-river':'check','side-pots':'correct-split'};
test('six distinct versioned lesson pairs, closed practice answer, legal grade and explanation',()=>{
 assert.equal(catalog.length,6);const ids=new Set<string>();
 for(const meta of catalog){
  const l=getAcademyLesson(meta.id)!;
  assert.equal(l.lesson.version,1);assert.notEqual(l.demonstration.id,l.practice.id);
  for(const s of [l.demonstration,l.practice]){assert.ok(!ids.has(s.id));ids.add(s.id);}
  for(const key of ['opponentCards','correct','analysis','explanation','correctLabels','feedback','assessment'])assert.ok(!(key in l.practice));
  const choices='legalActions' in l.practice?l.practice.legalActions:l.practice.choices.map(c=>c.id);
  for(const action of choices){
   const r=gradeAcademyAttempt({attemptId:randomUUID(),scenarioId:l.practice.id,version:1,action});
   const strategic=['river-pot-odds','flush-draw','value-river'].includes(meta.id); assert.equal(r.grade,action===answer[meta.id]?'optimal':strategic?'disputable':'error'); if(strategic)assert.ok(r.assessment?.risk&&r.assessment.upside&&r.assessment.context);assert.ok(r.explanation.length>10);
  }
  assert.throws(()=>gradeAcademyAttempt({attemptId:randomUUID(),scenarioId:l.practice.id,version:2,action:answer[meta.id]}),/UNKNOWN_SCENARIO/);
  assert.throws(()=>gradeAcademyAttempt({attemptId:randomUUID(),scenarioId:l.practice.id,version:1,action:'invalid'}),/ILLEGAL_ACTION/);
 }
 assert.equal(ids.size,12);
});
test('open flush example exactly nine winning river cards with known hands',()=>{
 const l=getAcademyLesson('flush-draw')!;
 assert.equal(l.kind,'question');
 if(l.kind!=='question')return;
 const d=l.demonstration, board=d.board!,hero=d.heroCards!,opponent=d.opponentCards!;
 const known=new Set([...board,...hero,...opponent]);let wins=0,losses=0,ties=0;
 for(const r of '23456789TJQKA')for(const s of 'shdc'){
  const c=r+s;if(known.has(c))continue;
  const diff=compareHands(bestHand([...board,c,...hero]),bestHand([...board,c,...opponent]));
  if(diff>0)wins++;else if(diff<0)losses++;else ties++;
 }
 assert.deepEqual({wins,losses,ties},{wins:9,losses:35,ties:0});
});
test('profile uses distinct scenario evidence, never rewards repetitions, all six insufficient at this volume',()=>{
 let counter=0;
 const row=(id:string,action:string)=>{
  const meta=catalog.find(l=>l.id===id)!;
  const input:AttemptInput={attemptId:randomUUID(),scenarioId:meta.scenarioId,version:meta.version,action};
  return {input,result:gradeAcademyAttempt(input),createdAt:new Date(++counter*1000).toISOString()};
 };
 const first=row('river-pot-odds','call'),retry=row('river-pot-odds','fold');
 let p=progressOf([retry,first]);
 assert.equal(p.attemptCount,2);assert.equal(p.completedCount,1);assert.equal(p.skills.find(s=>s.id==='mathematics')?.evidenceCount,1);
 assert.equal(p.skills.find(s=>s.id==='mathematics')?.score,null);
 p=progressOf([...catalog.filter(l=>l.id!=='river-pot-odds').map(l=>row(l.id,answer[l.id])),retry,first]);
 assert.equal(p.completedCount,6);assert.equal(p.skills.length,6);assert.ok(p.skills.every(s=>s.status==='insufficient'&&s.score===null));
});
test('flush risk is not a rules error; previously saved attempt gets the new feedback without mutation',()=>{
 const input={attemptId:randomUUID(),scenarioId:'flush-practice',version:1,action:'call'};
 const reviewed=gradeAcademyAttempt(input);
 assert.equal(reviewed.grade,'disputable');assert.match(reviewed.assessment!.upside,/9 из 46/);assert.match(reviewed.assessment!.risk,/25%/);assert.match(reviewed.assessment!.context,/спортивном покере/);
 const legacy={...reviewed,grade:'error',assessment:undefined} as AttemptResult;
 const progress=progressOf([{input,result:legacy,createdAt:new Date().toISOString()}]);
 assert.equal(progress.lastResult?.grade,'disputable');assert.equal(progress.history[0].grade,'disputable');assert.ok(progress.lastResult?.assessment?.risk);assert.equal(legacy.grade,'error');
 const wrongPosition=gradeAcademyAttempt({...input,scenarioId:'position-practice',action:'hero'});assert.equal(wrongPosition.grade,'error');assert.equal(wrongPosition.assessment,undefined);
});
