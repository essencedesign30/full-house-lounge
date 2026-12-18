 function eligible(){return players().filter(p=>p.status==='confirmed'&&!p.seat?.out)}
 function seatLabel(p){return p.label+' · '+p.id.slice(0,5)}
 function showTables(){
  const {count,size}=event.raw.layout,group=eligible(),waiting=group.filter(p=>!p.position),used=group.length-waiting.length;
  const done=finished();
  const toolbar=done?'':button(icons.Settings+' Столы','tableConfig()')+
    (used?button('Очистить',"arrangeCard('clear')"):'')+
    (used&&waiting.length?button('Досадить новых',"arrangeCard('fill')"):'')+
    (group.length?button(icons.Users+' Авторассадка',"arrangeCard('auto')",'red'):'');
  let tables='';
  for(let table=1;table<=count;table++){
   const here=group.filter(p=>p.position?.table===table);
   let places='';
   for(let seat=1;seat<=size;seat++){
    const player=here.find(p=>p.position.seat===seat);
    const angle=Math.PI*2*(seat-1)/size-Math.PI/2;
    const x=50+39*Math.cos(angle),y=50+39*Math.sin(angle);
    const label=player?seatLabel(player):'Свободно';
    places+='<button type="button" class="chair '+(player?'taken':'')+'" style="left:'+x+'%;top:'+y+'%" title="'+esc(label)+'" aria-label="Стол '+table+', место '+seat+', '+esc(label)+'" '+(done?'disabled':'onclick="chair('+table+','+seat+')"')+'><b>'+seat+'</b><span>'+esc(player?.label||'+')+'</span></button>';
   }
   tables+='<div class="box tableBox"><div class="feltTable"><div class="rail"></div><div class="dealer"><h2>Стол '+table+'</h2><small>'+here.length+' из '+size+' мест</small></div>'+places+'</div></div>';
  }
  body.innerHTML='<div class="row seatActions"><h2>Рассадка</h2><span class="muted">'+used+' из '+group.length+' игроков за столами　·　Свободно '+(count*size-used)+'</span><div class="push row">'+toolbar+'</div></div>'+
   '<div id="balanceDesk"></div><div class="room"><div class="tables">'+tables+'</div><div class="box reserve"><h2>Без места · '+waiting.length+'</h2><p class="muted">'+(done?'Итоговая схема турнира':!group.length?'Подтвердите заявки на вкладке «Участники».':waiting.length?'Выберите игрока или свободное место на схеме.':'Все подтверждённые игроки за столами.')+'</p>'+
   waiting.map(p=>button(esc(seatLabel(p))+icons.ChevronRight,'movePlayer('+players().indexOf(p)+')','unseated')).join('')+
   (!done?'<hr><small>Нажмите на занятое место для пересадки или обмена. Изменения сразу видны игроку.</small>':'')+'</div></div>';
  balancePanel($('#balanceDesk'),event.raw.layout,players(),modal,
   fields=>send('seating',fields),async()=>{
    const res=await clubFetch('/seating',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({eventId:event.id,action:'history'})});
    if(!res.ok)throw Error();
    return res.json()
   },done);
  if(done)body.querySelectorAll('button').forEach(b=>b.disabled=true);
 }
 window.arrangeCard=(action,fields={})=>{
  if((action==='clear'||action==='auto')&&eligible().some(p=>p.position)&&!confirm(action==='clear'?'Освободить все места?':'Заново распределить всех игроков, включая посаженных вручную?'))return;
  send('seating',{action,revision:event.raw.layout.revision,...fields})
 };
 window.tableConfig=()=>{
  const {count,size}=event.raw.layout;
  modal('Настройка столов','<form id="roomForm"><div class="two"><label>Столов<input type="number" id="tableCount" required min="1" max="100" value="'+count+'"></label><label>Мест за столом<input type="number" id="tableSize" required min="2" max="10" value="'+size+'"></label></div><p>Авторассадка распределяет игроков поровну между всеми столами.</p><div class="issue" id="issue"></div><button class="red">Сохранить</button></form>');
  $('#roomForm').onsubmit=e=>{e.preventDefault();arrangeCard('layout',{count:+$('#tableCount').value,size:+$('#tableSize').value})}
 };
 const occupant=(table,seat)=>eligible().find(p=>p.position?.table===table&&p.position.seat===seat);
 window.chair=(table,seat)=>{
  const current=occupant(table,seat);if(current)return movePlayer(players().indexOf(current));
  const options=eligible().sort((a,b)=>Number(!!a.position)-Number(!!b.position));
  modal('Стол '+table+' · Место '+seat,options.length?'<form id="assign"><label>Игрок<select id="choosePlayer">'+options.map((p,i)=>'<option value="'+i+'">'+esc(seatLabel(p))+(p.position?' · Стол '+p.position.table+', место '+p.position.seat:' · Без места')+'</option>').join('')+'</select></label><div class="issue" id="issue"></div><button class="red">Посадить</button></form>':'<p>Нет подтверждённых игроков для рассадки.</p>');
  if(options.length)$('#assign').onsubmit=e=>{e.preventDefault();arrangeCard('move',{table,seat,id:options[$('#choosePlayer').value].id})}
 };
 window.movePlayer=i=>{
  const p=players()[i],{count,size}=event.raw.layout;
  modal(seatLabel(p),'<form id="moveForm"><p>'+(p.position?'Сейчас за столом '+p.position.table+' на месте '+p.position.seat:'Выберите свободное место')+'</p><div class="two"><label>Стол<select id="tableNo">'+Array.from({length:count},(_,k)=>'<option>'+(k+1)+'</option>').join('')+'</select></label><label>Место<select id="seatNo"></select></label></div><div id="issue" class="issue"></div><button class="red" id="moveBtn"></button></form>'+(p.position?button('Освободить место','releaseChair('+i+')','outline'):''));
  const t=$('#tableNo'),s=$('#seatNo'),ok=$('#moveBtn');
  s.onchange=()=>{ok.disabled=!s.value;ok.textContent=!s.value?'Нет доступных мест':occupant(+t.value,+s.value)?'Поменять местами':p.position?'Пересадить':'Посадить'};
  t.onchange=()=>{
   s.innerHTML=Array.from({length:size},(_,k)=>{
    const other=occupant(+t.value,k+1);
    return '<option value="'+(k+1)+'" '+(other&&(!p.position||other===p)?'disabled':'')+'>'+(k+1)+' · '+esc(other?.label||'Свободно')+'</option>'
   }).join('');
   const free=Array.from(s.options).find(o=>!occupant(+t.value,+o.value));
   if(free)s.value=free.value;s.onchange()
  };
  t.value=p.position?.table||1;t.onchange();
  $('#moveForm').onsubmit=e=>{e.preventDefault();const table=+t.value,seat=+s.value,other=occupant(table,seat);arrangeCard(other?'swap':'move',{table,seat,id:p.id,other:other?.id})}
 };
 window.releaseChair=i=>arrangeCard('remove',{id:players()[i].id});
