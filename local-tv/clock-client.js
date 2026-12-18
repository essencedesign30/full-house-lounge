// One in-flight poll per controller. A command supersedes an older read.
function clockClient(request,render){
 let anchor=0,flight=null,current=null,connected=false,busy=false;
 const now=()=>anchor+performance.now();
 function reset(){
  flight?.abort();flight=null;current=null;connected=busy=false;
 }
 async function send(action='read',extra={}){
  const write=action!=='read';
  if(busy||(!write&&flight)||write&&!connected)return;
  flight?.abort();
  const controller=flight=new AbortController(),start=performance.now();
  const timeout=setTimeout(()=>controller.abort(),3000);
  busy=write;
  if(write)render('busy');
  try{
   const res=await request({action,version:current?.version,...extra},controller.signal);
   const data=await res.json();
   if(controller!==flight)return;
   if(!res.ok){
    connected=false;
    render('error',data.message||'Нет доступа к таймеру');
    return;
   }
   anchor=data.now-(start+performance.now())/2;
   const changed=data.clock.version!==current?.version;
   current=data.clock;connected=true;busy=false;
   render(action,current,changed);
  }catch{
   if(controller===flight){connected=false;render('error','Нет связи · повторное подключение…')}
  }finally{
   clearTimeout(timeout);
   if(controller===flight){flight=null;busy=false}
  }
 }
 return {send,reset,now,get enabled(){return connected&&!busy}};
}
