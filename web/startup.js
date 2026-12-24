// The cinematic plays only on full app entry. The app loads behind it, and
// becomes available after four seconds on skip, or on completion/playback failure.
export function createStartupSplash(){
 const splash=document.getElementById('startup-splash');
 const video=document.getElementById('startup-video');
 const app=document.getElementById('app');
 const skip=document.getElementById('startup-skip');
 const status=document.getElementById('startup-status');
 if(!splash||!video||!app||!skip||!status)return ()=>{};
 const skipAfter=4;
 let ready=false,finished=false,closed=false,stallTimer;
 const updateSkip=()=>{
  skip.hidden=closed||finished||!ready||video.currentTime<skipAfter;
 };
 const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const close=()=>{
  if(closed)return;
  closed=true;
  clearTimeout(stallTimer);clearTimeout(deadline);
  video.pause();splash.hidden=true;
  app.removeAttribute('inert');app.removeAttribute('aria-hidden');
  video.removeAttribute('src');video.load();
 };
 const finish=()=>{if(closed)return;finished=true;video.pause();clearTimeout(stallTimer);if(ready)close()};
 const waitForPlayback=()=>{
  clearTimeout(stallTimer);
  stallTimer=setTimeout(finish,3500);
 };
 const deadline=setTimeout(finish,20000);
 skip.addEventListener('click',()=>{if(ready&&video.currentTime>=skipAfter)close()});
 video.addEventListener('timeupdate',updateSkip);
 video.addEventListener('playing',()=>clearTimeout(stallTimer));
 video.addEventListener('waiting',waitForPlayback);
 video.addEventListener('stalled',waitForPlayback);
 video.addEventListener('ended',finish);
 video.addEventListener('error',finish);
 if(reduced||video.ended||video.error){
  video.removeAttribute('autoplay');finish();
 }else{
  waitForPlayback();
  video.muted=true;
  video.play().catch(finish);
 }
 return state=>{
  if(closed)return;
  if(state.page==='load-error'||(state.page==='club'&&!state.busy&&state.error&&!state.club?.data)){close();return}
  if(state.page!=='loading'&&!state.busy&&state.progress){
   ready=true;
   if(finished){close();return}
   status.hidden=true;updateSkip();
  }
 };
}
