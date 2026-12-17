const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
require('./build.cjs');process.chdir(path.join(__dirname,'runtime'));
const ip=Object.entries(os.networkInterfaces()).filter(([k])=>/^en\d+$/.test(k)).flatMap(([,a])=>a).find(i=>i.family==='IPv4'&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))?.address;
if(!ip)throw Error('Подключите Mac к локальной сети');
const port=8789,link='http://'+ip+':'+port+'/tv',secret=fs.readFileSync('access','utf8'),file='broadcast.json';
let current=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null;
const send=(r,code,v)=>{r.writeHead(code,{'Content-Type':'application/json'});r.end(JSON.stringify(v))};
function serve(local){const addr=local?'127.0.0.1':ip;
const server=http.createServer((q,r)=>{
 r.setHeader('Cache-Control','no-store');r.setHeader('X-Frame-Options','DENY');
 if(q.headers.host!==addr+':'+port)return send(r,403,null);
 if(q.method==='GET'&&(q.url==='/tv'||q.url==='/')){
 r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return fs.createReadStream('tv.html').pipe(r)}
 if(q.method==='GET'&&q.url==='/state')return send(r,200,{now:Date.now(),clock:current?.clock||null});
 if(!local||q.url!=='/cast'||q.headers.origin!=='null')return send(r,403,null);
 r.setHeader('Access-Control-Allow-Origin','null');r.setHeader('Access-Control-Allow-Headers','X-Control,Content-Type');r.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');r.setHeader('Access-Control-Allow-Private-Network','true');
 if(q.method==='OPTIONS')return send(r,204,null);
 if(q.headers['x-control']!==secret)return send(r,403,null);
 const status=()=>send(r,200,{link,id:current?.id,title:current?.clock.config.title,version:current?.clock.version});
 if(q.method==='GET')return status();
 if(q.method!=='POST')return send(r,405,null);
 let body='';q.setEncoding('utf8');q.on('data',d=>{body+=d;if(body.length>100000)q.destroy()});
 q.on('end',()=>{try{
 const {id,clock,action}=JSON.parse(body);
 if(action==='update'&&current?.id!==id)return status();
 const next=action==='stop'?null:{id,clock};
 if(next&&(!id||!clock?.config?.rows?.length))return send(r,400,null);
 fs.writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600});fs.renameSync(file+'.tmp',file);current=next;status()
 }catch{send(r,400,null)}})
});server.listen(port,addr,()=>console.log(local?'Пульт подключён':link))}
serve(false);serve(true)
