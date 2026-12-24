import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { createController } from './controller.js';
import { view } from './view.js';
import { createStartupSplash } from './startup.js';
const root=createRoot(document.getElementById('app')!);
const startup=createStartupSplash();
let page='';
createController((state:{page:string;club?:{managing:boolean;screen:string}},actions:unknown)=>{
  root.render(view(createElement,state,actions));
  startup(state);
  const key=state.page==='club'?state.page+state.club?.managing+state.club?.screen:state.page;
  if(page!==key){page=key;requestAnimationFrame(()=>window.scrollTo(0,0));}
});
