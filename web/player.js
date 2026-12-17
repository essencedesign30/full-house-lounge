// Telegram supplies the identity after server verification. Custom photos and style
// choices are device-local and scoped to the signed-in player.
const frames=[
 {id:'matrix',name:'Матрица'},
 {id:'gold',name:'Золото'},
 {id:'jade',name:'Сукно'},
 {id:'ruby',name:'Рубин'},
 {id:'crown',name:'Чемпион'}
];
const signatureFrame={id:'ascii',name:'essence ASCII'};
// Only the local preview identity and an explicitly entitled Telegram session
// see the signature. A matching nickname or saved preference grants nothing.
const catalogFor=player=>player?.key==='demo'||player?.signatureFrame===true?[signatureFrame,...frames]:frames;
const key=player=>'fhl.appearance.v1.'+player.key;
export function getPlayer(identity={nickname:'essence',key:'demo',photo:null}){
 let saved={};
 try{saved=JSON.parse(localStorage.getItem(key(identity)))??{};}catch{}
 const avatar=/^data:image\/jpeg;base64,/.test(saved.avatar)?saved.avatar:null;
 return {...identity,avatar,frame:catalogFor(identity).some(f=>f.id===saved.frame)?saved.frame:'gold'};
}
export function saveAppearance(player,patch){
 const updated={...player,...patch};
 localStorage.setItem(key(player),JSON.stringify({frame:updated.frame,avatar:updated.avatar}));
 return updated;
}

export async function makePortrait(file){
 if(!file || !/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>10*1024*1024)
  throw new Error('Выбери JPG, PNG или WebP до 10 МБ.');
 const url=URL.createObjectURL(file);
 try{
  const photo=new Image();
  photo.src=url;
  await photo.decode();
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  canvas.width=canvas.height=320;
  const w=photo.naturalWidth,h=photo.naturalHeight,side=Math.min(w,h);
  ctx.fillStyle='#063c2c';ctx.fillRect(0,0,320,320);
  ctx.drawImage(photo,(w-side)/2,(h-side)/2,side,side,0,0,320,320);
  return canvas.toDataURL('image/jpeg',.9);
 }catch{throw new Error('Не удалось открыть фото. Попробуй другое изображение.');}
 finally{URL.revokeObjectURL(url);}
}

export function career(progress,club){
 const completed=progress.completedCount;
 const games=club?.events.filter(t=>t.finishedAt&&t.rules.kind==='Турнир'&&t.mine?.attended)??[];
 const win=games.some(t=>t.mine.stats?.place===1);
 const level=1+Math.floor(completed/2);
 const max=completed===progress.totalLessons;
 const milestones=[
  ['book','Первый шаг','Заверши первую тему Академии',completed>0],
  ['spade','За столом','Сыграй в турнире до конца',games.length>0],
  ['crown','Чемпион','Займи первое место в турнире',win],
  ['star','Выпускник','Пройди все темы Академии',max]
 ];
 return {level,max,milestones,win};
}

export function availableFrame(id,progress,member,player){
 return catalogFor(player).some(f=>f.id===id)&&(id!=='crown'||career(progress,member).win);
}

