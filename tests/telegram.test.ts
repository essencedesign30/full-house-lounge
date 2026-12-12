import {test} from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import {installTelegram} from '../src/server/telegram.ts';

test('Telegram verifies its callback and returns one Mini App button for a private start',async t=>{
 const app=Fastify();
 t.after(()=>app.close());
 let url='',secret='';
 const origin='https://club.example';
 const register=installTelegram(app,origin,'test',async (input,init)=>{
  const method=String(input).split('/').pop();
  if(method==='getMe')return Response.json({ok:true,result:{is_bot:true,username:'fullhouse30_bot'}});
  if(method==='getWebhookInfo')return Response.json({ok:true,result:{url}});
  assert.equal(method,'setWebhook');
  const b=JSON.parse(String(init?.body));
  assert.equal(b.drop_pending_updates,false);
  url=b.url;secret=b.secret_token;
  return Response.json({ok:true,result:true});
 });
 assert.equal(await register(),'ready');
 assert.equal(url,origin+'/api/telegram/webhook');
 const post=(text:string,id:number,key=secret,type='private')=>app.inject({method:'POST',
  url:'/api/telegram/webhook',headers:{'x-telegram-bot-api-secret-token':key},
  payload:{update_id:id,message:{text,chat:{type,id:123}}}});
 assert.equal((await post('/start',1,'invalid')).statusCode,403);
 for(const [idx,text] of ['/start','/start referral','/start@fullhouse30_bot'].entries()){
  const body=(await post(text,idx)).json();
  assert.equal(body.method,'sendMessage');
  assert.equal(body.chat_id,123);
  assert.equal(body.reply_markup.inline_keyboard[0][0].web_app.url,origin+'/');
  assert.deepEqual((await post(text,idx)).json(),{ok:true});
 }
 assert.deepEqual((await post('/start',7,secret,'group')).json(),{ok:true});
 assert.deepEqual((await post('/starter',8)).json(),{ok:true});
 url='https://other.example/endpoint';
 assert.equal(await register(),'another-webhook');
});
