if(connected){
 const names={owner:'Владелец',administrator:'Администратор',manager:'Менеджер',player:'Игрок'};
 const navAccess=$('nav button[onclick="info(8)"]');
 navAccess.onclick=async()=>{
  modal('Роли и доступ','<div id="accessPanel">Загрузка…</div>');
  const panel=$('#accessPanel');
  const request=async change=>{
   const res=await clubFetch('/access',change?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(change)}:{});
   const data=await res.json();
   if(!res.ok)throw Error(data.message||'Не удалось загрузить список.');
   return data
  };
  function render({accounts,history,demo},query=''){
   panel.innerHTML='<p>Менеджер и администратор управляют турнирами, игроками и ТВ. Только владелец назначает роли.</p>'+
    (demo?'<p class="demoNote">Локальная база · изменения доступны только на этом компьютере.</p>':'')+
    '<div class="row"><input type="search" aria-label="Поиск аккаунта" placeholder="Имя, ник или Telegram ID"><button id="refreshAccess">Обновить</button></div><div id="accountRows"></div><details><summary>История изменений · '+history.length+'</summary><div id="accessLog"></div></details><p role="status"></p>';
   const input=panel.querySelector('input'),status=panel.querySelector('[role=status]');
   input.value=query;
   const label=id=>accounts.find(p=>p.id===id)?.name||id;
   for(const h of history){
    const row=document.createElement('p');
    row.textContent=new Date(h.changed_at).toLocaleString('ru-RU')+' · '+label(h.actor)+' → '+label(h.account)+' ('+h.account+') · '+names[h.previous_role]+' → '+names[h.next_role];
    panel.querySelector('#accessLog').append(row)
   }
   async function load(change){
    panel.inert=true;
    try{render(await request(change),input.value);if(change)toast('Роль сохранена')}
    catch(e){status.textContent=e.message}
    finally{panel.inert=false}
   }
   panel.querySelector('#refreshAccess').onclick=()=>load();
   function draw(){
    const list=panel.querySelector('#accountRows');list.replaceChildren();
    const term=input.value.trim().replace(/^@/,'').toLowerCase();
    for(const p of accounts.filter(p=>[p.id,p.name,p.nickname].join(' ').toLowerCase().includes(term)).sort((a,b)=>Number(b.locked)-Number(a.locked)||Number(a.role==='player')-Number(b.role==='player'))){
     const row=document.createElement('div');row.className='accessRow';
     const identity=document.createElement('div'),detail=document.createElement('small');
     identity.textContent=p.name+(p.self?' · вы':'');
     detail.textContent=(p.nickname&&p.nickname!==p.name?'@'+p.nickname+' · ':'')+p.id.replace(/^tg:/,'Telegram ID ');
     identity.append(detail);row.append(identity);
     if(p.locked){const role=document.createElement('b');role.textContent=names[p.role];row.append(role)}
     else{
      const select=document.createElement('select'),save=document.createElement('button');
      select.setAttribute('aria-label','Роль · '+p.name);
      for(const key of ['player','manager','administrator'])select.add(new Option(names[key],key));
      select.value=p.role;save.disabled=true;save.textContent='Сохранить';save.className='outline';
      select.onchange=()=>{save.disabled=select.value===p.role;save.textContent=select.value==='player'&&p.role!=='player'?'Отозвать':'Сохранить'};
      save.onclick=()=>{
       if(confirm(p.name+' ('+p.id+')\n'+names[p.role]+' → '+names[select.value]+'\nТекущие сеансы админки завершатся. Продолжить?'))load({id:p.id,role:select.value,revision:p.revision})
      };
      row.append(select,save)
     }
     list.append(row)
    }
    if(!list.children.length)list.textContent='Аккаунты не найдены'
   }
   input.oninput=draw;draw()
  }
  try{render(await request())}catch(e){panel.textContent=e.message}
 };
}
