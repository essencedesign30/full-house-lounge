// The same server proposal is displayed on desktop and on the mobile controller.
function balancePanel(root,layout,players,open,applyPlan,history,done=false){
 const plans=layout.plans||[],group=players.filter(p=>p.status==='confirmed'&&!p.seat?.out);
 const waiting=group.some(p=>!p.position);
 const label=p=>p.keep===layout.count?'Выровнять столы':p.keep===1?'Финальный стол':'Сократить число столов';
 const names=new Map(players.map(p=>[p.id,p.label]));
 const spot=s=>'Стол '+s.table+', место '+s.seat;
 const moves=list=>list.map(m=>'<div class="balMove"><b>'+esc(names.get(m.id)||'Игрок')+' <small>· '+esc(m.id.slice(0,5))+'</small></b><span>'+spot(m.from)+' → '+spot(m.to)+'</span></div>').join('');
 const closed=(n,k)=>k===n?'':'<p>К закрытию · '+Array.from({length:n-k},(_,i)=>'№'+(k+i+1)).join(', ')+'.</p>';
 const summary=plans.length?(plans[0].keep===layout.count?'Столы заполнены неравномерно':'Можно объединить столы'):
  waiting?'Сначала досадите игроков без места':group.length<2?'Для расчёта нужны хотя бы два игрока':'Столы сбалансированы';
 root.className='balancePanel';
 root.innerHTML='<div>'+(done?'Итоговая рассадка':summary)+'</div>'+
  (plans.length?'<button type="button" class="balReview">Посмотреть план</button>':'')+
  '<button type="button" class="balHistory">История</button>';
 if(plans.length)root.querySelector('.balReview').onclick=()=>{
  open('Балансировка столов','<div id="balPreview">'+(plans.length>1?'<label>Вариант<select id="balMode">'+plans.map((p,i)=>'<option value="'+i+'">'+label(p)+'</option>').join('')+'</select></label>':'')+
   '<div id="balDetails"></div><p>Подтвердите после завершения раздачи. Новые места станут видны игрокам.</p>'+
   '<div id="issue" class="issue"></div><button type="button" class="primary red" id="balConfirm">Подтвердить</button>'+
   '<button type="button" id="balCancel">Отмена</button></div>');
  const mode=$('#balMode');
  function preview(){
   const p=plans[mode?+mode.value:0];
   $('#balDetails').innerHTML='<h3>'+(mode?'Игроков за столами':label(p))+'</h3><div class="balCounts">'+p.before.map((n,i)=>'<span>№'+(i+1)+'　'+n+' → <b>'+(i<p.keep?p.after[i]:'закрыт')+'</b></span>').join('')+'</div>'+
    closed(layout.count,p.keep)+'<h3>Пересадки · '+p.moves.length+'</h3>'+moves(p.moves);
   $('#balConfirm').onclick=()=>applyPlan({action:'balance',revision:layout.revision,token:p.token,confirmed:true})
  }
  if(mode)mode.onchange=preview;
  $('#balCancel').onclick=()=>dlg.close();
  preview()
 };
 root.querySelector('.balHistory').onclick=async()=>{
  open('История пересадок','<div id="balLog">Загрузка…</div>');
  const log=$('#balLog');
  try{
   const data=await history();
   log.innerHTML=data.history.map(e=>'<h3>'+new Date(e.at).toLocaleString('ru-RU')+'</h3>'+closed(e.count,e.keep).replace('К закрытию','Закрыто')+moves(e.moves)).join('')||'<p>Пересадок пока нет.</p>';
   log.insertAdjacentHTML('beforeend','<small>Показаны пересадки за последние 50 изменений рассадки.</small>')
  }catch{log.textContent='Не удалось загрузить историю. Откройте её заново.'}
 }
}
