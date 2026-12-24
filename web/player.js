import {collectionOf,modes,modeCover} from '../src/core/formats.ts';
import {achievementFrames,mercuryFrame,saturnaliaFrame,achievementArt,mercuryArt} from './achievement-frames.js';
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
const catalogFor=player=>[
 ...(player?.key==='demo'||player?.signatureFrame===true?[signatureFrame]:[]),
 ...(player?.key==='demo'?[mercuryFrame,saturnaliaFrame]:player?.developerFrameVariant==='essence'?[mercuryFrame]:player?.developerFrameVariant==='saturnalia'?[saturnaliaFrame]:[]),
 ...frames,...achievementFrames
];
const key=player=>'fhl.appearance.v1.'+player.key;
export function getPlayer(identity={nickname:'essence',key:'demo',photo:null}){
 let saved={};
 try{saved=JSON.parse(localStorage.getItem(key(identity)))??{};}catch{}
 const avatar=/^data:image\/jpeg;base64,/.test(saved.avatar)?saved.avatar:null;
 const selected=saved.frame==='mercury'&&identity.developerFrameVariant==='saturnalia'?'mercury-saturnalia':saved.frame;
 return {...identity,avatar,frame:catalogFor(identity).some(f=>f.id===selected)?selected:'gold'};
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
 const collection=collectionOf(club?.events,completed,club?.monthlyChampion===true);
 const totalXP=completed*50+collection.xp,goal=100;
 const level=Math.min(100,1+Math.floor(totalXP/goal));
 const max=level===100;
 const xp=max?goal:totalXP%goal;
 const xpGoal=goal;
 const reward=collection.items.filter(a=>a.earned).sort((a,b)=>b.xp-a.xp)[0];
 return {level,max,win,xp,xpGoal,reward,collection,totalXP};
}

export function levelMeter(h,{level,xp,xpGoal,max}){
 return h('div',{className:'xp-meter'},
  h('div',{className:'xp-line'},h('strong',null,'Уровень '+level),
   h('span',null,max?'Макс. уровень':xp+' / '+xpGoal+' XP')),
  h('progress',{className:'native-progress',max:xpGoal,value:xp,'aria-label':'Опыт до следующего уровня'}));
}

function badgeArt(h,a){return h('span',{className:'collection-badge','data-badge':a.id,'aria-hidden':'true'})}

export function rewardCard(h,{reward},open){
 if(!reward)return null;
 return h('button',{type:'button',className:'level-reward',onClick:open},
  h('span',{className:'reward-seal'},badgeArt(h,reward)),
  h('span',null,h('small',null,'Получено достижение · +'+reward.xp+' XP'),h('strong',null,reward.title)),
  h('span',{'aria-hidden':'true'},'›'));
}

export function availableFrame(id,progress,member,player){
 if(!catalogFor(player).some(f=>f.id===id))return false;
 const frame=achievementFrames.find(f=>f.id===id),stats=career(progress,member);
 return (id!=='crown'||stats.win)&&(!frame||(stats.collection.metrics[frame.metric]??0)>=frame.target);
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
  choice==='mercury'||choice==='mercury-saturnalia'?mercuryArt(h):choice==='crown'||achievementFrames.some(f=>f.id===choice)?achievementArt(h,choice):frameArt(h,choice,mini));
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
 const locked=!availableFrame(chosen.id,progress,member,player);
 const applied=chosen.id===current;
 const span=(className,...children)=>h('span',{className},...children);
 const achievementIds=new Set(['crown',...achievementFrames.map(f=>f.id)]);
 const developerIds=new Set(['ascii','mercury','mercury-saturnalia']);
 const grid=(label,list)=>list.length?h('section',{className:'frame-group'},h('h2',null,label),
  h('div',{className:'frame-picker',role:'group','aria-label':label},
   ...list.map(f=>{
    const unavailable=!availableFrame(f.id,progress,member,player);
    const wearing=f.id===current;
    return h('button',{key:f.id,id:'choose-'+f.id,className:'frame-choice style-'+f.id,type:'button',
      onClick:()=>a.previewFrame(f.id),'aria-pressed':String(f.id===chosen.id),
      'aria-label':f.name+(wearing?', на аватаре':unavailable?', закрыта':'')},
     wearing||unavailable?span('frame-state '+(wearing?'equipped':'locked'),symbol(h,wearing?'check':'lock')):null,
     portrait(h,player,true,false,f.id),f.id==='ascii'?
      span('signature-copy',span('signature-kicker','Твоя рамка'),span('frame-name','essence'),span('signature-type','ASCII')):
      f.id==='matrix'?span('signature-copy',span('frame-name',f.name),span('signature-type','Gathering')):span('frame-name',f.name));
   }))):null;
 return h('section',{className:'page frame-catalog','aria-labelledby':'catalog-title'},
  h('header',{className:'section-head'},
   h('h1',{id:'catalog-title'},'Каталог рамок'),
   h('p',{className:'muted'},'Примерь рамку на свой аватар.')),
  grid('Разработчики',choices.filter(f=>developerIds.has(f.id))),
  grid('Классические рамки',choices.filter(f=>!developerIds.has(f.id)&&!achievementIds.has(f.id))),
  grid('За достижения',choices.filter(f=>achievementIds.has(f.id))),
  h('div',{className:'catalog-result','aria-live':'polite'},
   locked?h('p',{className:'frame-hint'},symbol(h,'lock'),chosen.id==='crown'?'Рамка «Чемпион» откроется за первое место в турнире.':chosen.hint):
   applied?h('p',{className:'frame-hint worn'},symbol(h,'check'),'На аватаре — '+chosen.name):
    h('button',{type:'button',className:'button equip-frame',onClick:a.applyFrame},'Надеть «'+chosen.name+'»'),
   state.photoMessage?h('p',{className:'muted frame-feedback',role:'status'},state.photoMessage):null));
}

