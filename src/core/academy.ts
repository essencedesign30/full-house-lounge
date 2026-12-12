import { readFileSync } from 'node:fs';
import { assertCards } from './poker.ts';
import { getLesson as riverLesson, gradeAttempt as riverGrade, type AttemptInput as RiverInput, type DecisionAssessment } from './learning.ts';

export const skillList=[
 {id:'foundation',label:'Комбинации'},
 {id:'table_control',label:'Позиции'},
 {id:'mathematics',label:'Математика'},
 {id:'game_reading',label:'Чтение игры'},
 {id:'strategy',label:'Стратегия'},
 {id:'pot_management',label:'Управление банком'}
] as const;
type SkillId=typeof skillList[number]['id'];
type LessonMeta={id:string;version:number;title:string;skills:SkillId[];difficulty:number;theory:string};
type Choice={id:string;label:string};
type Question={id:string;version:number;title:string;context:string;prompt:string;choices:Choice[];correct:string[];explanations:Record<string,string>;feedback?:Record<string,DecisionAssessment>;board?:string[];heroCards?:string[];opponentCards?:string[];heroPosition?:string;opponentPosition?:string};
type Pair={lesson:LessonMeta;demonstration:Question;practice:Question};
export type AttemptInput={attemptId:string;scenarioId:string;version:number;action:string};
const pairs=(JSON.parse(readFileSync(new URL('../content/academy-v1.json',import.meta.url),'utf8')) as Array<{lesson:LessonMeta;demonstration:Omit<Question,'version'>;practice:Omit<Question,'version'>}>).map(p=>({...p,demonstration:{...p.demonstration,version:p.lesson.version},practice:{...p.practice,version:p.lesson.version}}));
const river=riverLesson();
const riverMeta:LessonMeta={...river.lesson,skills:['mathematics'],difficulty:1};
const ids=new Set([river.demonstration.id,river.practice.id]);
const lessonIds=new Set([riverMeta.id]);
for(const p of pairs){
 if(!p.lesson.id||lessonIds.has(p.lesson.id)||!p.lesson.skills.length||!p.lesson.skills.every(x=>skillList.some(s=>s.id===x))||![1,2,3].includes(p.lesson.difficulty))throw new Error('Invalid lesson metadata');
 lessonIds.add(p.lesson.id);
 for(const q of [p.demonstration,p.practice]){
  if(!q.id||ids.has(q.id)||!q.title||!q.context||!q.prompt||q.choices.length<2||new Set(q.choices.map(x=>x.id)).size!==q.choices.length||q.correct.length===0||!q.correct.every(x=>q.choices.some(c=>c.id===x))||!q.choices.every(c=>q.explanations[c.id]))throw new Error('Invalid question: '+q.id);
  if(q.feedback&&!q.choices.every(c=>{const f=q.feedback![c.id];return f&&[f.title,f.upside,f.risk,f.context].every(t=>typeof t==='string'&&t.length>0);}))throw new Error('Invalid decision feedback: '+q.id);
  if(q.board){if(q.board.length<3||q.board.length>5||q.heroCards?.length!==2||q.opponentCards?.length!==2)throw new Error('Invalid table: '+q.id);assertCards([...q.board,...q.heroCards,...q.opponentCards]);}
  ids.add(q.id);
 }
}
function publicQuestion(q:Question,open:boolean){return {id:q.id,version:q.version,title:q.title,kind:'question' as const,context:q.context,prompt:q.prompt,choices:q.choices,board:q.board,heroCards:q.heroCards,heroPosition:q.heroPosition,opponentPosition:q.opponentPosition,...(open?{opponentCards:q.opponentCards,correct:q.correct,explanation:q.explanations[q.correct[0]]}:{})};}
const getPair=(id:string)=>pairs.find(p=>p.lesson.id===id);
const beginnerOrder=['position','board-reading','river-pot-odds','flush-draw','value-river','side-pots'];
export const catalog=[{...riverMeta,scenarioId:river.practice.id},...pairs.map(p=>({...p.lesson,scenarioId:p.practice.id}))].sort((a,b)=>beginnerOrder.indexOf(a.id)-beginnerOrder.indexOf(b.id));
export function getAcademyLesson(id:string=riverMeta.id){
 if(id===riverMeta.id)return {...river,lesson:riverMeta,kind:'river' as const};
 const p=getPair(id);if(!p)return undefined;
 return {lesson:p.lesson,kind:'question' as const,demonstration:publicQuestion(p.demonstration,true),practice:publicQuestion(p.practice,false)};
}
export function gradeAcademyAttempt(input:AttemptInput){
 const meta=catalog.find(p=>p.scenarioId===input.scenarioId);
 if(!meta||meta.version!==input.version)throw new Error('UNKNOWN_SCENARIO');
 if(meta.id===riverMeta.id){
  if(input.action!=='call'&&input.action!=='fold')throw new Error('ILLEGAL_ACTION');
  return {...riverGrade(input as RiverInput),lessonId:meta.id,kind:'river' as const,skills:meta.skills};
 }
 const q=getPair(meta.id)!.practice;
 if(!q.choices.some(c=>c.id===input.action))throw new Error('ILLEGAL_ACTION');
 const correct=q.correct.includes(input.action);
 const assessment=q.feedback?.[input.action];
 return {lessonId:meta.id,scenarioId:q.id,version:q.version,kind:'question' as const,action:input.action,actionLabel:q.choices.find(c=>c.id===input.action)!.label,grade:correct?'optimal' as const:assessment?'disputable' as const:'error' as const,explanation:q.explanations[input.action],correctLabels:q.choices.filter(c=>q.correct.includes(c.id)).map(c=>c.label),opponentCards:q.opponentCards,skills:meta.skills,assessment,note:assessment?'Оцениваем решение по условиям примера, а не по одному выигрышу или проигрышу.':'Ответ проверен по правилам игры и условиям учебной ситуации.'};
}
export type AttemptResult=ReturnType<typeof gradeAcademyAttempt> | ReturnType<typeof riverGrade>;
// Старые результаты сохраняются как были записаны. Для тех же версий игровых
// ситуаций при показе добавляем новый разбор рисков без изменения попытки в БД.
export function reviewSavedResult(input:AttemptInput,saved:AttemptResult):AttemptResult{
 if(!['river-practice','flush-practice','value-practice'].includes(input.scenarioId)||saved.assessment)return saved;
 try{return gradeAcademyAttempt(input);}catch{return saved;}
}
export function progressOf(rows:Array<{input:AttemptInput;result:AttemptResult;createdAt:string}>){
 rows=rows.map(r=>({...r,result:reviewSavedResult(r.input,r.result)}));
 const first=new Map<string,typeof rows[number]>();
 const latest=new Map<string,typeof rows[number]>();
 for(const row of rows){if(!latest.has(row.input.scenarioId))latest.set(row.input.scenarioId,row);first.set(row.input.scenarioId,row);}
 const lessons=catalog.map(l=>({id:l.id,scenarioId:l.scenarioId,completed:latest.has(l.scenarioId),lastGrade:latest.get(l.scenarioId)?.result.grade??null}));
 const skills=skillList.map(skill=>{
  const evidence=catalog.filter(l=>l.skills.includes(skill.id)&&first.has(l.scenarioId));
  const weight=(difficulty:number)=>[1,1.5,2][difficulty-1]; const sum=evidence.reduce((a,l)=>a+weight(l.difficulty),0);
  const score=sum?Math.round(evidence.reduce((a,l)=>{const grade=first.get(l.scenarioId)!.result.grade;return a+weight(l.difficulty)*(grade==='optimal'?1:grade==='disputable'?0.25:0);},0)/sum*100):null;
  return {...skill,evidenceCount:evidence.length,required:3,score:evidence.length>=3?score:null,status:evidence.length>=3?'confirmed':'insufficient'};
 });
 const history=rows.slice(0,20).map(r=>({lessonId:catalog.find(l=>l.scenarioId===r.input.scenarioId)?.id??null,scenarioId:r.input.scenarioId,grade:r.result.grade,action:r.input.action,createdAt:r.createdAt}));
 return {completed:rows.length>0,attemptCount:rows.length,completedCount:lessons.filter(l=>l.completed).length,totalLessons:catalog.length,lessons,skills,history,recommendedLessonId:lessons.find(l=>!l.completed)?.id??lessons.find(l=>l.lastGrade==='error')?.id??lessons.find(l=>l.lastGrade==='disputable')?.id??null,lastResult:rows[0]?.result??null,updatedAt:rows[0]?.createdAt??null};
}
