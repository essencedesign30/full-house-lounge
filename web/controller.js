import {getPlayer,makePortrait,saveAppearance,availableFrame} from './player.js';
const sidePreset=(name='allin')=>name==='split'?{button:1,unit:'1',players:[{contribution:'3',folded:false,rank:1},{contribution:'8',folded:false,rank:2},{contribution:'7',folded:false,rank:2},{contribution:'6',folded:true,rank:4},{contribution:'3',folded:true,rank:5}]}:{button:3,unit:'1',players:[{contribution:'3000',folded:false,rank:1},{contribution:'8000',folded:false,rank:3},{contribution:'8000',folded:false,rank:2}]};
const tablePreset=(example=false)=>example?{stage:4,board:['3s','8s','Qh','2d',null],players:[['Js','7s'],['Qc','Kd']],picker:null,suit:'s'}:{stage:3,board:[null,null,null,null,null],players:[[null,null],[null,null]],picker:null,suit:'s'};
const amount=value=>typeof value==='string'&&/^\d+$/.test(value)?Number(value):null;
export function createController(paint) {
 let token=null,state={page:'loading',catalog:[],lesson:null,progress:null,result:null,busy:false,error:'',mode:'local-development',calculator:{tab:'pot-odds',odds:{potBefore:'12000',opponentBet:'6000',callCost:'6000'},side:sidePreset(),table:tablePreset(),result:null,error:''}};
 let pending=null,sequence=0;
 const update=patch=>{state={...state,...patch};paint(state,actions);};
 async function request(path,options={}){
  const response=await fetch('/api/'+path,{...options,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(options.headers??{})}});
  if(!response.ok){const payload=await response.json().catch(()=>null);const error=new Error('API '+response.status);error.status=response.status;error.club=payload?.error==='CLUB'?payload.message:null;error.calculation=payload?.error==='INVALID_CALCULATION'?payload.message:null;throw error;}return response.json();
 }
 async function load(){
  token=null;update({page:'loading',error:''});
  try{
   const health=await request('health');update({desktop:health.desktop===true,mode:health.mode,player:getPlayer(),member:null});
   if(health.mode==='telegram'){
    const mini=globalThis.Telegram?.WebApp,initData=mini?.initData;
    if(!initData)throw new Error('TELEGRAM_REQUIRED');
    const session=await request('auth/telegram',{method:'POST',body:JSON.stringify({initData})});token=session.token;update({player:getPlayer(session.player)});
    mini.ready();
   }
   const [catalog,progress]=await Promise.all([request('catalog'),request('progress')]);update({catalog:catalog.lessons,progress});await loadClub(false,{screen:'list',fromProfile:false});
   if(location.hash==='#frames'&&state.member)nav('frames');
  }catch(e){update({page:'load-error',error:state.mode==='telegram'?'Вход не подтверждён. Открой приложение заново из Telegram.':'Не удалось загрузить приложение. Проверь локальный сервер.'});}
 }
 function nav(page){
  if(state.busy)return;sequence++;pending=null;
  if(page==='frames'){
   if(location.hash!=='#frames')history.replaceState(history.state,'','#frames');
   return update({page,club:null,appearanceOpen:false,framePreview:null,photoMessage:'',error:''});
  }
  if(location.hash==='#frames')history.replaceState(history.state,'',location.pathname+location.search);
  if(page==='club')return loadClub(false,{screen:'list',fromProfile:false});
  update({page,lesson:null,result:null,club:null,appearanceOpen:false,photoMessage:'',error:''});
  if(page==='profile'&&state.mode==='local-development')void actions.refreshMember();
 }
 function clubPage(patch){
  if(state.busy)return;
  update({club:{...state.club,notice:'',confirm:null,...patch},error:''});
 }
 async function loadClub(managing=false,patch={},command=null){
  if(state.busy)return;
  const previous=state.club?.managing===managing?state.club:null;
  const base={screen:'list',...previous,confirm:null,notice:'',managing};
  update({page:'club',club:base,busy:true,error:''});
  try{
   const suffix=managing?'/manage':'';
   const [{clubView},data]=await Promise.all([import('./club.js'),request('club'+suffix+(command?'/'+command.path:''),command?{method:'POST',body:JSON.stringify(command.body)}:{})]);
   update({busy:false,member:memberOf(data),club:{...base,...patch,data,view:clubView,receivedAt:Date.now()}});
  }catch(e){
   const expired=e.status===401||e.status===403;
   update({busy:false,club:expired?{screen:'list',managing:false}:base,error:e.club??(e.status===401?'Сессия истекла. Открой приложение заново.':'Нет ответа от клуба. Обнови расписание и проверь статус.')});
   requestAnimationFrame(()=>document.querySelector('[role=alert]')?.scrollIntoView({block:'center'}));
  }
 }
 async function open(id,page='demo',result=null){
  if(state.busy||!id)return;const seq=++sequence;pending=null;update({busy:true,error:''});
  try{const lesson=await request('lesson/'+encodeURIComponent(id));if(seq!==sequence)return;update({page,lesson,result,busy:false});}
  catch(e){if(seq===sequence)update({busy:false,error:e.status===401?'Сессия истекла. Открой приложение заново.':'Не удалось открыть урок. Попробуй снова.'});}
 }
 async function choose(action){
  if(state.busy||state.page!=='practice')return;
  const s=state.lesson.practice,allowed=s.legalActions??s.choices.map(c=>c.id);
  if(!allowed.includes(action))return;
  if(!pending||pending.action!==action)pending={attemptId:crypto.randomUUID(),scenarioId:s.id,version:s.version,action};
  update({busy:true,error:''});
  try{
   const result=await request('attempt',{method:'POST',body:JSON.stringify(pending)});pending=null;
   let previous=state.progress;
   try{previous=await request('progress');}catch{previous={...previous,lastResult:result};}
   update({page:'result',result,progress:previous,busy:false});
  }catch(e){update({busy:false,error:e.status===401?'Сессия истекла. Открой приложение заново.':'Не удалось сохранить ответ. Повтори то же действие — двойной записи не будет.'});}
 }
 function editCalc(patch){if(state.busy)return;update({calculator:{...state.calculator,...patch,result:null,error:''}});}
 function editTable(patch,invalidate=true){if(state.busy)return;const calc=state.calculator;update({calculator:{...calc,table:{...calc.table,...patch},...(invalidate?{result:null,error:''}:{})}});}
 function selectTableCard(card){
  const t=state.calculator.table,p=t.picker;if(state.busy||!p)return;
  const old=p.kind==='board'?t.board[p.index]:t.players[p.player]?.[p.index];
  if(card!==null&&(!/^[2-9TJQKA][shdc]$/.test(card)||card!==old&&[...t.board,...t.players.flat()].includes(card)))return;
  const patch=p.kind==='board'?{board:t.board.map((v,i)=>i===p.index?card:v)}:{players:t.players.map((hand,i)=>i===p.player?hand.map((v,j)=>j===p.index?card:v):hand)};
  editTable({...patch,picker:null});
 }
 async function calculate(){
  if(state.busy||state.page!=='calculator')return;
  const c=state.calculator,body=c.tab==='pot-odds'?Object.fromEntries(Object.entries(c.odds).map(([k,v])=>[k,amount(v)])):c.tab==='table'?{board:c.table.board.slice(0,c.table.stage),players:c.table.players}:{button:c.side.button,unit:amount(c.side.unit),players:c.side.players.map(p=>({contribution:amount(p.contribution),folded:p.folded,rank:p.folded?null:p.rank}))};
  update({busy:true,calculator:{...c,result:null,error:''}});
  try{const result=await request('calculator/'+c.tab,{method:'POST',body:JSON.stringify(body)});update({busy:false,calculator:{...state.calculator,result,error:''}});}
  catch(e){update({busy:false,calculator:{...state.calculator,result:null,error:e.calculation??(e.status===401?'Сессия истекла. Открой приложение заново.':'Не удалось выполнить расчёт. Проверь подключение.')}});}
 }
 function appearance(patch){
  if(patch.frame&&!availableFrame(patch.frame,state.progress,state.member,state.player))return;
  try{update({player:saveAppearance(state.player,patch),photoMessage:'Сохранено на этом устройстве.'});}
  catch{update({photoMessage:'Не удалось сохранить. Проверь доступ к хранилищу браузера.'});}
 }
 async function photo(file){
  if(!file||state.busy)return;
  update({busy:true,photoMessage:'Подготовка фото…'});
  try{appearance({avatar:await makePortrait(file)});}
  catch(e){update({photoMessage:e.message});}
  finally{update({busy:false});}
 }
 const memberOf=data=>({standing:data.standing,events:data.events.filter(t=>t.mine).map(({mine,finishedAt,rules,startsAt})=>({mine,finishedAt,rules,startsAt}))});
 const actions={
  async desktopCode(){
   try{
    const {code}=await request('desktop/code',{method:'POST',body:'{}'});
    alert('Введите код '+code+' на '+location.origin+'/admin в течение двух минут. Никому его не сообщайте.');
   }catch{alert('Не удалось получить код. Откройте мини-апп заново.')}
  },
  async refreshSeating(){
   if(state.busy||state.page!=='club'||state.club?.managing||state.club?.confirm||!['event','list'].includes(state.club?.screen))return;
   const previous=state.club;
   try{
    const data=await request('club');
    if(state.club!==previous||state.busy)return;
    const positions=events=>JSON.stringify(events.filter(t=>t.mine?.position).map(t=>[t.id,t.mine.position,t.finishedAt]));
    if(positions(data.events)!==positions(previous.data?.events??[]))
     update({member:memberOf(data),club:{...previous,data,receivedAt:Date.now()}});
   }catch{ /* Keep the last confirmed assignment until the preview reconnects. */ }
  },
  async refreshMember(){
   if(state.page!=='profile'||state.busy)return;
   try{
    const member=memberOf(await request('club'));
    if(state.page==='profile'&&JSON.stringify(member)!==JSON.stringify(state.member))update({member});
   }catch{ /* Keep the last known standings while offline. */ }
  },
  previewFrame(id){if(state.page==='frames')update({framePreview:id,photoMessage:''});},
  applyFrame(){if(state.page==='frames'&&state.framePreview)appearance({frame:state.framePreview});},
  appearance,photo,toggleAppearance(){update({appearanceOpen:!state.appearanceOpen,photoMessage:''});},
  load,nav,clubPage,loadClub,home:()=>nav('home'),
  start(id){return open(id??state.progress.recommendedLessonId??state.catalog[0]?.id);},
  direct(id){return open(id,'practice');},
  practice(){pending=null;update({page:'practice',error:'',result:null});},
  last(){const r=state.progress?.lastResult;if(r){const id=r.lessonId??state.catalog.find(l=>l.scenarioId===r.scenarioId)?.id;return open(id,'result',r);}},
  next(){const id=state.progress?.recommendedLessonId;if(id)return open(id);nav('home');},
  choose,calculate,
  calcTab(tab){editCalc({tab,table:{...state.calculator.table,picker:null}});},
  calcOdds(key,value){editCalc({odds:{...state.calculator.odds,[key]:value}});},
  calcSide(key,value){editCalc({side:{...state.calculator.side,[key]:value}});},
  calcPlayer(i,key,value){editCalc({side:{...state.calculator.side,players:state.calculator.side.players.map((p,j)=>i===j?{...p,[key]:value}:p)}});},
  calcCount(n){if(!Number.isInteger(n)||n<2||n>10)return;const side=state.calculator.side,players=Array.from({length:n},(_,i)=>({...side.players[i]??{contribution:'1000',folded:false,rank:i+1},rank:Math.min(side.players[i]?.rank??i+1,n)}));editCalc({side:{...side,players,button:Math.min(side.button,n)}});},
  calcPreset(name){editCalc({side:sidePreset(name)});},
  tableStage(stage){if([0,3,4,5].includes(stage))editTable({stage,picker:null});},
  tableOpenSlot(kind,index,player){const t=state.calculator.table;if(kind==='board'?(index<0||index>=t.stage):(kind!=='player'||player<0||player>=t.players.length||index<0||index>1))return;const card=kind==='board'?t.board[index]:t.players[player][index];editTable({picker:{kind,index,player},suit:card?card[1]:t.suit},false);},
  tableSuit(suit){if('shdc'.includes(suit))editTable({suit},false);},
  tableClosePicker(){editTable({picker:null},false);},
  tableChooseCard:selectTableCard,
  tableAdd(){const t=state.calculator.table;if(t.players.length<10)editTable({players:[...t.players,[null,null]],picker:null});},
  tableRemove(i){const t=state.calculator.table;if(i>0&&i<t.players.length&&t.players.length>2)editTable({players:t.players.filter((_,j)=>i!==j),picker:null});},
  tablePreset(example){editCalc({table:tablePreset(example)});}
 };
 window.addEventListener('hashchange',()=>{
  if(location.hash==='#frames'&&state.member)nav('frames');
  else if(state.page==='frames')nav('profile');
 });
 paint(state,actions);void load();return actions;
}
