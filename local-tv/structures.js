if(connected){
 const picker=document.createElement('label');
 picker.innerHTML='Структура блайндов<div class="row"><select id="structureChoice" style="min-width:0;flex:1"></select><button type="button" title="Шаблоны блайндов">'+icons.Layers+'</button></div><small id="structureInfo"></small>';
 $('#create .outline').before(picker);
 const select=$('#structureChoice');
 let items=[];
 const summary=rows=>rows.filter(r=>!r.rest).length+' ур. · '+rows.filter(r=>r.rest).length+' пер. · '+rows.reduce((n,r)=>n+r.min,0)+' мин';
 const chosen=()=>items.find(t=>t.id===select.value);
 const options=()=>{
  const current=select.value;
  select.replaceChildren(new Option('Стандартная · 20 минут','0'),new Option('Турбо · 10 минут','1'),...items.map(t=>new Option(t.title,t.id)));
  if([...select.options].some(o=>o.value===current))select.value=current;
  if(edit>=0&&data.events[edit]?.raw?.rules.structure){
   const t=data.events[edit].raw.rules.structure;
   select.add(new Option(t.title,'snapshot'));select.value='snapshot'
  }
  select.disabled=edit>=0;
  $('#structureInfo').textContent=chosen()?summary(chosen().rows):select.disabled?'Структура закреплена за турниром':'';
 };
 window.updateStructures=list=>{
  if(JSON.stringify(items)===JSON.stringify(list))return;
  items=list;options();paint()
 };
 window.structureLibrary=()=>items;
 window.structureFields=()=>{
  const t=chosen();return t?{structureId:t.id,structureRevision:t.revision}:{}
 };
 const originalFill=fill;
 fill=(e,i=-1)=>{originalFill(e,i);select.value=String(e.level);options()};
 select.onchange=()=>{$('#structure').selectedIndex=chosen()?0:Number(select.value);options();paint()};
 $('#structure').onchange=()=>{if(edit<0&&!chosen()){select.value=String($('#structure').selectedIndex);options()}paint()};
 const use=t=>{dlg.close();if(edit>=0)resetForm();select.value=t.id;select.onchange();select.focus()};
 const oldList=templates,oldEditor=template;
 templates=()=>{
  modal('Шаблоны блайндов','<div id="library"></div><button class="red" id="newStructure">+ Создать шаблон</button><button id="legacy">Локальные шаблоны турниров</button>');
  $('#legacy').onclick=()=>{
   oldList();
   $('#body').querySelectorAll('.item').forEach((el,i)=>el.lastElementChild.onclick=()=>oldEditor(i));
   $('#body').lastElementChild.onclick=()=>oldEditor()
  };$('#newStructure').onclick=()=>editor();
  if(!items.length)$('#library').textContent='Создайте первый шаблон с уровнями и перерывами.';
  items.forEach(t=>$('#library').append(entry(t)))
 };
 function entry(t){
  const el=document.createElement('div');el.className='item';
  el.innerHTML='<button style="text-align:left;overflow-wrap:anywhere;flex:1">'+esc(t.title)+'<small style="display:block">'+summary(t.rows)+'</small></button><button title="Изменить">'+icons.Pencil+'</button><button title="Копировать">'+icons.Copy+'</button>';
  const [choose,change,copy]=el.querySelectorAll('button');
  choose.onclick=()=>use(t);change.onclick=()=>editor(t);copy.onclick=()=>editor(t,true);return el
 }
 const previousPaint=paint;
 $('#structure').closest('.box').querySelector('h3').textContent='Базовые правила';
 $('#structure').options[0].text='Стандарт · 20 000 фишек';
 $('#structure').options[1].text='Турбо · 10 000 фишек';
 paint=()=>{
  previousPaint();
  const current=chosen()||data.events[edit]?.raw?.rules.structure;
  if(current){
   let n=0;
   $('#levels').innerHTML='<table><tr><th>Этап<th>Блайнды<th>Анте<th>Время</tr>'+current.rows.slice(0,3).map(r=>'<tr><td>'+(r.rest?'Перерыв':++n)+'<td>'+(r.rest?'—':r.sb+' / '+r.bb)+'<td>'+(r.ante||'—')+'<td>'+r.min+' мин</tr>').join('')+'</table>'
  }
  const box=$('#tpl');box.replaceChildren(...items.slice(0,3).map(entry));
  if(!items.length)box.textContent='Сохраните уровни и перерывы для следующих турниров.'
 };
 picker.querySelector('button').onclick=templates;
 template=()=>editor();
 function editor(t,copy=false){
  const editing=t&&!copy;
  const rows=structuredClone(t?.rows||[{sb:100,bb:200,ante:0,min:20},{sb:200,bb:400,ante:0,min:20},{rest:true,min:10},{sb:300,bb:600,ante:600,min:20}]);
  modal(editing?'Изменить шаблон':'Новый шаблон',`<form id="structureEditor">
   <label>Название<input id="structureTitle" required maxlength="45" placeholder="Например, Пятничный турбо"></label>
   <div class="stageLine"><span>Этап</span><span>SB</span><span>BB</span><span>Анте</span><span>Мин</span></div>
   <div id="stageRows"></div>
   <div class="row"><button type="button" class="outline" id="plusLevel">+ Уровень</button><button type="button" class="outline" id="plusBreak">+ Перерыв</button><span class="push" id="stageTotal"></span></div>
   <p id="stageError" role="alert"></p>
   <div class="row">${editing?'<button type="button" id="deleteStructure">Удалить</button>':''}<button type="button" class="push" id="cancelStructure">Отмена</button><button class="red" id="saveStructure">Сохранить шаблон</button></div></form>`);
  $('#structureTitle').value=(t?.title||'')+(copy?' · копия':'');
  const box=$('#stageRows'),total=()=>$('#stageTotal').textContent=summary(rows);
  function draw(){
   let level=0;
   box.innerHTML=rows.map((r,i)=>'<div class="stageLine '+(r.rest?'pauseStage':'')+'"><b>'+(r.rest?'Перерыв':'Ур. '+ ++level)+'</b>'+['sb','bb','ante','min'].map(k=>r.rest&&k!=='min'?'<span>—</span>':'<input type="number" aria-label="'+k+' '+(i+1)+'" data-field="'+k+'" min="'+(k==='ante'?0:1)+'" max="'+(k==='min'?99:9999999)+'" required value="'+(r[k]??'')+'">').join('')+'<div>'+['ArrowUp','ArrowDown','Trash2'].map((key,j)=>'<button type="button" title="'+['Выше','Ниже','Удалить этап'][j]+'" data-step="'+j+'" '+((!i&&!j||i===rows.length-1&&j===1||rows.length===1&&j===2)?'disabled':'')+'>'+icons[key]+'</button>').join('')+'</div></div>').join('');
   total()
  }
  const index=el=>[...box.children].indexOf(el.closest('.stageLine'));
  box.oninput=e=>{rows[index(e.target)][e.target.dataset.field]=e.target.value===''?null:+e.target.value;total()};
  box.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   const i=index(b),step=+b.dataset.step;
   if(step===2)rows.splice(i,1);else{const j=i+(step?1:-1);[rows[i],rows[j]]=[rows[j],rows[i]]}
   draw()
  };
  $('#plusLevel').onclick=()=>{const r=rows.filter(x=>!x.rest).at(-1);rows.push({sb:r?.bb||100,bb:(r?.bb||100)*2,min:r?.min||20,ante:r?.ante||0});draw();box.scrollTop=box.scrollHeight};
  $('#plusBreak').onclick=()=>{rows.splice(rows.length-1,0,{rest:true,min:10});draw();box.scrollTop=box.scrollHeight};
  $('#cancelStructure').onclick=templates;
  let saving=false;
  async function submit(action){
   if(saving)return;saving=true;
   const title=$('#structureTitle').value.trim(),error=$('#stageError');
   try{
    await clubDesk.requestClub('/structures',{action,title,rows,...(editing?{id:t.id,revision:t.revision}:{})});
    if(action!=='delete'&&edit<0)use(items.find(s=>s.title===title));else dlg.close();
    toast(action==='delete'?'Шаблон удалён':'Шаблон сохранён')
   }catch(e){error.textContent=e.message}finally{saving=false}
  }
  if(editing)$('#deleteStructure').onclick=()=>{if(confirm('Удалить шаблон? Созданные турниры сохранят свою структуру.'))submit('delete')};
  $('#structureEditor').onsubmit=e=>{e.preventDefault();submit(editing?'edit':'create')};draw()
 }
 options();paint()
}
