import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

const route='/api/telegram/webhook';
const botName='fullhouse30_bot';
type Update={update_id?:number;message?:{text?:string;chat?:{id:number;type:string};from?:{is_bot?:boolean}}};

export function installTelegram(app:FastifyInstance,origin:string,token:string,request=fetch){
 const secret=createHmac('sha256',token).update('fhl-webhook-v1:'+origin).digest('hex');
 const url=origin+route;
 const seen=new Map<number,number>();
 app.post(route,{bodyLimit:1024*1024},async(req,res)=>{
  const header=req.headers['x-telegram-bot-api-secret-token'];
  if(typeof header!=='string'||Buffer.byteLength(header)!==secret.length||
     !timingSafeEqual(Buffer.from(header),Buffer.from(secret)))return res.code(403).send({ok:false});
  const update=req.body as Update|null;
  const msg=update?.message, id=update?.update_id;
  if(typeof id!=='number'||!Number.isSafeInteger(id)||msg?.chat?.type!=='private'||
     !Number.isSafeInteger(msg.chat.id)||msg.chat.id<=0||msg.from?.is_bot||
     typeof msg.text!=='string'||!/^\/start(?:@fullhouse30_bot)?(?:\s|$)/i.test(msg.text))return {ok:true};
  const now=Date.now();
  if((seen.get(id)??0)>now)return {ok:true};
  if(seen.size>=4096)seen.delete(seen.keys().next().value!);
  seen.set(id,now+3600000);
  // Telegram executes this method as part of the webhook response.
  return {method:'sendMessage',chat_id:msg.chat.id,
   text:'Добро пожаловать в Full House Lounge! ♠️\n\nЗдесь ты найдёшь расписание турниров, покерную Академию и свой профиль.\n\nСейчас запись на турниры тестовая.',
   reply_markup:{inline_keyboard:[[{text:'Открыть Full House',web_app:{url:origin+'/'}}]]}};
 });
 async function api(method:string,body:object={}){
  const response=await request('https://api.telegram.org/bot'+token+'/'+method,{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
   redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Telegram request failed');
  const json=await response.json();
  if(!json.ok)throw Error('Telegram rejected request');
  return json.result;
 }
 return async()=>{
  const me=await api('getMe');
  if(!me.is_bot||me.username?.toLowerCase()!==botName)return 'unexpected-bot';
  const info=await api('getWebhookInfo');
  if(info.url!==''&&info.url!==url)return 'another-webhook';
  const types=Array.isArray(info.allowed_updates)&&info.allowed_updates.length
   ?Array.from(new Set([...info.allowed_updates,'message'])):[];
  await api('setWebhook',{url,secret_token:secret,allowed_updates:types,drop_pending_updates:false});
  if((await api('getWebhookInfo')).url!==url)throw Error('Webhook not confirmed');
  return 'ready';
 };
}
