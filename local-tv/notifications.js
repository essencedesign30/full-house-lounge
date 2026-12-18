if(connected){
 const pane=document.createElement('section');
 pane.hidden=true;pane.id='notices';$('main').append(pane);
 const navItem=$('nav button[onclick="info(9)"]');
 const previousLeave=window.leaveTimer,previousTimer=window.openTimer;
 const titles={confirm:'Регистрация',start:'Начало турнира',seat:'Рассадка',result:'Результаты'};
 const iconsByType={confirm:'Check',start:'Play',seat:'Users',result:'Trophy'};
 const status={preview:'Предпросмотр',queued:'В очереди',sending:'Отправка',sent:'Отправлено',failed:'Ошибка',skipped:'Пропущено'};
 const demos=Object.keys(titles).map((kind,i)=>({id:i,kind,recipient:'essence',delivery:'preview',body:'♠ Фул Хаус Лаундж\n'+['Регистрация подтверждена','Турнир начался','Ваше место','Результаты турнира'][i]+'\n«Призрак за столом»\n'+['28 января в 19:00 · Астрахань (UTC+4)','Стол 2 · Место 5','Стол 2 · Место 5','Место · 1\nОчки · 100\nНокауты · 3\nПовторные входы · 0\nДополнительные фишки · 0'][i]}));
 let messages=[],examples=false,selected=null;
 function hide(){
  if(pane.hidden)return;
  pane.hidden=true;$('main section').hidden=false;navItem.classList.remove('active');$('nav button').classList.add('active');
  history.replaceState(null,'','#home');
 }
 window.leaveTimer=()=>{hide();return previousLeave()};
 window.openTimer=i=>{hide();return previousTimer(i)};
 function paintNotices(){
  const rows=(examples?demos:messages).filter(n=>!$('#noticeFilter').value||n.kind===$('#noticeFilter').value);
  const current=rows.find(n=>n.id===selected)||rows[0];selected=current?.id;
  $('#exampleToggle').textContent=examples?'К журналу':'Примеры';
  $('#noticeTitle').textContent=examples?'Примеры сообщений':'Журнал · '+messages.length;
  $('#noticeRows').innerHTML=rows.map(n=>'<button class="noticeRow '+(n.id===selected?'picked':'')+'" data-id="'+n.id+'">'+icons[iconsByType[n.kind]]+'<span><b>'+titles[n.kind]+' · '+esc(n.recipient)+'</b><small>'+esc(n.body.split('\n')[2]||'')+'</small></span><span class="push">'+status[n.delivery]+'<small>'+(examples?'Пример':new Date(n.created_at).toLocaleString('ru-RU',{timeZone:'Europe/Astrakhan'}))+'</small></span></button>').join('')||'<p class="empty">Событий пока нет. Откройте примеры, чтобы посмотреть тексты.</p>';
  $('#noticeRows').querySelectorAll('button').forEach(el=>el.onclick=()=>{selected=+el.dataset.id;paintNotices()});
  $('#noticePreview').innerHTML=current?'<small>'+(examples?'Пример · ':'Получатель · ')+esc(current.recipient)+'</small><div class="bubble">'+esc(current.body)+'</div><p>'+status[current.delivery]+(current.reason?' · '+esc(current.reason):'')+'</p>':'<p>Здесь появится текст уведомления.</p>';
 }
 async function refresh(){
  if(pane.hidden)return;
  try{
   const res=await clubFetch('/notifications');
   if(!res.ok)throw Error();
   const data=await res.json();
   if(pane.hidden)return;
   $('#noticeMode').textContent=data.enabled?(data.serverDesktop?'Telegram · доставка включена':'Telegram · только разрешённые тестовые чаты'):'Отправка в Telegram выключена';
   if(JSON.stringify(data.messages)!==JSON.stringify(messages)){messages=data.messages;paintNotices()}
  }catch{if(!pane.hidden)$('#noticeMode').textContent='Не удалось загрузить журнал'}
 }
 function show(){
  if(!leaveTimer())return;
  $('main section').hidden=true;pane.hidden=false;navItem.classList.add('active');$('nav button').classList.remove('active');
  history.replaceState(null,'','#notifications');
  pane.innerHTML='<h1>Уведомления Telegram</h1><p class="subtitle" id="noticeMode">Загрузка журнала…</p><div class="directory"><div class="box"><div class="title"><h2 id="noticeTitle"></h2><button id="exampleToggle"></button></div><select id="noticeFilter" aria-label="Тип уведомления"><option value="">Все события</option>'+Object.entries(titles).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select><div id="noticeRows"></div></div><div class="box"><h2>Сообщение игроку</h2><div id="noticePreview"></div><hr><small>Старт — при первом запуске таймера. Рассадка — при назначении или смене места. Результаты — после завершения или изменения показателей.</small></div></div>';
  $('#noticeFilter').onchange=paintNotices;
  $('#exampleToggle').onclick=()=>{examples=!examples;selected=null;paintNotices()};
  examples=false;selected=null;paintNotices();refresh();window.scrollTo(0,0)
 }
 navItem.onclick=$('.bell').onclick=show;
 if(location.hash==='#notifications')show();
 setInterval(refresh,3500);
 window.notifyStart=async id=>{
  try{
   const res=await clubFetch('/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({eventId:id})});
   if(!res.ok)throw Error();
  }catch{toast('Таймер запущен. Не удалось подтвердить уведомления о старте.')}
 }
}
