import fs from 'node:fs';
import path from 'node:path';
import {build,transformSync} from 'esbuild';
const sources=new Map([['web/mobile.js','demo/mobile.js'],['club.json','demo/club.json']].map(([to,from])=>[to,fs.readFileSync(from,'utf8')]));
const read=p=>sources.get(p)??fs.readFileSync(p.startsWith('web/')||p.startsWith('src/')?p:'src/'+p,'utf8');
const write=(p,s)=>sources.set(p,s);
for(const c of ['academy','learning']){
 const p='core/'+c+'.ts';
 const src=read(p).replace("import { readFileSync } from 'node:fs';","import contentJSON from '../content/"+(c==='academy'?'academy':'river')+"-v1.json';").replace(/JSON\.parse\(readFileSync\(new URL\([^\n]*?\.json',import\.meta\.url\),'utf8'\)\)/g,'contentJSON');
 if(src.includes('readFileSync'))throw Error(p);
 write(p,src);
}
const p='web/controller.js';
if(!read(p).includes('import {mobileRequest}'))write(p,"import {mobileRequest} from './mobile.js';\n"+read(p).replace("await fetch('/api/'","await mobileRequest('/api/'"));
write('web/club.js',read('web/club.js').replace('Тестовая запись · Без оплаты и брони места в клубе','Демо · Данные на устройстве · Без оплаты и брони места в клубе'));
const target=['safari15','chrome96'];
const files={name:'mobile',setup(builder){
 builder.onResolve({filter:/.*/},args=>({path:path.posix.join(path.posix.dirname(args.importer),args.path),namespace:'mobile'}));
 builder.onLoad({filter:/.*/,namespace:'mobile'},args=>({contents:read(args.path),loader:path.extname(args.path).slice(1)}));
}};
const js=(await build({entryPoints:['web/preview.js'],bundle:true,format:'iife',platform:'browser',write:false,target,minify:true,plugins:[files]})).outputFiles[0].text;
let css=transformSync(read('web/styles.css'),{target,loader:'css',minify:true}).code;
const lazyMedia=new Set(['frame-mercury-essence-animated.webp','frame-mercury-saturnalia-animated.webp',
 ...['crown','win-streak','hunter','marathon','consistency','fighter','ten-wins','monthly-no1'].map(id=>'frame-achievement-'+id+'-animated.webp')]);
css=css.replace(/url\(['"]?(?:\.\/)?([\w-]+\.webp)['"]?\)/g,(_,name)=>lazyMedia.has(name)?'url("./web/'+name+'")':'url(data:image/webp;base64,'+fs.readFileSync('web/'+name).toString('base64')+')');
const doc=read('web/preview.html').replace('src="./fhl-intro.mp4"','src="./web/fhl-intro.mp4"').replace('poster="./fhl-intro-poster.webp"',()=> 'poster="data:image/webp;base64,'+fs.readFileSync('web/fhl-intro-poster.webp').toString('base64')+'"').replace('<link rel="stylesheet" href="/styles.css">',()=>'<style>'+css+'</style>').replace('<script type="module" src="/preview.js"></script>',()=>'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>');
const checked=[...lazyMedia].reduce((html,name)=>html.replaceAll('./web/'+name,''),doc);
if(checked.includes('.webp')||doc.includes('fetch('))throw Error('Network reference left');
fs.writeFileSync('index.html',doc);
console.log('Demo ready: index.html');
