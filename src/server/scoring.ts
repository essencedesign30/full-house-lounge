import {ClubError} from '../core/club.ts';
import type {Query} from './club.ts';

export type Formula={base:number;beaten:number;knockout:number;bonuses:number[]};
const initial:Formula={base:10,beaten:1,knockout:2,bonuses:[30,20,10]};
// Existing tournaments predate configurable rules. They must not inherit later club edits.
export const legacyScoring={formula:initial,revision:0};
export function validateFormula(value:unknown):Formula{
 const f=value as Formula;
 const valid=(n:number)=>Number.isFinite(n)&&n>=0&&n<=100000&&Math.round(n*100)/100===n;
 if(!f||!Array.isArray(f.bonuses)||f.bonuses.length>200||![f.base,f.beaten,f.knockout,...f.bonuses].every(valid))
  throw new ClubError(400,'Укажите от 0 до 100 000 очков с точностью до сотых. Допустимо до 200 мест.');
 return {base:f.base,beaten:f.beaten,knockout:f.knockout,bonuses:f.bonuses};
}
export function score100(f:Formula,total:number,place:number|null,knockouts:number){
 if(place===null)return null;
 const cents=(n:number)=>Math.round(n*100);
 const value=cents(f.base)+(total-place)*cents(f.beaten)+knockouts*cents(f.knockout)+cents(f.bonuses[place-1]??0);
 if(!Number.isSafeInteger(value)||value<0||value>1_000_000_000)throw new ClubError(400,'Расчёт превышает предел в 10 000 000 очков. Уменьшите коэффициенты.');
 return value;
}
export async function scoringRules(q:Query){
 const rules=new Map<string,{formula:Formula;revision:number}>();
 rules.set('club',{formula:initial,revision:0});
 for(const r of await q('SELECT * FROM scoring_rules'))rules.set(String(r.scope),{formula:JSON.parse(String(r.formula)),revision:Number(r.revision)});
 return rules;
}
export async function saveRules(q:Query,scope:string,formula:Formula){
 await q('INSERT INTO scoring_rules(scope,formula) VALUES(?,?) ON CONFLICT(scope) DO UPDATE SET formula=excluded.formula,revision=scoring_rules.revision+1',scope,JSON.stringify(formula));
}
export async function recalculate(q:Query,eventId:string,formula:Formula,stamp:string,revisions:unknown){
 const rows=await q("SELECT r.id,r.revision,s.place,s.knockouts FROM pilot_registrations r LEFT JOIN pilot_results s ON s.registration_id=r.id WHERE r.event_id=? AND r.attended=1 AND r.status='confirmed'",eventId);
 if(!revisions||typeof revisions!=='object'||rows.some(r=>(revisions as Record<string,unknown>)[String(r.id)]!==r.revision))
  throw new ClubError(409,'Результаты изменились. Обновите таблицу перед пересчётом.');
 for(const r of rows){
  const value=score100(formula,rows.length,r.place==null?null:Number(r.place),Number(r.knockouts??0));
  if(value===null)continue;
  await q('UPDATE pilot_results SET points100=?,updated_at=? WHERE registration_id=?',value,stamp,String(r.id));
  await q('UPDATE pilot_registrations SET revision=revision+1,updated_at=? WHERE id=?',stamp,String(r.id));
 }
}