// All motifs share the same 120-unit canvas and a clear circular portrait in the centre.
// Original stencil glyphs keep the rain legible on devices without Japanese fonts.
// Each path uses a 6 x 7 grid. The annular clip leaves even a transparent portrait clear.
function matrixArt(h,mini){
 const glyphs=[
  'M0 0h6l-2 2M3 2v2L1 6','M0 1h6v5h-2M3 0L2 4L0 6',
  'M0 0h5L3 4L0 6M2 2l4 4','M0 1h6M3 0v4L1 6',
  'M0 0h5M0 3h6M2 0v6h4','M1 0v3M5 0v4L3 6',
  'M1 0h4v6h-4zM1 5l4-4','M1 2l2-2v6M1 6h4',
  'M0 0h6L2 6','M0 1h5M1 4h5M2 0l2 6',
  'M0 0h5v6h-5M1 3h4','M1 1h5L4 3M2 0v5h4',
  'M0 0l1 2M3 0v2M6 1L4 5L1 6','M0 6L5 0M0 1l2 1',
  'M1 0h4v3h-4zM5 3L2 6','M0 0h5L1 6M2 3l4 3'
 ];
 const path=(d,className,props={})=>h('path',{d,className,...props});
 const rim=(r,width,stroke,dash)=>h('circle',{cx:60,cy:60,r,fill:'none',stroke,strokeWidth:width,strokeDasharray:dash});
 const hole=mini?40:43, count=mini?20:32;
 const disk=r=>'M'+(60-r)+' 60a'+r+' '+r+' 0 1 0 '+2*r+' 0a'+r+' '+r+' 0 1 0 '+(-2*r)+' 0';
 const cut=disk(57)+disk(hole);
 const clipId='rain-band-'+(mini?'small':'large');
 const rain=Array.from({length:15},(_,i)=>{
  const cells=Array.from({length:21},(_,j)=>{
   const rune=glyphs[(7*i+(j%6)*5)%glyphs.length];
   // The glyphs only use absolute M/L and relative segments. Offset both axes.
   return rune.replace(/([ML])(\d+) (\d+)/g,(_,cmd,x,y)=>cmd+(Number(x)+1+8*i)+' '+(Number(y)-46+j*8));
  });
  return h('g',{key:i,className:'rain-column phase-'+(i*5%8)},
   path(cells.join(''),'rain-trail'),
   path(cells.filter((_,k)=>k%6===5).join(''),'rain-wake'),
   path(cells.filter((_,k)=>k%6===0).join(''),'rain-tip'));
 });
 const codes=Array.from({length:count},(_,i)=>{
  const angle=i*360/count;
  const rune=path(glyphs[(i*7+Math.floor(i/5))%glyphs.length],'matrix-letter',
    {transform:mini?'translate(-4 -4) scale(1.34)':'translate(-3 -3)'});
  return h('g',{key:i,transform:'rotate('+angle+' 60 60) translate(60 '+(mini?11:10)+')'},
   h('g',{className:'matrix-arrival phase-'+(i*3%8)},
    path('M0 -3v-6','matrix-tail'),rune,
    path('M-1 -8h2','matrix-pixel')));
 });
 return h('g',{className:'matrix-frame'},
  h('defs',null,h('clipPath',{id:clipId},h('path',{d:cut,clipRule:'evenodd'}))),
  h('path',{d:cut,fillRule:'evenodd',fill:'#001407'}),
  rim(hole,.85,'#43fd92'),rim(57,.8,'#1db45c','12 3 2 2'),
  h('g',{clipPath:'url(#'+clipId+')'},h('g',{className:'matrix-rain'},...rain)),
  h('g',{className:'matrix-glyphs'},...codes),
  h('g',{className:'matrix-charge'},
   rim(hole+1,2.4,'#10e864'),rim(57,1.3,'#4dff8d')),
  h('g',{className:'matrix-wave'},
   rim(hole,1.8,'#7effb2','40 '+(Math.PI*hole-40)),
   rim(hole,1.8,'#f3fff2','9 '+(Math.PI*hole-9)),
   rim(57,1.1,'#c7ffce','13 '+(Math.PI*57-13))));
}


