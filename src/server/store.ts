import type { AttemptInput, AttemptResult } from '../core/academy.ts';
import type { ClubTransaction } from './club.ts';
export const DEV_USER='local-demo';
export type SavedAttempt={userId:string;input:AttemptInput;result:AttemptResult;createdAt:string};
export interface Store{
 club:ClubTransaction;
 localRecipient?(player:string):string|null;
 saveProfile?(id:string,nickname:string,name:string):Promise<void>;
 ensureUser(userId:string):Promise<void>;
 find(userId:string,id:string):Promise<SavedAttempt|undefined>;
 save(row:SavedAttempt):Promise<SavedAttempt>;
 history(userId:string):Promise<SavedAttempt[]>;
 close():Promise<void>;
}
export function fromRow(row:Record<string,unknown>):SavedAttempt{
 return {userId:String(row.user_id),input:{attemptId:String(row.attempt_id),scenarioId:String(row.scenario_id),version:Number(row.scenario_version),action:String(row.action)},result:JSON.parse(String(row.result_json)),createdAt:String(row.created_at)};
}
