const $=s=>document.querySelector(s),all=s=>document.querySelectorAll(s);
const dlg=$('dialog'),editor=$('#editor'),key=location.hash.slice(1);
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const numbers=n=>Array.from({length:n},(_,i)=>i+1);
const time=ms=>{
 const s=Math.max(0,Math.ceil(ms/1000));
 return [Math.floor(s/60),s%60].map(n=>String(n).padStart(2,'0')).join(':')
};
let page='timer',clock,view,eventData,filter='all',writing=false,reading=false,serial=0,stopped=false,noticeTimer;
function notify(msg){
 clearTimeout(noticeTimer);
 $('#notice').textContent=msg;$('#notice').hidden=false;
 noticeTimer=setTimeout(()=>$('#notice').hidden=true,1700)
}
async function request(section,fields={},signal){
 const headers={'Content-Type':'application/json'};
 if(!window.serverDesktop)headers['X-Remote']=key;
 const response=await fetch(location.pathname,{method:'POST',headers,signal,
  body:JSON.stringify({...fields,section,...(window.serverDesktop?{eventId:key}:{})})});
 if([401,403,404].includes(response.status)){
  stopped=true;serial++;dlg.close();eventData=clock=null;
  $('main').replaceChildren();$('nav').hidden=$('#mini').hidden=true;
  $('h1').textContent='Пульт отключён';$('#status').textContent='Откройте пульт заново';
  if(window.serverDesktop&&response.status===401)location.reload()
 }
 return response
}
const client=clockClient((fields,signal)=>request('clock',fields,signal),(action,value)=>{
 if(stopped)return;
 if(action==='error'){
  if(clock)notify(value);
  clock=null;$('#status').textContent=value;$('#status').className='warn'
 }else if(action!=='busy'){
  clock=value;$('h1').textContent=clock.config.title;
  $('#status').textContent='Синхронизировано';$('#status').className=''
 }
 draw()
});
function draw(){
 if(stopped)return;
 $('#players').inert=$('#tables').inert=!clock||writing||!eventData;
 if(!clock){
  for(const b of all('#timer button'))b.disabled=true;
  $('#time').textContent=$('#mini').textContent='—:—';$('#phase').textContent='Нет связи';return
 }
 const {rows,ante,chips}=clock.config;
 let {phase,index,left}=clock;
 if(phase==='running'){
  left=clock.at-client.now();
  while(left<=0&&index+1<rows.length)left+=rows[++index].min*60000;
  if(left<=0){phase='end';left=0}
 }
 view={index,phase};
 const r=rows[index],level=rows.slice(0,index+1).filter(x=>!x.rest).length;
 $('#mini').textContent=$('#time').textContent=time(left);
 $('#arc').setAttribute('stroke-dasharray',Math.max(0,Math.min(100,left/(600*r.min)))+' 100');
 $('#stage').textContent=r.rest?'Перерыв':'Уровень '+level;
 $('#phase').textContent=({ready:'До старта',running:r.rest?'Идёт перерыв':'В игре',paused:'Пауза',end:'Завершён'})[phase];
 const blind=r.rest?rows[index+1]:r;
 $('#blindLabel').textContent=r.rest?'После перерыва':'Блайнды';
 $('#blinds').textContent=blind.sb+' / '+blind.bb;
 let remaining=left,until='—';
 for(const item of rows.slice(index+1)){if(item.rest){until=time(remaining);break}remaining+=item.min*60000}
 $('#extraLabel').textContent=ante?'Анте':r.rest?'Фишек в игре':'До перерыва';
 $('#extra').textContent=ante?blind.ante:r.rest?chips.toLocaleString('ru'):until;
 $('#go').textContent=({ready:'Старт',running:'Пауза',paused:'Продолжить',end:'Завершён'})[phase];
 $('#go').disabled=!client.enabled||phase==='end';
 $('#back').disabled=!client.enabled||!index;
 $('#next').disabled=!client.enabled||index===rows.length-1;
 $('#reset').disabled=!client.enabled||phase==='ready'&&!index
}
for(const btn of all('#timer button'))btn.onclick=()=>{
 if(btn.id==='reset'&&!confirm('Вернуть таймер к началу на всех устройствах?'))return;
 client.send(btn.id==='go'?(view.phase==='running'?'pause':'play'):btn.id,view)
};
function tab(name){
 page=name;$('#mini').hidden=name==='timer';
 for(const s of all('section'))s.hidden=s.id!==name;
 for(const b of all('nav button')){
  if(b.dataset.page===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')
 }
 window.scrollTo(0,0);
 if(name!=='timer'){render();refresh()}
}
for(const b of all('nav button'))b.onclick=()=>tab(b.dataset.page);
$('#mini').onclick=()=>tab('timer');
function apply(data){
 const changed=JSON.stringify(eventData)!==JSON.stringify(data);
 eventData=data;
 $('[data-page="tables"]').classList.toggle('hasPlan',!!data.layout.plans?.length);
 if(changed)render();
 draw()
}
async function refresh(){
 if(reading||writing||dlg.open||stopped)return;
 const token=serial;reading=true;
 try{
  const res=await request('roster',{},AbortSignal.timeout(6000)),data=await res.json();
  if(token!==serial||dlg.open||stopped)return;
  if(!res.ok)throw Error(data.message);
  apply(data.event)
 }catch{if(!stopped&&token===serial)notify('Не удалось обновить список')}
 finally{reading=false}
}
async function send(section,fields){
 if(writing||stopped)return;
 if(!clock){if(dlg.open)$('#error').textContent='Дождитесь подключения';return}
 writing=true;serial++;editor.inert=true;$('#close').disabled=true;draw();
 try{
  const res=await request(section,fields,AbortSignal.timeout(8000)),data=await res.json();
  if(stopped)return;
  if(!res.ok){
   if(res.status===409){dlg.close();notify(data.message);eventData=null}
   else if(dlg.open)$('#error').textContent=data.message;
   else notify(data.message);
   return
  }
  dlg.close();apply(data.event);notify('Изменения сохранены');client.send()
 }catch{if(!stopped){dlg.close();notify('Проверьте связь и результат операции');eventData=null}}
 finally{
  writing=false;editor.inert=false;$('#close').disabled=false;draw();
  if(!eventData)refresh()
 }
}
const people=()=>eventData.players;
const eligible=()=>people().filter(p=>p.status==='confirmed'&&!p.seat?.out);
const position=p=>p.position?'Стол '+p.position.table+' · место '+p.position.seat:'Без места';
const name=p=>p.label+' · '+p.id.slice(0,5);
const status=p=>p.status==='pending'?'Заявка':p.seat?.out?'Выбыл':p.attended?'На месте':'Подтверждён';
const occupant=(table,seat)=>eligible().find(p=>p.position?.table===table&&p.position.seat===seat);
const person=(p,note,number)=>'<button class="person" data-id="'+(p?.id||'')+'" data-place="'+(number||'')+'"><b>'+esc(number||p.label.slice(0,1))+'</b><span>'+esc(p?.label||'Свободно')+'<small>'+esc(note)+'</small></span></button>';
function render(){
 if(!eventData||page==='timer')return;
 const e=eventData;
 if(page==='players'){
  $('#guest').disabled=!e.open||!e.available;
  $('#summary').textContent=people().length+' из '+e.capacity+' мест · Явка '+e.attended+(e.open?'':' · Запись закрыта');
  const q=$('#search').value.toLowerCase().trim();
  const list=people().filter(p=>name(p).toLowerCase().includes(q)&&(filter==='all'||(filter==='here'?p.attended:p.status==='pending')));
  $('#list').innerHTML=list.map(p=>person(p,status(p)+(p.position?' · '+position(p):'')+' · '+p.id.slice(0,5))).join('')||'<p>Нет участников по этому запросу</p>';
  return
 }
 const {count,size}=e.layout,group=eligible(),waiting=group.filter(p=>!p.position);
 balancePanel($('#balanceMobile'),e.layout,people(),sheet,fields=>send('seating',fields),async()=>{
  const res=await request('seating',{action:'history'},AbortSignal.timeout(6000));
  if(!res.ok)throw Error();
  return res.json()
 });
 $('#totals').textContent='За столами '+(group.length-waiting.length)+' из '+group.length+' · Без места '+waiting.length;
 $('#auto').disabled=!group.length;$('#fill').disabled=!waiting.length;
 $('#waiting').innerHTML=waiting.length?'<h3>Без места</h3>'+waiting.map(p=>person(p,status(p)+' · '+p.id.slice(0,5))).join(''):'';
 const table=Math.min(+$('#table').value||1,count);
 $('#table').innerHTML=numbers(count).map(t=>'<option value="'+t+'">Стол '+t+' · '+group.filter(p=>p.position?.table===t).length+' / '+size+'</option>').join('');
 $('#table').value=table;
 $('#places').innerHTML=numbers(size).map(n=>{
  const p=occupant(table,n);
  return person(p,p?status(p)+' · '+p.id.slice(0,5):'Посадить игрока',n)
 }).join('')
}
$('#table').onchange=$('#search').oninput=render;
for(const b of all('#filters button'))b.onclick=()=>{
 filter=b.dataset.filter;for(const f of all('#filters button'))f.setAttribute('aria-pressed',String(f===b));render()
};
$('#close').onclick=()=>dlg.close();
dlg.oncancel=e=>{if(writing)e.preventDefault()};
function sheet(title,html,submit){
 serial++;$('#heading').textContent=title;$('#error').textContent='';
 editor.innerHTML=html;editor.onsubmit=e=>{e.preventDefault();submit?.(Object.fromEntries(new FormData(editor)))};
 if(!dlg.open)dlg.showModal()
}
const save=label=>'<button class="primary">'+label+'</button>';
const number=(key,label,value,min,max)=>'<label>'+label+'<input type="number" inputmode="numeric" name="'+key+'" min="'+min+'" max="'+max+'" required value="'+value+'"></label>';
function action(label,fn,style=''){
 const b=document.createElement('button');b.type='button';b.textContent=label;b.className=style;b.onclick=fn;editor.append(b)
}
$('#guest').onclick=()=>sheet('Новый гость','<label>Имя<input name="name" required maxlength="40"></label>'+save('Добавить гостя'),data=>send('guest',{name:data.name,revision:eventData.revision}));
function player(p){
 const {id,revision}=p,x=p.seat;
 const booking=action=>send('booking',{id,revision,action});
 const account=(out,values=x,winner)=>send('seat',{id,revision,out,winner,rebuy:+values.rebuy,reentries:+values.reentries,addon:+values.addon});
 sheet(name(p),'<p>'+status(p)+' · '+position(p)+'</p>');
 if(p.status==='pending')action('Подтвердить заявку',()=>booking('confirm'),'primary');
 else{
  if(!p.attended&&eventData.canCheckIn)action('Отметить явку',()=>booking('attend'),'primary');
  if(!eventData.canCheckIn)editor.insertAdjacentHTML('beforeend','<p>Явку можно отметить за час до старта.</p>');
  if(!x?.out)action(p.position?'Пересадить':'Выбрать место',()=>move(p));
  if(x){
   editor.insertAdjacentHTML('afterbegin','<p>Нокауты · '+x.knockouts+'</p>');
   action('Реэнтри, ребаи и аддон',()=>sheet(name(p),
    number('reentries','Реэнтри',x.reentries,0,9999)+number('rebuy','Ребаи',x.rebuy,0,9999)+number('addon','Фишки за аддон',x.addon,0,100000000)+save('Сохранить'),v=>account(x.out,v)));
   action(x.out?'Вернуть в игру':'Отметить выбывание',()=>{
    if(x.out){
     if(confirm('Вернуть игрока и отменить последний нокаут? Для повторного входа увеличьте число реэнтри.'))account(false);
     return
    }
    const rivals=eligible().filter(q=>q.id!==id&&q.attended);
    if(!rivals.length){$('#error').textContent='Последний игрок остаётся победителем.';return}
    sheet('Выбывание · '+p.label,'<label>Кто выбил игрока?<select name="winner"><option value="">Не начислять нокаут</option>'+
     rivals.map(q=>'<option value="'+q.id+'">'+esc(name(q))+'</option>').join('')+'</select></label><p>Место за столом освободится.</p>'+save('Подтвердить выбывание'),v=>account(true,x,v.winner))
   });
   action('Снять явку',()=>{if(confirm('Снять явку и удалить учёт фишек и выбывания?'))booking('undo')},'danger')
  }
 }
 if(!p.attended)action('Отменить заявку',()=>{if(confirm('Отменить заявку игрока?'))booking('cancel')},'danger')
}
const arrange=(action,fields={})=>send('seating',{revision:eventData.layout.revision,action,...fields});
$('#auto').onclick=()=>{if(confirm('Рассадить всех подтверждённых игроков заново? Ручная рассадка изменится.'))arrange('auto')};
$('#fill').onclick=()=>arrange('fill');
$('#layout').onclick=()=>{
 const {count,size}=eventData.layout;
 sheet('Настройка столов',number('count','Столов',count,1,100)+number('size','Мест за столом',size,2,10)+save('Сохранить'),v=>arrange('layout',{count:+v.count,size:+v.size}))
};
function move(p){
 const {count,size}=eventData.layout;
 sheet(name(p),'<label>Стол<select name="table">'+numbers(count).map(n=>'<option>'+n+'</option>').join('')+'</select></label><label>Место<select name="seat"></select></label>'+save('Посадить'),v=>{
  const table=+v.table,seat=+v.seat,other=occupant(table,seat);
  arrange(other?'swap':'move',{id:p.id,table,seat,other:other?.id})
 });
 const {table,seat}=editor.elements,ok=editor.querySelector('.primary');
 seat.onchange=()=>{
  ok.disabled=!seat.value;
  ok.textContent=!seat.value?'Нет доступных мест':occupant(+table.value,+seat.value)?'Поменять местами':p.position?'Пересадить':'Посадить'
 };
 table.onchange=()=>{
  seat.innerHTML=numbers(size).map(n=>{
   const other=occupant(+table.value,n);
   return '<option value="'+n+'" '+(other&&(!p.position||other===p)?'disabled':'')+'>'+n+' · '+esc(other?name(other):'Свободно')+'</option>'
  }).join('');
  const free=[...seat.options].find(o=>!occupant(+table.value,+o.value));
  if(free)seat.value=free.value;
  seat.onchange()
 };
 table.value=p.position?.table||+$('#table').value||1;table.onchange();
 if(p.position)action('Освободить место',()=>arrange('remove',{id:p.id}),'danger')
}
function assign(seat){
 const table=+$('#table').value,group=eligible().sort((a,b)=>Number(!!a.position)-Number(!!b.position));
 if(!group.length)return notify('Сначала подтвердите заявки');
 sheet('Стол '+table+' · место '+seat,'<label>Игрок<select name="id">'+group.map(p=>'<option value="'+p.id+'">'+esc(name(p)+' · '+position(p))+'</option>').join('')+'</select></label>'+save('Посадить'),v=>arrange('move',{id:v.id,table,seat}))
}
for(const el of all('#waiting,#places,#list'))el.onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 const p=people().find(p=>p.id===b.dataset.id);
 if(!p)return assign(+b.dataset.place);
 if(page==='players')player(p);else move(p)
};
function poll(){if(!stopped&&!document.hidden)client.send()}
window.onhashchange=()=>location.reload();
document.onvisibilitychange=()=>{if(!document.hidden){poll();refresh()}};
draw();poll();refresh();setInterval(poll,700);setInterval(draw,250);
setInterval(()=>{if(!document.hidden&&page!=='timer')refresh()},3500);