function frameArt(h,id,mini){
 const circle=(r,stroke,width,dashes)=>h('circle',{cx:60,cy:60,r,fill:'none',stroke,strokeWidth:width,strokeDasharray:dashes});
 const line=(d,fill='none',stroke='none',strokeWidth=1)=>h('path',{d,fill,stroke,strokeWidth,strokeLinejoin:'round',strokeLinecap:'round'});
 const repeat=(n,draw)=>Array.from({length:n},(_,i)=>h('g',{key:i,transform:'rotate('+(i*360/n)+' 60 60)'},...draw(i)));
 const cluster=(...children)=>h('g',null,...children);
 const layer=(className,...children)=>h('g',{className},...children);
 const sparkle=(x,y,size)=>h('g',{transform:'translate('+x+' '+y+') scale('+size+')'},
  layer('facet-glint',line('M0 -7Q.9 -1 5 0Q.9 .8 0 7Q-.9 .8 -5 0Q-.9 -1 0 -7Z','#fff6da')));
 const champagne='#eed09a',cream='#ffedc5',bronze='#96703e';
 function chip(){
  return cluster(circle(52,'#372919',10),circle(55.8,champagne,1.3),circle(48,champagne,1.3),
   layer('chip-rim',circle(52,champagne,6.6,'13.61 6.81'),circle(52,'#bd9357',4,'13.61 6.81'),circle(52,cream,1,'13.61 6.81')),
   layer('chip-shine',line('M9 49A52 52 0 0 1 36 14 M84 106A52 52 0 0 0 111 71','none','#fff0bd',5.5),
    line('M15 35A52 52 0 0 1 25 22 M95 98A52 52 0 0 0 105 85','none','#fffdec',7.4)),
   ...repeat(4,()=>[line('M60 1L66 8L60 15L54 8Z','#322518',champagne,1.25),line('M60 4L63 8L60 12L57 8Z',champagne)]));
 }
 function jade(){
  return cluster(circle(52,'#083328',10.5),circle(56.7,'#6aba91',1),circle(47.6,'#a9dfbf',1.25),
   ...repeat(12,()=>[
    line('M46.55 9.77L60 4.65L73.45 9.77L60 11.6Z','#126347','#68b994',.9),
    line('M46.55 9.77L60 7.8L73.45 9.77L60 4.65Z','#309367'),
    layer('jade-wave',line('M46.55 9.77L60 4.65L73.45 9.77L60 7.8Z','#ccffdc'),
     line('M46.55 9.77L60 7.8L73.45 9.77L60 11.6Z','#56e4ac'))]),
   ...repeat(4,()=>[line('M60 1.5C54 6 54 11 60 14.5Q66 9 60 1.5Z','#064631',champagne,1.1),
    line('M60 4.5L62 8L60 11.5L58 8Z','#9bf4c4')]));
 }
 function ruby(){
  return cluster(circle(52,'#421621',10),circle(56.4,'#e1a98a',1.1),circle(47.7,'#f1c199',1.2),
   ...repeat(20,i=>[
    line('M51.4 5.7L60 10.8L68.6 5.7Z',i%2?'#b32c49':'#c44c5a'),
    line('M51.4 5.7L60 10.8L52.4 11.8Z','#72152e'),
    line('M60 10.8L68.6 5.7L67.6 11.8Z','#941432')]),
   ...repeat(4,()=>[line('M60 0L67 8L60 16L53 8Z','#76182e',champagne,1.5),
    line('M60 2L60 8L55 8Z','#ffad9a'),line('M60 2L65 8H60Z','#e84260'),
    line('M55 8H60V14Z','#b6243d'),line('M60 8H65L60 14Z','#590e24'),
    layer('ruby-fire',line('M55 8L60 2L65 8L60 14Z','#ff9b90')),sparkle(58,5.6,.9)]));
 }
 function champion(){
  const sprig=flip=>h('g',{transform:flip?'translate(120 0) scale(-1 1)':undefined},
   line('M58 114A54 54 0 0 1 36 11.6','none',bronze,1.8),
   ...Array.from({length:11},(_,i)=>h('g',{key:i,transform:'rotate('+(66-i*13.4)+' 60 60)'},
    line('M5.5 65Q-2 61 2.2 52Q6.3 56 5.5 65Z',i%2?champagne:'#c39b54'),
    line('M6.3 65Q6.5 57 11.5 54Q12 60 6.3 65Z',i%2?'#cca057':cream),
    layer('laurel-light',line('M5.5 65Q-2 61 2.2 52Q6.3 56 5.5 65ZM6.3 65Q6.5 57 11.5 54Q12 60 6.3 65Z','#fffbdc')))));
  return cluster(circle(47,'#382716',5),circle(48,champagne,1.25),circle(45,'#bc914e',1.3),sprig(false),sprig(true),
   line('M44 4L53 10L60 -1L67 10L76 4L72 18H48Z','#b68742',cream,1.6),
   line('M48 9L55 13L60 5L65 13L72 9L70 15H50Z',champagne),
   line('M60 7L63 11L60 15L57 11Z','#882036'),
   line('M49 21H71','none',champagne,2),
   line('M60 104L63 110L70 111L65 116L66 122L60 119L54 122L55 116L50 111L57 110Z',champagne,'#775224',1.25),sparkle(61,1.5,1.1),sparkle(56,112,.7));
 }
 function ascii(){
  // Monospaced type on a circular baseline. No external fonts or SVG resource IDs.
  const glyphs=mini?'+:#01/<>*%=#'.repeat(2):'01+:/#=<>*%.[]!$&?'.repeat(2);
  const label=(x,y,cls,text)=>h('text',{x,y,className:cls,textAnchor:'middle'},text);
  const teeth=mini?24:60;
  const edge=2*Math.PI*59/teeth;
  const radius=mini?50:51;
  const hairline=mini?1.6:.8;
  return layer('signature',
   circle(radius,'#071814',mini?18:15.5),
   circle(mini?41:43.5,'#91dcb4',hairline),
   circle(mini?58:58.3,'#528c77',hairline),
   layer('code-rim',circle(59,champagne,mini?2:1.55,edge*.47+' '+edge*.53),
    ...repeat(4,()=>[line('M36 5.4A59.6 59.6 0 0 1 54 .7','none','#ffe1a4',mini?2.1:1.35)])),
   layer('code-wheel',...repeat(glyphs.length,i=>[
    label(60,mini?15.6:12.9,'code-char tone-'+(i%6),glyphs[i])
   ])),
   layer('code-track',...repeat(2,()=>[
    line('M26 33.6A43 43 0 0 1 60 17','none','#7ef7c1',mini?2.2:1.45),
    line('M52 17.75A43 43 0 0 1 60 17','none','#fff7cc',mini?2.2:1.55)
   ])),
   mini?null:layer('signature-tag',
    line('M26 100H31V97H89V100H94V112H89V115H31V112H26Z','#071411','#dabb82',1),
    label(34,110,'prompt','>'),label(59.5,110,'handle','essence'),label(85,109,'cursor','_')));
 }
 return h('svg',{viewBox:'0 0 120 120',className:'frame-art','aria-hidden':'true'},
  id==='matrix'?matrixArt(h,mini):({gold:chip,jade,ruby,crown:champion,ascii})[id]());
}

