{{clock-client.js}}
const shared=location.pathname==='/admin';
const client=clockClient((body,signal)=>clubFetch('/clock',{
 method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,eventId:id}),signal
}),(action,value,changed)=>{
 if(!active)return;
 if(action==='error'||action==='busy'){
  if(!tv){
   if(action==='error'&&value!==$('#syncStatus').textContent)toast(value);
   $('#syncStatus').textContent=value||'Отправка…';update()
  }
  return
 }
 clock=value;
 if(tv)return;
 const previous=$('#syncStatus').textContent;
 $('#syncStatus').textContent=dirty&&lastVersion&&lastVersion!==clock.version&&action!=='save'?'Таймер изменён · отмените черновик':'● Синхронизировано';
 if(changed){
  localStorage.setItem('clock:'+id,JSON.stringify(clock));
  if(!dirty||action==='save')sync();
  if(action==='save')toast('Настройки сохранены')
 }
 if(changed||previous!==$('#syncStatus').textContent)update()
});
const clockNow=()=>shared?client.now():Date.now();
function sendClock(action){
 const {phase,index}=resolve(clock);
 if(action==='reset'&&!confirm('Сбросить отсчёт до начала турнира?'))return;
 return client.send(action==='go'?(phase==='running'?'pause':'play'):action,
  action==='save'?{version:lastVersion,config}:{phase,index})
}
if(shared){
 setInterval(()=>{if(active&&id)client.send()},700);
 if(!tv){
  $('#remoteBar').hidden=false;
  $('#shareClock').hidden=!!window.serverDesktop;
  $('#shareClock').onclick=async()=>{
   const eventId=id;
   async function share(revoke=false){
    const res=await fetch('/share',{method:'POST',headers:{'X-Control':'{{CONTROL_KEY}}'},body:JSON.stringify({eventId,revoke})});
    if(!res.ok)throw Error();
    return res.json()
   }
   try{
    const {link}=await share();
    if(eventId!==id||!active)return;
    modal('Пульт · '+clock.config.title,'<p>Откройте ссылку на другом компьютере в той же сети. Любой, у кого она есть, сможет управлять этим таймером до отключения доступа или перезапуска сервера.</p><input readonly id="remoteURL" style="width:100%;margin:16px 0"><div class="row"><button id="copyRemote">Копировать ссылку</button><button id="revokeRemote">Отключить пульты</button></div>');
    $('#remoteURL').value=link;
    $('#copyRemote').onclick=async()=>{try{await navigator.clipboard.writeText(link);toast('Ссылка скопирована')}catch{$('#remoteURL').select()}};
    $('#revokeRemote').onclick=async()=>{try{await share(true);dlg.close();toast('Доступ отключён')}catch{toast('Не удалось отключить доступ')}}
   }catch{toast('Пульт недоступен. Проверьте подключение к сети клуба.')}
  }
 }
}
