if(connected){
 const container=document.createElement('section');
 container.id='playersDesk';container.hidden=true;
 $('main').append(container);
 const playerButton=$('nav button[onclick="info(4)"]');
 const previousLeave=window.leaveTimer;
 function hidePlayers(){
  if(container.hidden)return;
  container.hidden=true;$('main section').hidden=false;playerButton.classList.remove('active');$('nav button').classList.add('active');
  history.replaceState(null,'','#home');
 }
 window.leaveTimer=()=>{hidePlayers();return previousLeave()};
 const prevOpen=window.openTimer;
 window.openTimer=i=>{hidePlayers();return prevOpen(i)};
 $('#timerMenu').onclick=()=>window.cardActive?cardTab(2):openTimer();
 let selectedId,filter='';
 const display=x=>x==null?'—':num(x);
 const source=p=>p.telegramId?'Telegram · '+p.telegramId:p.id.startsWith('guest:')?'Гость · '+p.id.slice(6,11):p.id==='local-demo'?'Мини-апп':'Демо';
 const historyFor=id=>clubEvents.map(e=>({e,p:e.raw.players.find(p=>p.playerId===id)})).filter(x=>x.p).reverse();
 function metrics(history){
  const visits=history.filter(x=>x.p.attended);
  const completed=visits.filter(x=>x.e.raw.finishedAt);
  return [visits.length,completed.filter(x=>x.p.stats?.place===1).length,Math.round(completed.reduce((sum,x)=>sum+(x.p.stats?.points||0),0)*100)/100]
 }
 const match=(p,q)=>[p.name,p.nickname,p.telegramId,source(p)].join(' ').toLowerCase().includes(q.trim().toLowerCase().replace(/^@/,''));
 window.findPlayers=match;
 function render(){
  const list=window.clubProfiles.filter(p=>match(p,filter));
  const player=list.find(p=>p.id===selectedId)||list[0];selectedId=player?.id;
  $('#playerCount').textContent=list.length+' / '+clubProfiles.length;
  $('#playerRows').innerHTML=list.map((p,i)=>{
   const [visits,wins,points]=metrics(historyFor(p.id));
   return '<tr class="'+(p===player?'picked':'')+'"><td><button data-index="'+i+'">'+esc(p.name)+'</button><small>'+esc(source(p))+'</small></td><td>'+visits+'</td><td>'+wins+'</td><td>'+display(points)+'</td></tr>'
  }).join('');
  $('#playerRows').querySelectorAll('tr').forEach((el,i)=>el.onclick=()=>{selectedId=list[i].id;render()});
  const profile=$('#playerHistory');
  if(!player){profile.innerHTML='<h2>Игроки не найдены</h2><p>Проверьте имя, ник или Telegram ID.</p>';return}
  const history=historyFor(player.id);
  const [visits,wins,points]=metrics(history);
  profile.innerHTML='<small>'+esc(source(player))+'</small><h2>'+esc(player.name)+'</h2><p>'+esc(player.nickname===player.name?'':'@'+player.nickname)+'</p>'+
   '<div class="profileStats">'+['Явки','Победы','Очки'].map((l,i)=>'<div><small>'+l+'</small><b>'+display([visits,wins,points][i])+'</b></div>').join('')+'</div><h3>История турниров</h3>'+
   (history.map(({e,p},i)=>'<button class="visit" data-event="'+i+'"><span>'+esc(e.n)+'<small>'+date(e.day)+' · '+e.day.slice(0,4)+' · '+e.hour+'</small></span><span>'+(e.raw.finishedAt?p.attended?(p.stats?.place?'Место '+p.stats.place:'Участвовал'):'Без явки':p.attended?p.seat?.out?'Выбыл':'В игре':p.status==='pending'?'Заявка':'Подтверждён')+'<small>'+(p.stats?.points!=null?display(p.stats.points)+' очк.':'')+'</small></span>'+icons.ChevronRight+'</button>').join('')||'<p>Пока нет турниров</p>');
  profile.querySelectorAll('.visit').forEach((el,i)=>el.onclick=()=>{const e=history[i].e;hidePlayers();openCard(e.id,e.raw.finishedAt?4:1)})
 }
 async function refresh(){
  try{
   const events=await clubDesk.requestClub();
   if(container.hidden)return;
   clubDesk.apply(events);render()
  }catch(e){toast(e.message)}
 }
 window.showPlayers=id=>{
  if(!leaveTimer())return;
  selectedId=id;filter='';container.hidden=false;$('main section').hidden=true;
  $('nav button').classList.remove('active');playerButton.classList.add('active');
  history.replaceState(null,'','#players');
  container.innerHTML='<h1>Игроки клуба</h1><p class="subtitle">Участники, посещения и результаты турниров</p><div class="directory"><div class="box"><div class="title"><h2>База игроков</h2><span id="playerCount"></span></div><input id="findPlayer" type="search" placeholder="Имя, ник или Telegram ID" aria-label="Поиск игроков"><table><thead><tr><th>Игрок</th><th>Явки</th><th>Победы</th><th>Очки</th></tr></thead><tbody id="playerRows"></tbody></table></div><div class="box" id="playerHistory"></div></div>';
  $('#findPlayer').oninput=e=>{filter=e.target.value;render()};
  render();refresh();window.scrollTo(0,0)
 };
 playerButton.onclick=()=>showPlayers();
 setInterval(()=>{if(!container.hidden&&!dlg.open)refresh()},5000);
}