export function portrait(h,player,win,mini=false,frame=player.frame){
 const image=player.avatar||player.photo;
 const choice=frame==='crown'&&!win?'gold':frame;
 return h('span',{className:'portrait ring-'+choice+(mini?' mini':''),'aria-hidden':'true'},
  h('span',{className:'portrait-face'},
   h('span',{className:'monogram'},(Array.from(player.nickname)[0]??'♠').toLocaleUpperCase('ru')),
   image?h('img',{key:image===player.avatar?'local':'telegram',referrerPolicy:'no-referrer',alt:'',src:image,onError:e=>{e.currentTarget.hidden=true;}}):null),
  frameArt(h,choice,mini));
}

function symbol(h,icon){
 const paths={check:'M5 12L10 17L20 6',lock:'M6 10H18Q20 10 20 12V19Q20 21 18 21H6Q4 21 4 19V12Q4 10 6 10ZM8 10V7A4 4 0 0 1 16 7V10M12 14V17',
  next:'M9 5L16 12L9 19',frames:'M12 2A10 10 0 1 0 12 22A10 10 0 1 0 12 2ZM12 6A6 6 0 1 0 12 18A6 6 0 1 0 12 6ZM12 2V6M12 18V22M2 12H6M18 12H22'};
 return h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.75,strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':'true'},h('path',{d:paths[icon]}));
}

