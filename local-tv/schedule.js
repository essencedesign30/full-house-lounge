// The standalone file keeps its sandbox. Only the loopback preview shares the club API.
const connected=location.pathname==='/admin'&&(location.protocol==='http:'||window.serverDesktop===true);
const tomorrow=()=>new Date(Date.now()+28*3600000).toISOString().slice(0,10);
if(connected){
 window.clubProfiles=[];
 $('#chips').readOnly=true;$('#chips').title='Сумма по явке и дополнительным фишкам';
 data.events=[];showAll=true;
 $('#day').value=tomorrow();
 const link=document.createElement('a');
 link.href='/';link.target='_blank';link.rel='noopener';link.textContent='Мини-апп ↗';
 link.style.cssText='color:#f6d590;white-space:nowrap';
 $('header b').after(link);
 let busy=false;
 function convert(t){
  const time=new Date(Date.parse(t.startsAt)+4*3600000).toISOString();
  const m=['classic','mystery-bounty','ghost-seat'].indexOf(t.rules.coverId);
  return {raw:t,id:t.id,revision:t.revision,n:t.rules.name,m:Math.max(0,m),fee:t.announcement?.entryRub??0,
   day:time.slice(0,10),hour:time.slice(11,16),level:Number(t.rules.id==='turbo'),
   used:t.capacity-t.available,cap:t.capacity,s:t.open?0:(t.rules.registration||1)};
 }
 async function requestClub(path='',body){
  const res=await clubFetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
  const result=await res.json();
  if(!res.ok)throw Error(result.message||'Нет доступа к расписанию');
  window.clubProfiles=result.profiles||[];window.updateStructures?.(result.structures||[]);
  for(const t of result.events)if(t.chips!=null&&!t.finishedAt)timerBridge.setChips(t.id,t.chips);
  return result.events.filter(t=>t.rules.kind==='Турнир').map(convert);
 }
 function apply(events){
  window.clubEvents=events;data.events=events.filter(e=>!e.raw.finishedAt);paint();
 }
 const paintBase=paint;
 paint=function(){
  paintBase();
  $('#rows').querySelectorAll('tr').forEach((tr,i)=>{
   const e=data.events[i];if(!e)return;
   tr.cells[1].innerHTML='<button class="openCard">'+esc(e.n)+'</button>';
   tr.cells[1].firstChild.onclick=()=>openCard(e.id);
   tr.onclick=ev=>{if(!ev.target.closest('button'))openCard(e.id)};
  });
  const events=data.events;
  const stats=$('.stats').children;
  stats[0].lastElementChild.innerHTML='В расписании<br><b>'+events.length+'</b>';
  stats[1].querySelector('em')?.remove();
  stats[2].lastElementChild.innerHTML='Свободных мест<br><b>'+events.reduce((a,e)=>a+e.cap-e.used,0)+'</b>';
  stats[3].lastElementChild.innerHTML='Открыта запись<br><b>'+events.filter(e=>!e.s&&e.used<e.cap).length+'</b>';
 }
 async function refreshList(){
  if(location.hash==='#players'||window.cardActive||busy||edit>=0||dlg.open||!$('#desk').hidden)return;
  busy=true;
  try{
   const events=await requestClub();
   if(!saving&&edit<0&&!dlg.open&&$('#desk').hidden&&JSON.stringify(window.clubEvents)!==JSON.stringify(events))apply(events);
  }catch(e){toast(e.message)}finally{busy=false}
 }
 let saving=false;
 async function publish(e,action){
  if(saving)return;
  saving=true;busy=true;$('#submitBtn').disabled=true;
  try{
   const events=await requestClub(action==='archive'?'/archive':'/event',{
    ...(action==='create'?window.structureFields?.():{}),desktop:true,action,id:e.id,revision:e.revision,name:e.n,capacity:e.cap,entryRub:e.fee,registration:e.s,
    startsAt:new Date(e.day+'T'+e.hour+':00+04:00').toISOString(),templateId:e.level?'turbo':'classic',
    coverId:['classic','mystery-bounty','ghost-seat'][e.m]||(e.level?'turbo':'classic')
   });
   dlg.close();
   if(action==='archive'){window.stopDeletedTV?.(e.id);localStorage.removeItem('clock:'+e.id)}
   else if(action==='edit'){
    const saved=JSON.parse(localStorage.getItem('clock:'+e.id)||'null');
    if(saved){saved.config.title=e.n;saved.version=crypto.randomUUID();localStorage.setItem('clock:'+e.id,JSON.stringify(saved))}
   }
   resetForm();apply(events);
   localStorage.setItem('fhl-schedule',crypto.randomUUID());
   toast(action==='archive'?'Турнир убран из расписания':'Сохранено в расписании мини-аппа');
  }catch(error){dlg.close();toast(error.message)}
  finally{busy=saving=false;$('#submitBtn').disabled=false}
 }
 f.onsubmit=event=>{
  event.preventDefault();
  const existing=data.events[edit];
  if(edit>=0&&!existing)return;
  publish({...draft(),id:existing?.id??crypto.randomUUID(),revision:existing?.revision},existing?'edit':'create')
 };
 switchState=i=>{const e=data.events[i];publish({...e,s:e.s?0:1},'edit')};
 removeEvent=i=>{if(confirm('Убрать турнир из расписания мини-аппа?'))publish(data.events[i],'archive')};
 window.clubDesk={requestClub,apply,refreshList};
 apply([]);
 refreshList().then(()=>{if(location.hash==='#timer')openTimer();else if(location.hash==='#players')showPlayers();else window.restoreCard?.()});
 setInterval(refreshList,4000);
 setInterval(()=>{if(!$('#desk').hidden&&!location.hash.startsWith('#tv-')&&!document.hidden)requestClub().catch(()=>{})},3500);
}
