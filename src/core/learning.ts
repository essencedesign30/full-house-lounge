import { readFileSync } from 'node:fs';
import { assertCards, bestHand, compareHands, handName, potMath, legalActions, evaluateCall, type RiverState, type Action } from './poker.ts';
type Scenario = RiverState & {
 id:string;version:number;title:string;board:string[];heroCards:string[];opponentCards:string[];heroPosition:string;opponentPosition:string;history:string[];
 model:{bluffs:number;total:number;description:string}
};
type Content={lesson:{id:string;version:number;title:string;skill:string;subtitle:string;theory:string};demonstration:Scenario;practice:Scenario};
const content:Content=JSON.parse(readFileSync(new URL('../content/river-v1.json',import.meta.url),'utf8'));
for(const s of [content.demonstration,content.practice]){
  if(!s.id||!Number.isSafeInteger(s.version)||s.version<1||s.board.length!==5||s.heroCards.length!==2||s.opponentCards.length!==2||!s.title||!s.model.description||!s.history.length) throw new Error('Invalid content');
  assertCards([...s.board,...s.heroCards,...s.opponentCards]);
  evaluateCall(s,s.model);
  if(compareHands(bestHand([...s.board,...s.heroCards]),bestHand([...s.board,...s.opponentCards]))>=0) throw new Error('Expected illustrative value hand to beat hero');
}
if(content.demonstration.id===content.practice.id) throw new Error('Distinct practice required');
function publicScenario(s:Scenario){
 return {id:s.id,version:s.version,title:s.title,board:s.board,heroCards:s.heroCards,heroPosition:s.heroPosition,opponentPosition:s.opponentPosition,heroStack:s.heroStack,history:s.history,potBefore:s.potBefore,opponentBet:s.opponentBet,model:s.model,math:potMath(s),legalActions:legalActions(s)};
}
function showdown(s:Scenario){return {opponentCards:s.opponentCards,heroHand:handName(bestHand([...s.board,...s.heroCards])),opponentHand:handName(bestHand([...s.board,...s.opponentCards]))};}
export function getLesson(){
 const s=content.demonstration, ev=evaluateCall(s,s.model);
 return {lesson:content.lesson,demonstration:{...publicScenario(s),...showdown(s),analysis:ev,explanation:'При таком предположении уравнять ставку выгодно в среднем, хотя именно эту раздачу мы проиграли. Хорошее решение не всегда приводит к победе.'},practice:publicScenario(content.practice)};
}
export type AttemptInput={attemptId:string;scenarioId:string;version:number;action:Action};
export type DecisionAssessment={title:string;upside:string;risk:string;context:string};
export type AttemptResult=ReturnType<typeof gradeAttempt>;
export function gradeAttempt(input:AttemptInput){
 const s=content.practice;
 if(input.scenarioId!==s.id||input.version!==s.version) throw new Error('UNKNOWN_SCENARIO');
 if(!legalActions(s).includes(input.action)) throw new Error('ILLEGAL_ACTION');
 const analysis=evaluateCall(s,s.model), correct=analysis.best.includes(input.action);
 const assessment:DecisionAssessment=correct?{
  title:'Предпочтительный вариант в примере',upside:'Ты сохраняешь оставшиеся 9 000 фишек и можешь продолжить турнир.',risk:'Если соперник блефовал, ты упустишь возможность выиграть уже собранный банк.',context:'В спортивном покере ценность фишек и риска зависит от размера стека, стадии турнира и информации о сопернике. Здесь мы проверяем именно заданную математическую модель.'
 }:{
  title:'Вариант с повышенным риском',upside:'Если соперник блефует, уравнять ставку может оказаться успешным: в учебной модели это 1 из 5 вариантов.',risk:'В остальных 4 из 5 вариантов соперник сильнее. Ты рискуешь всеми оставшимися 9 000 фишек. По модели шанс выиграть 20%, а для безубыточного колла нужно 25%.',context:'Это не ошибка правил. В реальной игре возможные руки соперника и турнирная ситуация могут отличаться от модели. Учитывай стек, стадию турнира и качество своей информации, а не только результат одной раздачи.'
 };
 return {scenarioId:s.id,version:s.version,action:input.action,grade:correct?'optimal' as const:'disputable' as const,analysis,...showdown(s),assessment,
 explanation:correct?'По заданным условиям предпочтительно сбросить карты: шанс победить ниже цены ответа на ставку.':'Уравнять ставку можно, но в этой модели это решение несёт повышенный риск и приносит меньше фишек в среднем, чем сброс карт.',
 note:'Оценка основана на условиях учебной модели. Выигрыш или проигрыш одной раздачи сам по себе не доказывает качество решения.'};
}