export function frameCatalog(h,state,a){
 const {player,progress,member,framePreview}=state;
 const {win}=career(progress,member);
 const choices=catalogFor(player);
 const current=availableFrame(player.frame,progress,member,player)?player.frame:'gold';
 const chosen=choices.find(f=>f.id===(framePreview||current))??choices.find(f=>f.id===current);
 const locked=chosen.id==='crown'&&!win;
 const applied=chosen.id===current;
 const span=(className,...children)=>h('span',{className},...children);
 return h('section',{className:'page frame-catalog','aria-labelledby':'catalog-title'},
  h('header',{className:'section-head'},
   h('h1',{id:'catalog-title'},'Каталог рамок'),
   h('p',{className:'muted'},'Примерь рамку на свой аватар.')),
  h('div',{className:choices.includes(signatureFrame)?'frame-picker with-signature':'frame-picker',role:'group','aria-label':'Рамки аватара'},
   ...choices.map(f=>{
    const unavailable=f.id==='crown'&&!win;
    const wearing=f.id===current;
    return h('button',{key:f.id,id:'choose-'+f.id,className:'frame-choice style-'+f.id,type:'button',
      onClick:()=>a.previewFrame(f.id),'aria-pressed':String(f.id===chosen.id),
      'aria-label':f.name+(wearing?', на аватаре':unavailable?', нужна победа в турнире':'')},
     wearing||unavailable?span('frame-state '+(wearing?'equipped':'locked'),symbol(h,wearing?'check':'lock')):null,
     portrait(h,player,true,false,f.id),f.id==='ascii'?
      span('signature-copy',span('signature-kicker','Твоя рамка'),span('frame-name','essence'),span('signature-type','ASCII')):
      f.id==='matrix'?span('signature-copy',span('frame-name',f.name),span('signature-type','Gathering')):span('frame-name',f.name));
   })),
  h('div',{className:'catalog-result','aria-live':'polite'},
   locked?h('p',{className:'frame-hint'},symbol(h,'lock'),'Рамка «Чемпион» откроется за первое место в турнире.'):
   applied?h('p',{className:'frame-hint worn'},symbol(h,'check'),'На аватаре — '+chosen.name):
    h('button',{type:'button',className:'button equip-frame',onClick:a.applyFrame},'Надеть «'+chosen.name+'»'),
   state.photoMessage?h('p',{className:'muted frame-feedback',role:'status'},state.photoMessage):null));
}


