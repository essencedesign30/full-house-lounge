import {clubApi} from './club.ts';
import type {Store} from './store.ts';

// LAN callers supply the event through their grant, never through the request body.
export function mobileApi(store:Store,user:string,local:boolean,eventId:string,body:Record<string,unknown>){
 const {section,action,id,revision,name,table,seat,count,size,other,token,confirmed,rebuy,reentries,addon,out,winner,version,index,phase}=body||{};
 const run=(path:string,data:Record<string,unknown>)=>clubApi(store,user,local,path?'POST':'GET',
  '/api/club/manage'+path,{...data,eventId},Date.now,!local,eventId);
 switch(section){
  case 'roster':return run('',{});
  case 'guest':return run('/guest',{name,revision});
  case 'booking':return run('/booking',{id,revision,action});
  case 'seat':return run('/seat',{id,revision,rebuy,reentries,addon,out,winner});
  case 'seating':return run('/seating',{id,revision,action,table,seat,count,size,other,token,confirmed});
  case 'clock':
   if(['read','play','pause','next','back','reset'].includes(String(action)))return run('/clock',{action,version,index,phase});
 }
 return {status:403,body:{message:'Действие недоступно.'}};
}