const visibleAchievements=collection=>collection.items.filter(a=>!a.secret||a.earned);
const achievementStatus=(a,collection)=>a.earned?'Получено':!collection.knockoutsKnown&&['knockouts','best_ko'].includes(a.metric)?'Нет данных':a.id==='phoenix'?'Архивный формат':Math.min(a.value,a.target)+' / '+a.target;

function profileAchievements(h,collection){
 const earned=collection.items.filter(a=>a.earned).length;
 const items=visibleAchievements(collection).sort((a,b)=>Number(b.earned)-Number(a.earned)||b.value/b.target-a.value/a.target);
 const card=a=>h('article',{key:a.id,className:'badge-tile'+(a.earned?' earned':''),'data-achievement':a.id},
  h('div',{className:'badge-tile-art'},badgeArt(h,a),a.earned?h('span',{className:'badge-earned-mark','aria-label':'Получено'},symbol(h,'check')):null),
  h('strong',{className:'badge-title'},a.title),h('small',{className:'badge-condition'},a.condition),
  h('div',{className:'badge-progress'},h('span',null,achievementStatus(a,collection)),h('strong',null,'+'+a.xp+' XP')),
  h('progress',{className:'native-progress',max:a.target,value:Math.min(a.value,a.target),'aria-label':'Прогресс: '+a.title}));
 const grid=items=>h('div',{className:'badge-grid'},...items.map(card));
 return h('section',{className:'profile-achievements','aria-labelledby':'achievements-title'},
  h('div',{className:'club-capacity'},h('h2',{id:'achievements-title'},'Достижения'),h('span',{className:'achievement-count'},earned+' из '+collection.items.length)),
  grid(items.slice(0,6)),
  items.length>6?h('details',{className:'badge-more'},h('summary',null,'Все достижения',symbol(h,'next')),grid(items.slice(6))):null);
}

export function formatCollection(h,state){
 const {collection}=career(state.progress,state.member);
 const get=id=>collection.items.find(a=>a.id===id);
 const badge=a=>badgeArt(h,a);
 const status=a=>achievementStatus(a,collection);
 const other=visibleAchievements(collection).filter(a=>!modes.some(m=>m.badges.includes(a.id)));
 return h('section',{className:'page formats-page'},
  h('header',{className:'section-head'},h('h1',null,'Форматы и достижения'),h('p',{className:'muted'},collection.items.filter(a=>a.earned).length+' из '+collection.items.length+' · '+collection.xp+' XP')),
  h('div',{className:'format-grid'},...modes.map(m=>{
   const a=get(m.freeroll?'freeroll':m.id);
   return h('article',{key:m.id,className:'format-card'+(a.earned?' earned':'')},
    h('div',{className:'format-cover','data-cover':modeCover(m.id),'aria-hidden':'true'}),
    h('div',{className:'format-copy'},h('h2',null,m.title),
      h('div',{className:'format-award'},badge(a),h('span',null,a.title),h('strong',null,'+'+a.xp+' XP')),
      h('small',{className:'format-state'},m.status==='archive'&&!a.earned?'Архивный формат':status(a))));
  })),
  h('p',{className:'muted'},'Два фриролла дают один общий значок. Участие также засчитывается в соответствующий основной формат.'),
  h('h2',null,'Достижения'),h('div',{className:'achievement-list'},...other.map(a=>h('article',{key:a.id,className:'achievement-row'+(a.earned?' earned':'')},
   badge(a),h('div',null,h('strong',null,a.title),h('small',null,a.condition),h('small',{className:'achievement-state'},status(a))),h('strong',{className:'achievement-xp'},'+'+a.xp+' XP')))));
}


export function playerView(h,state,a){
 const {player,progress:p,member,appearanceOpen}=state;
 const stats=career(p,member),{win}=stats,standing=member?.standing;
 const frame=availableFrame(player.frame,p,member,player)?player.frame:'gold';
 const el=(tag,cls,...children)=>h(tag,{className:cls},...children);
 const button=(label,fn,cls='club-link',props={})=>h('button',{type:'button',className:cls,onClick:fn,disabled:state.busy,...props},label);
 const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2});
 const rank=standing?.rank!=null?'№ '+fmt(standing.rank)+' из '+fmt(standing.players):'Пока без места';
 return el('section','player-block',
  el('div','player-banner felt',
   button(portrait(h,player,win,false,frame),a.toggleAppearance,'avatar-edit',{'aria-label':'Настроить аватар','aria-expanded':String(appearanceOpen)}),
   el('div','player-info',el('h1','player-name',player.nickname),levelMeter(h,stats),
    button(appearanceOpen?'Закрыть настройки':'Изменить аватар',a.toggleAppearance,'photo-change',{'aria-expanded':String(appearanceOpen)})),
   el('div','level-detail',el('span','level-copy',stats.totalXP+' XP всего · '+stats.collection.xp+' XP за достижения'))),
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
  member?el('p','muted rating-hint','Тестовый рейтинг клуба по сумме очков за завершённые турниры.'):null,
  profileAchievements(h,stats.collection),
  button(h('span',{className:'catalog-link-content'},symbol(h,'frames'),el('strong','','Форматы турниров'),symbol(h,'next')),()=>a.nav('formats'),'catalog-link'),
  button('Мои турниры',()=>a.loadClub(false,{screen:'history',fromProfile:true}),'button secondary'));
}
