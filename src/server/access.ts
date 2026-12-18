import {randomUUID} from 'node:crypto';
import {ClubError} from '../core/club.ts';
import {DEV_USER} from './store.ts';
import type {Query} from './club.ts';

export async function accessPanel(q:Query,actor:string,demo:boolean,change:Record<string,unknown>|null,stamp:string){
 const eligible=(id:string)=>/^tg:[1-9]\d{0,15}$/.test(id)||demo&&[DEV_USER,'pilot:vera','pilot:roman'].includes(id);
 if(change){
  const {id,role,revision}=change;
  if(typeof id!=='string'||!eligible(id)||id===actor||typeof role!=='string'||!['player','manager','administrator'].includes(role))
   throw new ClubError(400,'Недопустимый аккаунт или роль.');
  const [user]=await q('SELECT role,role_revision FROM users WHERE id=?',id);
  if(!user||user.role==='owner')throw new ClubError(403,'Этот аккаунт защищён.');
  if(user.role_revision!==revision||role===user.role)throw new ClubError(409,'Роль уже менялась. Обновите список.');
  await q('UPDATE users SET role=?,role_revision=role_revision+1 WHERE id=?',role,id);
  await q('INSERT INTO club_access_log VALUES(?,?,?,?,?,?)',randomUUID(),actor,id,String(user.role),role,stamp);
 }
 const rows=await q('SELECT u.id,u.role,u.role_revision,p.display_name,p.nickname FROM users u LEFT JOIN local_profiles p ON p.user_id=u.id ORDER BY u.id');
 const accounts=rows.filter(r=>eligible(String(r.id))).map(r=>{
  const id=String(r.id),role=demo&&id===actor?'owner':r.role;
  const name=String(r.display_name||r.nickname||(id===DEV_USER?'essence':id==='pilot:vera'?'Вера':id==='pilot:roman'?'Роман':'Игрок'));
  return {id,name,nickname:r.nickname,role,revision:r.role_revision,locked:id===actor||role==='owner',self:id===actor};
 });
 const history=await q('SELECT actor,account,previous_role,next_role,changed_at FROM club_access_log ORDER BY changed_at DESC LIMIT 50');
 return {status:200,body:{accounts,history,demo}};
}
