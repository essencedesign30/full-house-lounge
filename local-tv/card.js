if(connected){
 const head=$('#cardHead'),body=$('#cardBody'),deskEl=$('#desk'),bridge=window.timerBridge;
 const tabs=['Обзор','Участники','Таймер и ТВ','Структура','Результаты','Рассадка'];
 const glyph=['CalendarDays','Users','Monitor','Layers','Trophy','Users'];
 const button=(label,fn,cls='')=>'<button class="'+cls+'" onclick="'+fn+'">'+label+'</button>';
 const row=(k,v)=>'<div class="item"><span>'+k+'</span><b>'+v+'</b></div>';
 const val=n=>n==null?'—':num(n);
 const badge=p=>p.status==='pending'?'Заявка':!p.attended?'Подтверждён':extra(p).out?'Выбыл':'В игре';
 const extra=p=>p.seat||{};
 const who=p=>button(esc(p.label),'openMember('+players().indexOf(p)+')');
 window.openMember=i=>showPlayers(players()[i].playerId);
 let event,tab=0,changing=false;
 const players=()=>event.raw.players;
 const present=()=>players().filter(p=>p.attended);
 const finished=()=>!!event.raw.finishedAt;
 const chips=p=>((extra(p).reentries||0)+(extra(p).rebuy||0))*event.raw.rules.stack+(extra(p).addon||0);
 const total=()=>present().reduce((s,p)=>s+event.raw.rules.stack+chips(p),0);
 const archive=document.createElement('button');archive.textContent='Архив';archive.onclick=()=>{
  const past=clubEvents.filter(e=>e.raw.finishedAt).reverse();
  modal('Завершённые турниры',past.map(e=>button(esc(e.n)+' · '+date(e.day),"openCard('"+e.id+"',4)",'outline')).join('')||'<p>Завершённых турниров пока нет.</p>')
 };
 $('.schedule .title').lastElementChild.before(archive);
 $('#timerMenu').onclick=()=>window.cardActive?cardTab(2):openTimer();
 const actions=window.manage;
 window.manage=i=>{actions(i);$('#body').insertAdjacentHTML('afterbegin',act('Открыть карточку',"openCard('"+data.events[i].id+"')"))};
 window.exitCard=()=>{
  if(!window.cardActive)return;
  window.cardActive=false;head.hidden=body.hidden=true;document.body.classList.remove('inCard');
  delete deskEl.dataset.tab;$('#preset').onclick=presetClick;$('#preset').innerHTML=presetTitle;
  for(const field of document.querySelectorAll('#plan input'))field.readOnly=false;
  $('main section').hidden=false;$('.banner').hidden=false;history.replaceState(null,'','#home');
  clubDesk.apply(clubEvents)
 };
 const presetClick=$('#preset').onclick,presetTitle=$('#preset').innerHTML;
 window.openCard=(id,which=0)=>{
  const e=clubEvents.find(x=>x.id===id);if(!e)return toast('Турнир недоступен');
  dlg.close();
  if(e.raw.finishedAt){if(!leaveTimer())return;$('main section').hidden=true}
  else if(openTimer(data.events.findIndex(x=>x.id===id))===false)return;
  event=e;window.cardActive=true;document.body.classList.add('inCard');head.hidden=false;$('.banner').hidden=false;
  $('#timerMenu').classList.remove('active');$('nav button').classList.add('active');
  tab=which;renderCard();window.scrollTo(0,0)
 };
 window.restoreCard=()=>{const m=location.hash.match(/^#event-([a-f0-9-]+)\/([0-5])$/);if(m)openCard(m[1],+m[2])};
 window.cardTab=i=>{
  if(bridge.dirty&&![2,3].includes(i))return toast('Сохраните или отмените изменения');
  tab=i;renderCard()
 };
 window.editCard=()=>{const i=data.events.findIndex(x=>x.id===event.id);if(leaveTimer())fill(data.events[i],i)};
 function renderCard(){
  if(!window.cardActive)return;
  const t=event.raw,done=finished();
  $('#detail').textContent=short[event.m]+' · '+event.used+' / '+event.cap+' мест';
  history.replaceState(null,'','#event-'+event.id+'/'+tab);
  head.innerHTML=button(icons.ChevronRight+'Все турниры','leaveTimer()','crumb')+
    '<h1>'+esc(event.n)+'</h1><div class="row"><span class="status s'+(done?1:event.s)+'">'+(done?'Завершён':t.started?'Идёт турнир':statusNames[event.s])+'</span>'+icons.Calendar+date(event.day)+' · '+event.hour+'　UTC+4　 /　'+short[event.m]+'　 /　Бай-ин '+money(event.fee)+'</div>'+
    '<div id="cardTabs">'+[0,1,5,2,3,4].map(i=>'<button aria-selected="'+(i===tab)+'" onclick="cardTab('+i+')">'+icons[glyph[i]]+tabs[i]+'</button>').join('')+'</div>';
  $('#cardTabs button[onclick="cardTab(5)"]').classList.toggle('hasPlan',!!event.raw.layout?.plans?.length);
  const tool=!done&&(tab===2||tab===3);
  deskEl.hidden=!tool;deskEl.dataset.tab=tab;body.hidden=tool;
  if(tool){
   $('#preset').onclick=tab===2?()=>cardTab(3):presetClick;
   $('#preset').innerHTML=tab===2?icons.Pencil+' Структура':presetTitle;
   for(const field of document.querySelectorAll('#plan input'))field.readOnly=tab===2;
   return
  }
  if(tab===5)return showTables();
  if(tab===1)return roster(false);
  if(tab===4)return roster(true);
  if(tab===2||tab===3){
   const cfg=JSON.parse(localStorage.getItem('clock:'+event.id)||'null')?.config;
   body.innerHTML='<div class="box"><h2>'+tabs[tab]+'</h2>'+(tab===2?'<p>Турнир завершён. Трансляция остановлена.</p>':cfg?cfg.rows.map(r=>row(r.rest?'Перерыв':num(r.sb)+' / '+num(r.bb)+' · Анте '+r.ante,r.min+' мин')).join(''):t.rules.levels.map(l=>row(l,t.rules.minutes+' мин')).join(''))+'</div>';return
  }
  const metrics=[['Users','Занято мест',event.used+' / '+event.cap],['Clock','Ждут подтверждения',players().filter(p=>p.status==='pending').length],['Spade','В игре',done?0:present().filter(p=>!extra(p).out).length],['Coins','Фишки по явке',num(total())]];
  body.innerHTML='<div class="stats">'+metrics.map(([k,label,n])=>'<div class="stat">'+icons[k]+'<div>'+label+'<br><b>'+n+'</b></div></div>').join('')+'</div><div class="pair"><div class="box"><div class="title"><h2>Регистрация</h2>'+button('Участники '+icons.ArrowRight,'cardTab(1)')+'</div><div class="track"><div style="width:'+100*event.used/event.cap+'%"></div></div>'+
  row('Свободно мест',t.available)+row('Подтверждено',players().filter(p=>p.status==='confirmed').length)+row('Отмечена явка',t.attended)+row('Стартовый стек',num(t.rules.stack))+
  (!done&&!t.started?'<div class="shortcuts">'+button(icons.Pencil+' Редактировать','editCard()')+button(event.s?'Открыть регистрацию':'Закрыть регистрацию','registrationCard()')+'</div>':'')+'</div>'+
  '<div class="box clockBox"><h2>'+(done?'Итоги турнира':'Турнирный таймер')+'</h2><div class="clockFace" id="cardTime"></div><p class="muted" id="cardBlinds"></p><div class="shortcuts">'+(done?button('Результаты','cardTab(4)','red'):button(icons.Monitor+' Открыть пульт','cardTab(2)','red')+button('Структура','cardTab(3)'))+'</div></div></div>';
  tick()
 }
 function tick(){
  if(!window.cardActive||tab!==0||!$('#cardTime'))return;
  const v=bridge.state;
  $('#cardTime').textContent=finished()?String(event.raw.attended):[Math.floor(v.seconds/60),v.seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  $('#cardBlinds').textContent=finished()?'Участников с явкой':v.rest?'Перерыв':'Уровень '+v.level+'　·　'+num(v.row.sb)+' / '+num(v.row.bb)+'　·　'+({running:'В игре',ready:'До старта',paused:'Пауза',end:'Завершено'})[v.phase]
 }
 setInterval(tick,500);
 async function send(path,fields){
  if(changing)return;changing=true;
  const target=event.id;
  try{
   const events=await clubDesk.requestClub('/'+path,{eventId:target,...fields});
   localStorage.setItem('fhl-schedule',crypto.randomUUID());
   if(!window.cardActive||event.id!==target)return;
   dlg.close();event=events.find(e=>e.id===target);
   if(path==='finish'){bridge.finish();window.stopDeletedTV?.(target)}
   clubDesk.apply(events);renderCard();toast('Сохранено')
  }catch(e){if(dlg.open&&$('#issue'))$('#issue').textContent=e.message;else toast(e.message)}
  finally{changing=false}
 }
 window.registrationCard=()=>send('event',{action:'edit',desktop:true,id:event.id,revision:event.revision,name:event.n,entryRub:event.fee,startsAt:event.raw.startsAt,capacity:event.cap,registration:event.s?0:1,templateId:event.raw.rules.id,coverId:event.raw.rules.coverId});
 window.bookCard=(i,action)=>{const p=players()[i];if(action==='undo'&&p.seat&&(p.seat.out||chips(p))&&!confirm('Снять явку и удалить учёт фишек и выбывания?'))return;if(action==='cancel'&&!confirm('Отменить заявку игрока?'))return;send('booking',{action,id:p.id,revision:p.revision})};
 window.guestCard=()=>{
  const options=clubProfiles.filter(person=>!players().some(p=>p.playerId===person.id));
  modal('Добавить игрока','<form id="guest"><label>Поиск в базе<input id="guestSearch" placeholder="Имя, ник или Telegram ID"></label><label>Игрок<select id="known"></select></label><label id="newName">Имя нового гостя<input required maxlength="40" id="guestName"></label><p class="issue" id="issue"></p><button class="red">Добавить в список</button></form>');
  function refreshGuest(){
   const q=$('#guestSearch').value;
   $('#known').innerHTML='<option value="">Новый гость</option>'+options.map((p,i)=>findPlayers(p,q)?'<option value="'+i+'">'+esc(p.name)+' · '+esc(p.telegramId||p.id.slice(-6))+'</option>':'').join('');
   if(q&&$('#known').options.length>1)$('#known').selectedIndex=1;
   $('#known').onchange()
  }
  $('#known').onchange=()=>{$('#newName').hidden=$('#guestName').disabled=$('#known').value!==''};
  $('#guestSearch').oninput=refreshGuest;refreshGuest();
  $('#guest').onsubmit=e=>{e.preventDefault();send('guest',{name:$('#guestName').value,playerId:options[$('#known').value]?.id,revision:event.revision})}
 };
 /* seating */
 /* scoring */
 function roster(results){
  const done=finished(),t=event.raw,waiting=players().some(p=>p.status==='pending');
  const list=results?present().sort((a,b)=>(a.stats?.place??a.seat?.place??999)-(b.stats?.place??b.seat?.place??999)):players();
  const help=!t.started?'Завершение доступно после времени старта.':waiting?'Сначала разберите все заявки.':!t.attended?'Отметьте явку хотя бы одного игрока.':'После завершения состав участников фиксируется.';
  const right=results&&done&&!t.publishedAt?button('Опубликовать результаты','publishCard()','red'):results?(!done&&t.started&&!waiting&&t.attended?button('Завершить турнир','finishCard()','red'):''):(!done&&t.open&&t.available?button(icons.Plus+' Добавить игрока','guestCard()','red'):'');
  body.innerHTML=(results?scoringBar():'')+'<div class="box"><div class="title"><h2>'+tabs[tab]+' · '+list.length+'</h2><div class="row">'+(results?button('Рейтинг клуба','clubStandings()'):'')+button('Обновить','refreshCard()')+right+'</div></div><p class="muted">'+(results?done?(t.publishedAt?'Опубликовано. Исправления сразу видны игрокам без повторной рассылки.':'Черновик. Проверьте места и очки. Публикация обновит рейтинг игроков.'):help:done?'Состав зафиксирован.':t.canCheckIn?'Отмечайте явку и учитывайте дополнительные фишки.':'Явка доступна за час до старта. Заявки можно подтвердить заранее.')+'</p>'+
   (list.length?'<table><thead><tr><th>Игрок</th>'+(results?'<th>Место<th>Нокауты<th>Реэнтри<th>Доп. фишки<th>Очки':'<th>Статус<th>Реэнтри<th>Ребаи<th>Аддон, фишки')+'<th></tr></thead><tbody>'+list.map(p=>{
    const i=players().indexOf(p),x=extra(p),s=p.stats||{},b=(a,n)=>button(n,"bookCard("+i+",'"+a+"')");
    const controls=done?'':p.attended?button('Учёт фишек','playerCard('+i+')')+button(x.out?'Вернуть':'Выбыл','bust('+i+')')+b('undo','Снять явку'):(p.status==='pending'?b('confirm','Подтвердить'):t.canCheckIn?b('attend','Явка'):'')+b('cancel','Отменить');
    return '<tr><td class="player">'+who(p)+' <small>· '+(p.position?'Стол '+p.position.table+' / '+p.position.seat:p.id.slice(0,5))+'</small></td>'+(results?[s.place??x.place,s.knockouts??x.knockouts??0,s.reentries??x.reentries,s.extraChips??chips(p),pointsFor(p)].map(n=>'<td>'+val(n)+'</td>').join('')+'<td>'+(done?button(s.place?'Изменить':'Внести результат','playerCard('+i+',true)'):''):'<td class="badge">'+(done&&p.attended?'Участвовал':badge(p))+'</td><td>'+(x.reentries||0)+'</td><td>'+(x.rebuy||0)+'</td><td>'+num(x.addon||0)+'</td><td>'+controls)+'</td></tr>'
   }).join('')+'</tbody></table>':'<div class="empty">'+(results?'Пока нет игроков с явкой':'Заявок пока нет')+'</div>')+
   (!results&&!done?'<div class="item"><b>Фишки по явке　'+num(total())+'</b>'+'<small>Обновляется на ТВ автоматически</small>'+'</div>':'')+'</div>'
 }
 window.publishCard=()=>{if(confirm('Показать итоги игрокам, обновить рейтинг и подготовить уведомления?'))send('publish',{revision:event.revision,revisions:scoreRevisions()})};
 window.finishCard=()=>{if(confirm((present().some(p=>!p.seat?.place)?'Не все места определены. Недостающие места нужно будет внести вручную. ':'')+'Завершить турнир и рассчитать черновик итогов?'))send('finish',{revision:event.revision,revisions:scoreRevisions(),attended:event.raw.attended,reserved:event.used})};
 function storeSeat(p,x){send('seat',{id:p.id,revision:p.revision,out:!!x.out,winner:x.winner,rebuy:x.rebuy||0,reentries:x.reentries||0,addon:x.addon||0})}
 window.bust=window.creditBust;
 window.playerCard=(i,result=false)=>{
  const p=players()[i],x=extra(p),s=p.stats||{};
  const fields=result?[['place','Место',s.place??x.place,1,event.raw.attended],['points','Очки',s.points??0,0,10000000],['knockouts','Нокауты',s.knockouts??0],['reentries','Реэнтри',s.reentries??x.reentries??0],['extraChips','Доп. фишки',s.extraChips??chips(p),0,1000000000]]:[['reentries','Реэнтри',x.reentries||0],['rebuy','Ребаи',x.rebuy||0],['addon','Фишки за аддон',x.addon||0,0,100000000]];
  modal(p.label,'<form id="seat"><p>'+(result?'Итоги турнира':'Реэнтри и ребай добавляют по '+num(event.raw.rules.stack)+' фишек. Изменения попадут на табло автоматически.')+'</p><div class="two">'+fields.map(([key,label,value,min=0,max=9999])=>'<label>'+label+'<input type="number" required name="'+key+'" min="'+min+'" max="'+max+'" step="'+(key==='points'?0.01:1)+'" value="'+(value??'')+'"></label>').join('')+'</div><p id="issue" class="issue"></p><button class="red resultSave">Сохранить</button></form>');
  if(result)setupAutoScore(p);
  const old=localStorage.getItem('seat:'+p.id);
  if(old&&!result){
   const restore=document.createElement('button');restore.type='button';restore.className='outline';restore.textContent='Подставить прежние значения из браузера';
   restore.onclick=()=>{
    try{const values=JSON.parse(old);for(const k of ['reentries','rebuy','addon'])$('#seat').elements[k].value=values[k]||0}
    catch{$('#issue').textContent='Не удалось прочитать старые данные'}
   };
   $('#seat').prepend(restore)
  }
  $('#seat').onsubmit=e=>{e.preventDefault();const values=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,+v]));if(result)send('result',{id:p.id,revision:p.revision,stats:values,automatic:!!e.target.elements.automatic?.checked});else storeSeat(p,{...x,...values})}
 };
 window.refreshCard=async()=>{
  if(!window.cardActive||changing||dlg.open||tab===2||tab===3)return;
  const target=event;
  try{
   const events=await clubDesk.requestClub();
   if(!window.cardActive||target!==event||changing||dlg.open||tab===2||tab===3)return;
   const next=events.find(e=>e.id===target.id);
   if(!next){leaveTimer();clubDesk.apply(events);return}
   if(JSON.stringify(next)!==JSON.stringify(event)){event=next;clubDesk.apply(events);renderCard()}
  }catch(e){toast(e.message)}
 };
 setInterval(refreshCard,4000)
}
