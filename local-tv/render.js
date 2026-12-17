const ghost=new Image(),classic=new Image(),logo=new Image();
classic.src="data:image/jpeg;base64,{{classic.jpg}}";ghost.src="data:image/png;base64,{{ghost.png}}";
logo.src="data:image/jpeg;base64,{{logo.jpg}}";
const cream='#fff6e0',gold='#edcd97',red='#ff8d89',serif='"Times New Roman",serif',wide='Verdana,Arial,sans-serif';
const ease=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)};
const mix=(a,b,t)=>a+(b-a)*t;
const pad=n=>String(n).padStart(2,'0');
const timeStr=s=>pad(Math.floor(s/60))+':'+pad(s%60);
const stamp=(c,s,x,y,size,color=cream,family=wide,spacing=0,max=1200)=>{
  c.save();c.fillStyle=color;c.textAlign='center';c.font='bold '+size+'px '+family;
  c.letterSpacing=spacing+'px';c.fillText(s,x+spacing/2,y,max);c.restore();
};
function line(c,x,y,x2,y2,color=gold,w=1.2){
  c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke();
}
function jewel(c,x,y,r){
  c.save();c.translate(x,y);c.rotate(Math.PI/4);c.fillStyle=gold;c.fillRect(-r,-r,r*2,r*2);c.restore();
}
const base=document.createElement('canvas');
base.width=1920;base.height=1080;
function makeBackground(bg){base.width=1920;
  let c=base.getContext('2d');c.scale(1.5,1.5);c.drawImage(bg,0,0,1280,720);
  c.fillStyle='#030a144d';c.fillRect(0,0,1280,720);
  const shade=c.createRadialGradient(640,310,250,640,310,600);
  shade.addColorStop(0,'#030910a3');shade.addColorStop(1,'#03091000');c.fillStyle=shade;c.fillRect(0,0,1280,720);
  const bottom=c.createLinearGradient(0,531,0,600);
  bottom.addColorStop(0,'#03091000');bottom.addColorStop(1,'#030910b8');c.fillStyle=bottom;c.fillRect(0,531,1280,189);
}
// Corresponding cubic segments keep the outlines continuous during the change of suit.
const spade=[0,-122,-17,-99,-33,-84,-50,-67,-61,-57,-73,-47,-80,-40,-99,-21,-111,-2,-111,23,-111,82,-39,99,-10,51,-11,78,-22,99,-47,112,-15,108,15,108,47,112,22,99,11,78,10,51,39,99,111,82,111,23,111,-2,99,-21,80,-40,73,-47,61,-57,50,-67,33,-84,17,-99,0,-122];
const club=[0,-113,-45,-113,-72,-66,-44,-28,-36,-18,-29,-13,-23,-10,-76,-39,-117,-7,-111,36,-104,87,-37,99,-10,51,-11,78,-22,99,-47,112,-15,108,15,108,47,112,22,99,11,78,10,51,37,99,104,87,111,36,117,-7,76,-39,23,-10,29,-13,36,-18,44,-28,72,-66,45,-113,0,-113];
const heart=[0,-49,-25,-120,-119,-104,-119,-32,-119,23,-59,54,0,113,59,54,119,23,119,-32,119,-104,25,-120,0,-49];
const diamond=[0,-119,-27,-73,-55,-37,-94,0,-57,37,-27,73,0,119,27,73,57,37,94,0,55,-37,27,-73,0,-119];
function outline(a,b,p){
  const v=a.map((n,i)=>mix(n,b[i],p)),path=new Path2D();
  path.moveTo(v[0],v[1]);
  for(let i=2;i<v.length;i+=6)path.bezierCurveTo(...v.slice(i,i+6));
  path.closePath();return path;
}
function drawSuit(c,left,t,reverse=false,opacity=1){
  const elapsed=t-4,approach=ease((elapsed-.24)/1.32),morph=ease((elapsed-1.22)/1.04);
  const open=ease((elapsed-2.03)/.94),leave=ease((elapsed-4.28)/1.12),side=left?-1:1;
  const pulse=Math.sin(morph*Math.PI),active=approach-leave;
  const xHome=reverse?(left?250:1030):(left?134:1097),yHome=reverse?420:(left?136:450);
  const x=mix(mix(xHome,640+side*87,approach)+side*285*open,reverse?(left?134:1097):(left?250:1030),leave);
  const y=mix(mix(yHome,360,approach)+side*34*Math.sin(approach*Math.PI),reverse?(left?136:450):420,leave);
  const resting=left?.91:.765;
  const size=mix(mix(resting,.60,approach)+.135*open,resting,leave);
  const path=left?outline(spade,club,reverse?1-morph:morph):outline(heart,diamond,reverse?1-morph:morph);
  c.save();c.translate(x,y);c.rotate((left?-12:9)*(1-active)*Math.PI/180+side*.12*pulse);c.scale(size,size);
  c.lineCap=c.lineJoin='round';
  const baseColor=left?'#c09b5f':'#d34a58',shine=left?'#ffdf95':'#ffa18d';
  c.shadowColor=baseColor;c.shadowBlur=10+24*pulse;c.strokeStyle=baseColor;
  c.globalAlpha=opacity*(.16+.18*active);c.lineWidth=9;c.stroke(path);
  c.globalAlpha=opacity*(.85);c.lineWidth=2.9+active;c.stroke(path);
  const phase=side*(t*.59+2.7*morph)+(left?-.8:1.8);
  const k=108*Math.sin(phase),g=c.createLinearGradient(-98,-58,98,58);
  const pos=(k+115)/230;
  g.addColorStop(0,'transparent');g.addColorStop(Math.max(.001,pos-.22),'transparent');g.addColorStop(pos,cream);g.addColorStop(Math.min(.999,pos+.22),'transparent');g.addColorStop(1,'transparent');
  c.globalAlpha=opacity*(1);c.strokeStyle=g;c.shadowColor=shine;c.shadowBlur=8;c.stroke(path);
  if(pulse>0){c.globalAlpha=opacity*(.95*pulse);c.strokeStyle=cream;c.shadowBlur=28;c.stroke(path);c.shadowBlur=9;c.stroke(path)}
  c.restore();
}
function intermission(c,t,reverse=false){
  const show=ease((t-(reverse?6.42:6.71))/.76),hide=ease((t-8.05)/.7);
  if(show<=hide)return;
  c.save();c.globalAlpha=show-hide;c.translate(640,360);
  const extent=221*show;
  for(const y of [-71,71]){
    line(c,-extent,y,-15,y,'#b99151',1.3);line(c,15,y,extent,y,'#b99151',1.3);jewel(c,0,y,4.6);
  }
  c.shadowColor='#d9914266';c.shadowBlur=20;
  stamp(c,reverse?'В ИГРЕ':'ПЕРЕРЫВ',0,27,80,cream,serif,6+6*show,516);
  c.restore();
}
function information(c,v){
 const {rest,seconds,level,row,until,config,phase}=v,ante=config.ante,pause=phase==='paused',ready=phase==='ready',end=phase==='end',lost=false;
 const logoY=rest?78:85,logoSize=rest?110:152;
  c.save();c.beginPath();c.arc(640,logoY,logoSize/2,0,Math.PI*2);c.clip();
  const k=logoSize/1172;c.drawImage(logo,640-618*k,logoY-619*k,1254*k,1254*k);c.restore();
  stamp(c,config.title.toUpperCase(),640,rest?171:199,rest?22:27,'#f0d19d',serif,rest?5:6.9,820);
  if(rest){
    c.fillStyle='#761d2b';c.strokeStyle='#f5cc82';c.lineWidth=2;c.beginPath();c.roundRect(439,236,402,56,12);c.fill();c.stroke();
    stamp(c,pause?'ПЕРЕРЫВ · ПАУЗА':'ПЕРЕРЫВ',640,273,pause?23:34,cream,'Arial,sans-serif',4.7);
    jewel(c,473,263.5,4.2);jewel(c,807,263.5,4.2);
  }else{
    const label=ready?'ОЖИДАНИЕ СТАРТА':pause?'ПАУЗА':lost?'НЕТ СВЯЗИ':end?'СТРУКТУРА ЗАВЕРШЕНА':'В ИГРЕ';
    const color=pause||lost?red:ready||end?gold:'#52f599';
    c.font='bold 20px '+serif;c.fillStyle=color;c.beginPath();
    c.arc(635-(c.measureText(label).width+3*(label.length-1))/2,231,7,0,2*Math.PI);c.fill();
    stamp(c,label,654,238,20,color,serif,3);
  }
  c.save();if(rest)c.translate(0,90);c.translate(640,337);c.scale(.9,.9);c.translate(-640,-337);
  const number=timeStr(seconds).replace(':','');
  c.font='bold 199px '+wide;c.textAlign='center';c.fillStyle=c.strokeStyle=cream;c.lineWidth=3;c.lineJoin='round';
  [404,532,734,862].forEach((x,i)=>{c.save();c.translate(x,409);c.scale(.912,1);c.fillText(number[i],0,0);c.strokeText(number[i],0,0);c.restore()});
  for(const y of [307,371]){c.beginPath();c.arc(631,y,18,0,Math.PI*2);c.fill()}
  c.restore();
  if(rest)return;
  const values=[['УРОВЕНЬ',String(level)],['БЛАЙНДЫ',num(row.sb)+' / '+num(row.bb)]];
 if(ante)values.push(['BB АНТЕ',row.ante?num(row.ante):'—']);
 const cols=ante?[357,640,932]:[463,741];
  for(const x of ante?[464,815]:[562])line(c,x,444,x,522);
  values.forEach(([label,val],i)=>{
    stamp(c,label,cols[i],457,21,gold,serif,4);
    stamp(c,val,cols[i],i?515:521,i?48:63,i?cream:'#f1c577',wide,i?-2.5:0,332);
  });
  if(lost||end){stamp(c,lost?'Ждём подтверждения времени от сервера':'Последний уровень сыгран',640,634,32,gold,serif);return}
  const items=[['ДО ПЕРЕРЫВА',until],['ФИШЕК В ИГРЕ',num(config.chips)]];
 const width=1199/items.length;
  items.forEach(([label,value],i)=>{
    const x=640+(i-(items.length-1)/2)*width;
    if(i)line(c,x-width/2,584,x-width/2,665);
    stamp(c,label,x,604,19,gold,serif,2.2);
    stamp(c,value,x,659,value.length<7?43:38,cream,wide,-1.5,width-18);
  });
}

