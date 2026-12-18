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
  $('#shareClock').onclick=()=>connect(false);
  $('#shareMobile').onclick=()=>connect(true);
  async function connect(mobile){
   const eventId=id;
   async function share(revoke=false){
    if(window.serverDesktop)return {link:location.origin+'/admin/mobile#'+eventId};
    const res=await fetch('/share',{method:'POST',headers:{'X-Control':'{{CONTROL_KEY}}'},body:JSON.stringify({eventId,revoke,mobile})});
    if(!res.ok)throw Error();
    return res.json()
   }
   try{
    const {link}=await share();
    if(eventId!==id||!active)return;
    const qr=qrcode(0,'M');qr.addData(link);qr.make();
    const hint=window.serverDesktop?'На телефоне потребуется вход в админку.':
      'Подключитесь к той же Wi-Fi сети. Ссылка даёт доступ '+(mobile?'к таймеру, участникам и рассадке':'только к таймеру')+' этого турнира до отключения или перезапуска. Передавайте её только сотрудникам.';
    modal((mobile?'Мобильный пульт':'Таймер')+' · '+clock.config.title,
      '<p>'+hint+'</p><img alt="QR-код пульта" style="display:block;width:min(240px,100%);margin:12px auto" src="'+qr.createDataURL(6)+'">'+
      '<input readonly id="remoteURL" style="width:100%;margin-bottom:16px"><div class="row"><button id="copyRemote">Копировать ссылку</button><a id="openRemote" target="_blank" rel="noreferrer" style="color:var(--g)">Открыть</a><button id="revokeRemote">Отключить доступ</button></div>');
    $('#openRemote').href=link;
    $('#revokeRemote').hidden=!!window.serverDesktop;
    $('#remoteURL').value=link;
    $('#copyRemote').onclick=async()=>{try{await navigator.clipboard.writeText(link);toast('Ссылка скопирована')}catch{$('#remoteURL').select()}};
    $('#revokeRemote').onclick=async()=>{try{await share(true);dlg.close();toast('Доступ отключён')}catch{toast('Не удалось отключить доступ')}}
   }catch{toast('Пульт недоступен. Проверьте подключение к сети клуба.')}
  }
 }
}
