import {randomUUID} from 'node:crypto';
import {ClubError} from '../core/club.ts';
import type {Query} from './club.ts';
type Input=Record<string,unknown>;
export function stages(input:unknown){
 if(!Array.isArray(input)||!input.length||input.length>100)throw new ClubError(400,'Допустимо от 1 до 100 этапов.');
 return input.map((r,i)=>{
  const valid=(n:unknown,min:number,max=9999999):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=min&&n<=max;
  if(!valid(r?.min,1,99))throw new ClubError(400,'Этап '+(i+1)+' должен длиться от 1 до 99 минут.');
  if(r.rest===true){
   if(!i||i===input.length-1||input[i-1].rest)throw new ClubError(400,'Ставьте перерыв между игровыми уровнями.');
   return {rest:true as const,min:r.min};
  }
  if(!valid(r.sb,1)||!valid(r.bb,r.sb)||!valid(r.ante,0))throw new ClubError(400,'Проверьте SB, BB и анте на этапе '+(i+1)+'. BB должен быть не меньше SB.');
  return {sb:r.sb,bb:r.bb,ante:r.ante,min:r.min};
 });
}
export async function listStructures(q:Query){
 return (await q('SELECT id,title,revision,stages FROM tournament_structures ORDER BY updated_at DESC,id')).map(r=>({
  id:String(r.id),title:String(r.title),revision:Number(r.revision),rows:stages(JSON.parse(String(r.stages)))
 }));
}
export async function saveStructure(q:Query,b:Input,user:string,stamp:string){
 const all=await listStructures(q);
 const current=all.find(s=>s.id===b.id);
 if(b.action!=='create'&&(!current||current.revision!==b.revision))throw new ClubError(409,'Шаблон изменился. Откройте его заново.');
 if(b.action==='delete'&&current)return q('DELETE FROM tournament_structures WHERE id=?',current.id);
 const title=typeof b.title==='string'?b.title.trim():'';
 if(!title||title.length>45)throw new ClubError(400,'Введите название до 45 символов.');
 if(all.some(s=>s.title.toLowerCase()===title.toLowerCase()&&(b.action==='create'||s.id!==b.id)))throw new ClubError(409,'Такое название уже есть.');
 const rows=JSON.stringify(stages(b.rows));
 if(b.action==='create')return q('INSERT INTO tournament_structures VALUES(?,?,?,1,?,?)',randomUUID(),title,rows,stamp,user);
 if(b.action==='edit'&&current)return q('UPDATE tournament_structures SET title=?,stages=?,revision=revision+1,updated_at=?,updated_by=? WHERE id=?',title,rows,stamp,user,current.id);
 throw new ClubError(400,'Неизвестное действие.');
}