const cards=[];
function texture(i){
 if(cards[i])return cards[i];
 const canvas=document.createElement('canvas');canvas.width=520;canvas.height=740;
 const g=canvas.getContext('2d');g.scale(2,2);g.translate(130,185);
 const path=i===1?club:diamond,ink=i===2?'#f47572':'#f1ce8a';
 const wash=g.createLinearGradient(-115,-170,95,170);
 ['#213853','#081424','#142841'].forEach((v,j)=>wash.addColorStop(j/2,v));
 for(const k of [1,8,13]){
  g.beginPath();g.roundRect(-130+k,-185+k,260-2*k,370-2*k,20-k);
  if(k===1){g.fillStyle=wash;g.fill()}
  g.strokeStyle=k===1?'#e4faff':k===8?'#dcb979':'#90bcd2';g.lineWidth=k===1?2:1;g.stroke()
 }
 if(!i){
  g.save();g.beginPath();g.rect(-114,-169,228,338);g.clip();
  for(let n=-320;n<=320;n+=15)for(let s of [-1,1])line(g,n-170*s,-170,n+170*s,170,'#8dcfff40',1);
  g.restore();
  for(let j=0;j<20;j++){g.rotate(Math.PI/10);g.strokeStyle='#edc99188';g.beginPath();g.ellipse(0,0,54,112,0,0,Math.PI*2);g.stroke()}
  g.beginPath();g.arc(0,0,69,0,7);g.clip();g.drawImage(logo,-73,-73,148,148);
 }else{
  for(let j=0;j<2;j++){
   g.rotate(Math.PI);stamp(g,'A',-92,-128,40,ink,serif);g.save();g.translate(-92,-105);g.scale(.115,.115);g.fillStyle=ink;g.fill(outline(path,path,0));g.restore();
   jewel(g,0,144,5);line(g,-55,144,-13,144,gold);line(g,13,144,55,144,gold)
  }
  g.scale(.735,.735);g.strokeStyle=ink;g.shadowColor=ink;g.shadowBlur=22;g.lineWidth=4;g.stroke(outline(path,path,0));
 }
 return cards[i]=canvas;
}
function deal(c,t){
 if(t<=4||t>7.72)return;
 const power=ease((t-4)/.55)*(1-ease((t-5.1)/1.1));
 c.save();c.globalCompositeOperation='lighter';
 for(const x of [217,244]){
  const glow=c.createRadialGradient(x,266,0,x,266,22);
  glow.addColorStop(0,'#acf1ff');glow.addColorStop(.24,'#308ccd');glow.addColorStop(1,'#005fa100');
  c.globalAlpha=power*.38;c.fillStyle=glow;c.fillRect(x-22,244,44,44);
 }
 c.restore();
 for(const side of [1,-1]){
  const age=t-4.29-(side<0?.21:0);
  if(age<=0)continue;
  const route=a=>{
   const p=ease(a/1.76),split=ease((t-6.02)/.95);
   return [mix(254+side*25,640+side*149,p)+side*223*split+90*Math.sin(Math.PI*p),mix(520,360,p)-Math.sin(Math.PI*p)*(side>0?154:30)-side*27*Math.sin(split*Math.PI)];
  };
  const [x,y]=route(age),p=ease(age/1.76),s=ease((t-6.02)/.95),flip=ease((age-.69)/.87);
  const a=ease(age/.29)*(1-ease((t-6.67)/.55)),z=.18+.82*p+.38*Math.sin(p*Math.PI);
  const roll=(1-p)*(-.1+side*.92*Math.sin(p*Math.PI))+side*(.14*p*(1-s)+.19*Math.sin(Math.PI*s));
  c.save();c.globalCompositeOperation='lighter';
  for(let k=0;k<85;k++){
   const h=k/85,[u,v]=route(age-.64*h),b=h*48;
   c.globalAlpha=.72*a*(1-ease((age-1.6)/.6))*(1-h)*p**.3;
   jewel(c,u+b*Math.sin(k*57),v+b*Math.cos(k*11+age*3),1.2+1.6*Math.sin(k)**2,k%3?'#7cd6ff':'#ffe6ad')
  }
  c.restore();
  c.save();c.translate(x,y);c.rotate(roll);
  c.scale(z,z);c.globalAlpha=a;
  const angle=Math.PI*flip,co=Math.cos(angle),sn=Math.sin(angle);
  const pitch=1.13*(1-ease(age/.86))+.26*sn;
  c.transform(Math.max(.009,Math.abs(co)),side*sn*Math.sin(pitch)*co,0,Math.cos(pitch),0,0);
  const img=texture(co>0?0:side===1?2:1);
  c.shadowColor='#65cfff99';c.shadowBlur=26*z;c.drawImage(img,-130,-185,260,370);c.shadowBlur=0;
  if(flip>0&&flip<1){
   c.beginPath();c.roundRect(-129,-184,258,368,19);c.clip();
   const k=flip*600-300,g=c.createLinearGradient(k-70,-25,k+70,25);
   g.addColorStop(0,'#cffaff00');g.addColorStop(.5,'#cffaff66');g.addColorStop(1,'#cffaff00');c.fillStyle=g;c.fillRect(-130,-185,260,370)
  }
  c.restore();
  if(t>6.62){
   c.save();c.globalCompositeOperation='lighter';
   for(let j=0;j<180;j++){
    const h=ease((t-6.62-.29*Math.sin(j*45)**2)/.8),r=j*Math.PI/90;
    const d=Math.min(127/Math.abs(Math.cos(r)),181/Math.abs(Math.sin(r)));
    c.globalAlpha=.8*Math.sin(Math.PI*h);
    jewel(c,x+Math.cos(r)*(d+h*76)+h*29*Math.sin(j),y+Math.sin(r)*(d+h*50)-h*h*120,1+1.5*Math.sin(j)**2,j%3?'#98dcff':'#ffce87')
   }c.restore()
  }
 }
}
