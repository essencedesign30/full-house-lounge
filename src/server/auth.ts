import { createHmac,timingSafeEqual } from 'node:crypto';
import { DEV_USER } from './store.ts';
const signature=(key:Buffer|string,data:string)=>createHmac('sha256',key).update(data).digest();
function equalHex(expected:Buffer,received:string){return /^[a-f0-9]{64}$/i.test(received)&&timingSafeEqual(expected,Buffer.from(received,'hex'));}
export function verifyTelegramInitData(raw:string,botToken:string,now=Math.floor(Date.now()/1000)){
 if(typeof raw!=='string'||raw.length===0||raw.length>8192||!botToken)throw new Error('INVALID_INIT_DATA');
 const params=new URLSearchParams(raw),fields=new Map<string,string>();
 for(const [key,value] of params){
  if(!/^[a-z][a-z0-9_]*$/.test(key)||fields.has(key)||/[\r\n]/.test(value))throw new Error('INVALID_INIT_DATA');
  fields.set(key,value);
 }
 const hash=fields.get('hash')??'';
 fields.delete('hash');
 const check=[...fields].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
 const key=signature('WebAppData',botToken);
 if(!equalHex(signature(key,check),hash))throw new Error('INVALID_SIGNATURE');
 const date=fields.get('auth_date')??'';
 if(!/^\d{1,12}$/.test(date))throw new Error('INVALID_AUTH_DATE');
 const authDate=Number(date);
 if(authDate>now+30||now-authDate>300)throw new Error('EXPIRED_INIT_DATA');
 let user:unknown;
 try{user=JSON.parse(fields.get('user')??'');}catch{throw new Error('INVALID_USER');}
 if(!user||typeof user!=='object'||!('id' in user)||typeof user.id!=='number'||!Number.isSafeInteger(user.id)||user.id<=0)throw new Error('INVALID_USER');
 const profile=user as Record<string,unknown>;
 const clean=(v:unknown)=>typeof v==='string'?Array.from(v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim()).slice(0,32).join(''):'';
 const nickname=clean(profile.username)||clean(profile.first_name)||'игрок';
 const photo=typeof profile.photo_url==='string'&&/^https:\/\/(?:[a-z0-9-]+\.)*(?:t\.me|telegram\.org)\//i.test(profile.photo_url)?profile.photo_url:null;
 return {userId:'tg:'+user.id,authDate,nickname,photo};
}
export type AuthConfig={mode:'dev';demoManager?:boolean}|{mode:'telegram';botToken:string;sessionSecret:string;signatureTelegramId?:string;developerTelegramIds?:string[]};
export function createAuth(config:AuthConfig){
 if(config.mode==='telegram'&&(!config.botToken||Buffer.byteLength(config.sessionSecret)<32))throw new Error('Telegram mode requires bot token and session secret (32+ bytes).');
 const mode=config.mode==='dev'?'local-development':'telegram';
 return {
  mode,
  demoManager:config.mode==='dev'&&config.demoManager===true,
  login(raw:string,now=Math.floor(Date.now()/1000)){
   if(config.mode!=='telegram')throw new Error('AUTH_DISABLED');
   const {userId,nickname,photo}=verifyTelegramInitData(raw,config.botToken,now);
   const exp=now+1800, encoded=Buffer.from(JSON.stringify({sub:userId,exp,aud:'fhl'})).toString('base64url');
   const signatureFrame=userId==='tg:'+config.signatureTelegramId;
   const developers=[...new Set(config.developerTelegramIds??[])];
   const essenceId=config.signatureTelegramId||developers[0];
   const saturnaliaId=developers.find(id=>id!==essenceId);
   const developerFrameVariant=userId==='tg:'+essenceId?'essence':userId==='tg:'+saturnaliaId?'saturnalia':undefined;
   return {userId,player:{nickname,photo,...(signatureFrame?{signatureFrame:true}:{}),...(developerFrameVariant?{developerFrame:true,developerFrameVariant}:{}),key:signature(config.sessionSecret,'profile:'+userId).toString('hex').slice(0,32)},token:encoded+'.'+signature(config.sessionSecret,encoded).toString('hex'),expiresAt:exp};
  },
  identify(authorization?:string,now=Math.floor(Date.now()/1000)){
   if(config.mode==='dev')return DEV_USER;
   if(typeof authorization!=='string'||!authorization.startsWith('Bearer ')||authorization.length>1024)return null;
   const token=authorization.slice(7),parts=token.split('.');
   if(parts.length!==2||!equalHex(signature(config.sessionSecret,parts[0]),parts[1]))return null;
   try{
    const p=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));
    if(p.aud!=='fhl'||typeof p.sub!=='string'||!/^tg:[1-9]\d{0,15}$/.test(p.sub)||!Number.isSafeInteger(p.exp)||p.exp<=now||p.exp>now+1800)return null;
    return p.sub as string;
   }catch{return null;}
  }
 };
}
export type Auth=ReturnType<typeof createAuth>;
export function authFromEnv(){
 const mode=process.env.FHL_AUTH_MODE??'dev';
 if(mode==='dev'){if(process.env.NODE_ENV==='production')throw new Error('Production cannot use dev authentication');return createAuth({mode:'dev',demoManager:process.argv.includes('--demo-manager')});}
 if(mode!=='telegram')throw new Error('Unknown FHL_AUTH_MODE');
 return createAuth({mode:'telegram',botToken:process.env.TELEGRAM_BOT_TOKEN??'',sessionSecret:process.env.SESSION_SECRET??'',signatureTelegramId:process.env.FHL_ESSENCE_TELEGRAM_ID,developerTelegramIds:(process.env.FHL_DEVELOPER_TELEGRAM_IDS??'').split(',').map(s=>s.trim()).filter(s=>/^[1-9]\d{0,15}$/.test(s))});
}
