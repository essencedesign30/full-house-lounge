import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';

const root=new URL('../',import.meta.url);
const paths=new Map([
 ['/', ['index.html','text/html; charset=utf-8']],
 ['/index.html',['index.html','text/html; charset=utf-8']],
 ['/web/fhl-intro.mp4',['web/fhl-intro.mp4','video/mp4']],
 ...['essence','saturnalia'].map(name=>['/web/frame-mercury-'+name+'-animated.webp',['web/frame-mercury-'+name+'-animated.webp','image/webp']]),
 ...['crown','win-streak','hunter','marathon','consistency','fighter','ten-wins','monthly-no1'].map(name=>['/web/frame-achievement-'+name+'-animated.webp',['web/frame-achievement-'+name+'-animated.webp','image/webp']])
]);
createServer((req,res)=>{
 const path=new URL(req.url??'/','http://127.0.0.1').pathname, asset=paths.get(path);
 if(!asset||req.method!=='GET'){res.writeHead(404);res.end();return}
 try{
  const [filename,type]=asset,bytes=readFileSync(new URL(filename,root));
  const headers={'Content-Type':type,'Cache-Control':'no-store'};
  if(type==='video/mp4'){
   const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range??'');
   const start=range?Number(range[1]):0,end=range&&range[2]?Math.min(bytes.length-1,Number(range[2])):bytes.length-1;
   if(start>end||start>=bytes.length){res.writeHead(416,{'Content-Range':'bytes */'+bytes.length});res.end();return}
   headers['Accept-Ranges']='bytes';headers['Content-Length']=end-start+1;
   if(range)headers['Content-Range']=`bytes ${start}-${end}/${bytes.length}`;
   res.writeHead(range?206:200,headers);res.end(bytes.subarray(start,end+1));return;
  }
  res.writeHead(200,headers);res.end(bytes);
 }catch{res.writeHead(404);res.end()}
}).listen(Number(process.env.PORT??58781),'127.0.0.1',()=>console.log('Full House Lounge demo · http://127.0.0.1:'+(process.env.PORT??58781)));