function medal(h,mark){
 const paths={
  book:'M12 6Q8 3 2 5V19Q8 17 12 20Q16 17 22 19V5Q16 3 12 6V20',
  spade:'M12 2C10 6 3 9 3 13A4.5 4.5 0 0 0 11 16L9 22H15L13 16A4.5 4.5 0 0 0 21 13C21 9 14 6 12 2Z',
  crown:'M4 16L2 5L8 10L12 3L16 10L22 5L20 16ZM5 20H19',
  star:'M12 2L15.1 8.6L22 9.5L17 14.5L18.3 21.5L12 18L5.7 21.5L7 14.5L2 9.5L8.9 8.6Z'
 };
 return h('svg',{viewBox:'0 0 24 24',width:22,height:22,fill:'none',stroke:'currentColor',strokeWidth:1.75,strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':'true'},h('path',{d:paths[mark]}));
}

export function playerView(h,state,a){
 const {player,progress:p,member,appearanceOpen}=state;
 const {level,max,milestones,win}=career(p,member),standing=member?.standing;
 const frame=player.frame==='crown'&&!win?'gold':player.frame;
 const el=(tag,cls,...children)=>h(tag,{className:cls},...children);
 const button=(label,fn,cls='club-link',props={})=>h('button',{type:'button',className:cls,onClick:fn,disabled:state.busy,...props},label);
 const earned=milestones.filter(m=>m[3]).length;
 const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
 const finished=member?.events.filter(t=>t.finishedAt&&t.mine?.attended&&t.rules.kind==='Турнир').reverse()??[];
 const rank=standing?.rank!=null?'№ '+fmt(standing.rank)+' из '+fmt(standing.players):'Пока без места';
 return el('section','player-block',
  el('div','player-banner felt',
   button(portrait(h,player,win),a.toggleAppearance,'avatar-edit',{'aria-label':'Настроить аватар','aria-expanded':String(appearanceOpen)}),
   el('div','player-info',el('div','eyebrow','УРОВЕНЬ '+level),el('h1','player-name',player.nickname),
    button(appearanceOpen?'Закрыть настройки':'Изменить аватар',a.toggleAppearance,'photo-change',{'aria-expanded':String(appearanceOpen)})),
   el('div','level-detail',
    h('progress',{className:'native-progress',max:2,value:max?2:p.completedCount%2,'aria-label':'Прогресс уровня'}),
    el('span','level-copy',max?'Все темы пройдены':p.completedCount%2?'Ещё 1 тема до уровня '+(level+1):'Ещё 2 темы до уровня '+(level+1)))),
  appearanceOpen?el('section','info-panel appearance',
   el('h2','', 'Фото профиля'),
   el('div','club-pair',button('Выбрать фото',()=>document.getElementById('photo-file').click(),'button'),
    player.avatar?button('Сбросить фото',()=>a.appearance({avatar:null}),'button secondary'):null),
   h('input',{id:'photo-file',type:'file',accept:'image/jpeg,image/png,image/webp',hidden:true,'aria-label':'Загрузить фотографию',onChange:e=>a.photo(e.target.files?.[0])}),
   el('p','muted','JPG, PNG или WebP до 10 МБ. Фото хранится в этом браузере.'),
   state.photoMessage?h('p',{role:'status',className:'photo-feedback'},state.photoMessage):null):null,
  button(h('span',{className:'catalog-link-content'},symbol(h,'frames'),el('strong','','Каталог рамок'),
   el('span','current-frame',catalogFor(player).find(f=>f.id===frame)?.name),symbol(h,'next')),()=>a.nav('frames'),'catalog-link'),
  member?el('div','rating-line',
    el('div','',el('span','eyebrow','ГЛОБАЛЬНЫЙ РЕЙТИНГ'),el('strong','',rank)),
    el('div','',el('span','eyebrow','ОЧКИ'),el('strong','',standing?.points==null?'—':fmt(standing.points)))):
   el('p','muted','Рейтинг недоступен. Обнови расписание на главной.'),
  ...(member?.events??[]).filter(t=>!t.finishedAt&&t.mine.position).map(t=>el('div','my-position',el('span','',t.rules.name),el('strong','','Стол '+t.mine.position.table+' · Место '+t.mine.position.seat))),
  finished.length?el('details','info-panel',
   el('summary','','Мои турниры · '+finished.length+'　Победы · '+finished.filter(t=>t.mine.stats?.place===1).length),
   ...finished.map(t=>el('div','club-capacity',
    el('div','event-text',el('strong','',t.rules.name),el('small','muted',new Date(t.startsAt||t.finishedAt).toLocaleDateString('ru-RU',{timeZone:'Europe/Astrakhan'}))),
    el('div','event-text',el('strong','',t.mine.stats?.place?'Место '+t.mine.stats.place:'Участие'),el('small','muted',t.mine.stats?.points!=null?fmt(t.mine.stats.points)+' очк.':'Очки не указаны'))))):null,
  member?el('p','muted rating-hint','Тестовый рейтинг клуба по сумме очков за завершённые турниры.'):null,
  el('div','club-capacity',el('h2','','Награды'),el('span','',earned+' из '+milestones.length)),
  el('div','medal-list',...milestones.map(([mark,name,hint,got])=>h('div',{key:mark,className:'medal'+(got?' earned':'')},
   el('span','medal-icon',medal(h,mark)),el('strong','',name),el('span','medal-state',got?'Получено':hint)))),
  button('Мои турниры',()=>a.loadClub(false,{screen:'history',fromProfile:true}),'button secondary'));
}
