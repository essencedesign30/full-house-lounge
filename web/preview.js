import { createController } from './controller.js';
import { view } from './view.js';
const svgTags=new Set(['svg','defs','clipPath','g','path','polygon','circle','rect','line','text']);
function h(tag,props,...children){
 const svg=svgTags.has(tag),node=svg?document.createElementNS('http://www.w3.org/2000/svg',tag):document.createElement(tag);
 for(const [name,value] of Object.entries(props??{})){
  if(name==='key'||name==='ref'||value==null||value===false)continue;
  if(name==='className'){if(svg)node.setAttribute('class',value);else node.className=value;}
  else if(name==='referrerPolicy')node.referrerPolicy=value;
  else if(name==='htmlFor')node.setAttribute('for',value);
  else if(name.startsWith('on')&&typeof value==='function')node.addEventListener(name==='onChange'&&tag==='input'&&!['checkbox','file'].includes(props.type)?'input':name.slice(2).toLowerCase(),value);
  else if(value===true)node.setAttribute(name,'');
  else node.setAttribute(svg&&name!=='viewBox'?name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()):name,String(value));
 }
 for(const child of children.flat(Infinity)){if(child!=null&&child!==false)node.append(child instanceof Node?child:document.createTextNode(String(child)));}
 if((tag==='input'||tag==='select')&&props?.value!==undefined)node.value=String(props.value);
 if(typeof props?.ref==='function')props.ref(node);
 return node;
}
const root=document.getElementById('app');
let page='',syncSeat=()=>{};
setInterval(()=>{if(!document.hidden)syncSeat()},3000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncSeat()});
createController((state,actions)=>{
 syncSeat=()=>state.page==='profile'?actions.refreshMember():actions.refreshSeating();
 window.onstorage=e=>{if(e.key==="fhl-schedule"&&state.page==="club"&&state.club?.screen==="event")void actions.refreshSeating();if(e.key==="fhl-schedule"&&state.page==="profile")void actions.refreshMember();if(e.key==="fhl-schedule"&&state.page==="club"&&state.club?.screen==="list"&&!state.busy&&!state.club.confirm)actions.loadClub(state.club.managing,{screen:"list"})};
 const previousFocus=document.activeElement;const key=state.page==='club'?state.page+state.club.managing+state.club.screen:state.page;const samePage=page===key;
 root.replaceChildren(view(h,state,actions));
 if(!samePage){page=key;window.scrollTo(0,0);}
 else if(previousFocus?.id){const candidate=document.getElementById(previousFocus.id);candidate?.focus({preventScroll:true});try{if(previousFocus.selectionStart!==null)candidate?.setSelectionRange(previousFocus.selectionStart,previousFocus.selectionEnd);}catch{}}
 else if(previousFocus?.tagName==='BUTTON'){const candidate=[...root.querySelectorAll('button')].find(x=>x.textContent===previousFocus.textContent&&!x.disabled);candidate?.focus({preventScroll:true});}
});
