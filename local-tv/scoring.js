 const scoreRevisions=()=>Object.fromEntries(present().map(p=>[p.id,p.revision]));
 function projected(f,n,place,ko){
  if(!place)return null;
  const cents=v=>Math.round(v*100);
  return (cents(f.base)+(n-place)*cents(f.beaten)+cents(f.knockout)*ko+cents(f.bonuses[place-1]??0))/100
 }
 const pointsFor=p=>finished()?p.stats?.points:projected(event.raw.scoring.formula,event.raw.attended,p.seat?.place,p.seat?.knockouts??0);
 function scoringBar(){
  const t=event.raw,f=t.scoring.formula;
  const missing=present().filter(p=>!(finished()?p.stats?.place:p.seat?.place)).length;
  if(t.publishedAt&&!t.scoring.revision)return '';
  return '<div class="scoreBar"><div><strong>Формула рейтинга</strong><p>'+
   num(f.base)+' за участие · '+num(f.beaten)+' за каждого опережённого игрока · '+num(f.knockout)+' за нокаут'+
   (f.bonuses.length?' · Бонусы за места: '+f.bonuses.slice(0,5).map(num).join(' / ')+(f.bonuses.length>5?'…':''):'')+
   '</p>'+(missing?'<small>Без места: '+missing+'. '+(finished()?'Внесите места вручную.':'Места определятся по порядку выбывания.')+'</small>':'')+'</div>'+
   button(t.publishedAt?'Посмотреть формулу':'Настроить формулу','editScoring()')+'</div>'
 }
 window.editScoring=()=>{
  const t=event.raw,rules=t.scoring,locked=!!t.publishedAt,done=finished();
  const field=(id,label,v)=>'<label>'+label+'<input name="'+id+'" type="number" min="0" max="100000" step="0.01" value="'+v+'" required></label>';
  modal('Формула рейтинга','<form id="scoreForm"><div class="scoreGrid"><div><fieldset '+(locked?'disabled':'')+'>'+
   field('base','За участие',rules.formula.base)+field('beaten','За каждого опережённого игрока',rules.formula.beaten)+field('knockout','За нокаут',rules.formula.knockout)+
   '<h3>Бонусы за места</h3><div id="bonuses"></div>'+
   (locked?'':'<div class="row"><button type="button" id="morePrize">+ Место</button><button type="button" id="lessPrize">Убрать последнее</button></div><button type="button" id="fromClub">Загрузить формулу клуба</button>')+
   '</fieldset></div><div><h3>Предпросмотр очков</h3><p class="muted" id="scoreHint"></p><div id="scoreSample"></div><p class="muted" id="scoreExample"></p></div></div>'+
   (!locked&&rules.canSetDefault?'<label class="scoreCheck"><input type="checkbox" name="useForNew"> Использовать и для новых турниров клуба</label>':'')+
   '<p id="issue" class="issue"></p>'+(locked?'<p>Итоги опубликованы. Формула зафиксирована.</p>':'<button class="red">'+(done?'Сохранить и пересчитать черновик':'Сохранить формулу турнира')+'</button>')+'</form>');
  const form=$('#scoreForm'),fields=form.elements,box=$('#bonuses');
  function add(v){box.insertAdjacentHTML('beforeend',field('bonus',(box.children.length+1)+' место',v))}
  function load(f){
   for(const k of ['base','beaten','knockout'])fields[k].value=f[k];
   box.replaceChildren();f.bonuses.forEach(add);preview()
  }
  function formula(){return {base:+fields.base.value,beaten:+fields.beaten.value,knockout:+fields.knockout.value,bonuses:[...box.querySelectorAll('input')].map(i=>+i.value)}}
  const roster=present().map(p=>({label:p.label,place:done?p.stats?.place:p.seat?.place,ko:(done?p.stats?.knockouts:p.seat?.knockouts)??0})).sort((a,b)=>(a.place||999)-(b.place||999));
  function preview(){
   const f=formula(),n=roster.length||9,example=!roster.some(r=>r.place);
   const rows=example?Array.from({length:Math.min(5,n)},(_,i)=>({label:'Пример',place:i+1,ko:i===0?2:0})):roster;
   $('#scoreHint').textContent=(example?'Пример для состава из ':'По явке · ')+n+'. Очки за участие, опережение, нокауты и место складываются.';
   $('#scoreSample').innerHTML='<table><thead><tr><th>Место<th>Игрок<th>KO<th>Очки</tr></thead><tbody>'+rows.map(r=>'<tr><td>'+val(r.place)+'<td>'+esc(r.label)+'<td>'+r.ko+'<td><b>'+val(projected(f,n,r.place,r.ko))+'</b></tr>').join('')+'</tbody></table>';
   const a=rows[0];
   $('#scoreExample').textContent='Место '+a.place+' · '+num(f.base)+' + '+(n-a.place)+' × '+num(f.beaten)+' + '+a.ko+' × '+num(f.knockout)+' + '+num(f.bonuses[a.place-1]||0)+' = '+num(projected(f,n,a.place,a.ko));
   if(!locked){$('#morePrize').disabled=box.children.length>=200;$('#lessPrize').disabled=!box.children.length}
  }
  load(rules.formula);
  if(locked)return;
  form.oninput=preview;
  $('#morePrize').onclick=()=>{add(0);box.lastElementChild.firstElementChild.focus();preview()};
  $('#lessPrize').onclick=()=>{box.lastElementChild.remove();preview()};
  $('#fromClub').onclick=()=>load(rules.club);
  form.onsubmit=e=>{
   e.preventDefault();
   if(done&&!confirm('Пересчитать очки всех игроков с местами? Это заменит и очки, внесённые вручную в черновик.'))return;
   send('scoring',{revision:t.revision,formulaRevision:rules.revision,clubRevision:rules.clubRevision,formula:formula(),useForNew:!!fields.useForNew?.checked,recalculate:done,revisions:scoreRevisions()})
  }
 };
 function setupAutoScore(p){
  if(event.raw.publishedAt&&!event.raw.scoring.revision)return;
  const form=$('#seat'),f=form.elements;
  const current=projected(event.raw.scoring.formula,event.raw.attended,+f.place.value,+f.knockouts.value);
  const automatic=p.stats?.points==null||current===p.stats.points;
  $('#seat .two').insertAdjacentHTML('afterend','<label class="scoreCheck"><input type="checkbox" name="automatic" '+(automatic?'checked':'')+'> Рассчитывать очки по формуле</label>');
  function update(){
   f.points.readOnly=f.automatic.checked;
   if(f.automatic.checked)f.points.value=projected(event.raw.scoring.formula,event.raw.attended,+f.place.value,+f.knockouts.value)??'';
  }
  form.oninput=update;update()
 }
 window.creditBust=i=>{
  const p=players()[i],x=extra(p);
  if(x.out){if(confirm('Вернуть игрока и отменить последний нокаут? Для повторного входа увеличьте число реэнтри.'))storeSeat(p,{...x,out:false});return}
  const rivals=present().filter(q=>q.id!==p.id&&!extra(q).out);
  if(!rivals.length)return toast('Последний игрок остаётся победителем.');
  modal('Выбывание · '+p.label,'<form id="eliminate"><label>Кто выбил игрока?<select name="winner"><option value="">Не начислять нокаут</option>'+
   rivals.map(q=>'<option value="'+q.id+'">'+esc(seatLabel(q))+'</option>').join('')+'</select></label><p>Место за столом освободится.</p><p id="issue" class="issue"></p><button class="red">Подтвердить выбывание</button></form>');
  $('#eliminate').onsubmit=e=>{e.preventDefault();storeSeat(p,{...x,out:true,winner:e.target.elements.winner.value})}
 };
 window.clubStandings=async()=>{
  modal('Рейтинг клуба','<div id="clubScores">Загрузка…</div>');
  const root=$('#clubScores');
  try{
   const res=await clubFetch('');
   if(!res.ok)throw Error();
   const {ranking}=await res.json();
   if(!root.isConnected)return;
   root.innerHTML='<label>Период<select id="rankPeriod"></select></label><p class="muted">Учитываются только опубликованные итоги. Месяц определяется по дате старта турнира в Астрахани.</p><div id="rankList"></div>';
   const picker=$('#rankPeriod');
   for(const {key} of ranking)picker.add(new Option(key==='all'?'За всё время':new Date(key+'-15').toLocaleDateString('ru-RU',{year:'numeric',month:'long'}),key));
   picker.onchange=()=>{
    const list=ranking[picker.selectedIndex].players;
    $('#rankList').innerHTML=list.length?'<table><thead><tr><th>Место<th>Игрок<th>Турниры<th>Победы<th>Очки</tr></thead><tbody>'+
     list.map(r=>'<tr><td>'+r.rank+'<td>'+esc(r.name)+'<td>'+r.games+'<td>'+r.wins+'<td><b>'+num(r.points)+'</b></tr>').join('')+'</tbody></table>':'<p>За этот период ещё нет опубликованных результатов.</p>'
   };
   picker.onchange()
  }catch{root.textContent='Не удалось загрузить рейтинг. Попробуйте ещё раз.'}
 };
