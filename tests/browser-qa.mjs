import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp,readFile,rm,writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPreviewServer } from '../src/server/preview.ts';
import { createAuth } from '../src/server/auth.ts';
import { createSqliteStore } from '../src/server/sqlite.ts';
const candidates=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'];
const browserPath=candidates.find(p=>p&&existsSync(p));
if(!browserPath)throw new Error('Set CHROME_PATH to a Chromium browser');
const dir=await mkdtemp(join(tmpdir(),'fhl-browser-'));
async function localFixture(){
 const store=createSqliteStore(join(dir,'qa.sqlite'));
 const server=createPreviewServer(store,createAuth({mode:'dev',demoManager:true}));
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {url:'http://127.0.0.1:'+server.address().port,attempts:async()=> (await store.history('local-demo')).length,
  stop:async()=>{await new Promise(resolve=>server.close(resolve));await store.close();}};
}
const stack=process.argv.includes('--stack');
const {url,stop,attempts}=stack?await (await import('./stack-fixture.mjs')).stackFixture():await localFixture();
const browser=spawn(browserPath,['--headless=new','--disable-gpu','--no-sandbox','--disable-extensions','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+join(dir,'profile'),'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let stderr='';
browser.stderr.on('data',b=>{stderr+=b.toString();});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let socket, failure;
try{
 let port;
 const startupDeadline=Date.now()+30000;
 while(!port&&Date.now()<startupDeadline){try{port=(await readFile(join(dir,'profile','DevToolsActivePort'),'utf8')).split('\n')[0].trim();}catch{if(browser.exitCode!==null)break;await delay(100);}}
 if(!port)throw new Error('Browser did not start: '+stderr.slice(-1000));
 const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(4000)})).json();
 const target=tabs.find(t=>t.type==='page');
 socket=new WebSocket(target.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('WebSocket timeout')),4000);socket.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});socket.addEventListener('error',()=>{clearTimeout(timer);reject(new Error('WebSocket failed'));},{once:true});}); console.log('Browser DevTools connected');
 let id=0;const pending=new Map();
 socket.addEventListener('message',event=>{const message=JSON.parse(event.data);if(message.id&&pending.has(message.id)){const {resolve,reject}=pending.get(message.id);pending.delete(message.id);message.error?reject(new Error(JSON.stringify(message.error))):resolve(message.result);}});
 function cdp(method,params={}){return new Promise((resolve,reject)=>{const n=++id;const timer=setTimeout(()=>{pending.delete(n);reject(new Error('CDP timeout: '+method));},5000);pending.set(n,{resolve:(r)=>{clearTimeout(timer);resolve(r);},reject:(e)=>{clearTimeout(timer);reject(e);}});socket.send(JSON.stringify({id:n,method,params}));});}
 async function evaluate(expression){const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
 async function until(expression){for(let i=0;i<80;i++){if(await evaluate(expression))return;await delay(100);}throw new Error('Timeout: '+expression+'; body: '+await evaluate('document.body.innerText'));}
 const has=text=>'document.body?.innerText.toLowerCase().includes('+JSON.stringify(text.toLowerCase())+')';
 async function click(text){const expression='[...document.querySelectorAll("button")].find(b=>b.textContent.includes('+JSON.stringify(text)+')&&!b.disabled)?.click()';await evaluate(expression);}
 async function viewport(width,height){await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true,screenWidth:width,screenHeight:height});}
 await cdp('Page.enable');await viewport(390,844);await cdp('Page.navigate',{url});
 const aligned=async selector=>assert.equal(await evaluate('Array.from(document.querySelectorAll('+JSON.stringify(selector)+')).every(el=>{const style=getComputedStyle(el);return style.fontVariantNumeric.includes("lining-nums")&&style.fontVariantNumeric.includes("tabular-nums")&&!style.fontFamily.includes("Georgia")})'),true);
 await until(has('Ближайший турнир'));
 await aligned('.date-tile strong');
 await until(has(stack?'Привет, ClubTester!':'Привет, essence!'));
 assert.equal(await evaluate('document.querySelector(".nav-button.active").textContent'),'Главная');
 assert.equal(await evaluate('document.querySelector(".tour-title").textContent'),'Классический холдем');
 assert.equal(await evaluate('document.querySelectorAll(".tour-card").length'),1);
 assert.equal(await evaluate('document.querySelectorAll(".event-row .event-text strong").length>=2'),true);
 assert.equal(await evaluate('document.querySelector(".tour-join").textContent'),'Записаться');
 assert.equal(await evaluate('document.querySelector(".tour-details").hidden'),true);
 await aligned('.tour-start,.tour-date,.tour-tick strong,.tour-counts strong');
 const cssColor=(selector,pseudo='')=>evaluate('getComputedStyle(document.querySelector('+JSON.stringify(selector)+'),'+JSON.stringify(pseudo)+').backgroundColor');
 assert.equal(await cssColor('.tour-card','::before'),'rgb(6, 84, 57)');
 assert.equal(await cssColor('.tour-label'),'rgb(153, 34, 54)');
 assert.equal(await evaluate('document.querySelector(".tour-artwork").dataset.cover'),'classic');
 await until('getComputedStyle(document.querySelector(".tour-artwork")).backgroundImage.includes("cover-classic")');
 for(const width of [320,375,390,520]){
  await viewport(width,844);
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth && [".tour-title",".tour-header",".tour-label"].every(s=>document.querySelector(s).getBoundingClientRect().right<=document.querySelector(".tour-artwork").getBoundingClientRect().right-document.querySelector(".tour-artwork").getBoundingClientRect().width*.50)'),true,'Tournament heading and illustration fit at '+width);
 }
 await viewport(390,844);
 const initialTime=await evaluate('document.querySelector(".tour-ticks").textContent');
 await until('document.querySelector(".tour-ticks").textContent!=='+JSON.stringify(initialTime));
 await click('Подробнее');await until(has('Стартовый стек'));
 assert.equal(await evaluate('document.querySelectorAll(".tour-perk").length'),4);
 assert.equal(await evaluate('document.querySelector(".tour-more").getAttribute("aria-expanded")'),'true');
 await click('Записаться');await until(has('На рассмотрении'));
 assert.equal(await evaluate('document.querySelector(".tour-meter").value'),1);
 await click('Отменить заявку');await until(has('освободить место'));await click('Оставить');
 await until(has('Отменить заявку'));await click('Отменить заявку');await click('Да, отменить');
 await until('document.querySelector(".tour-join")?.textContent==="Записаться"&&!document.querySelector(".tour-join").disabled');
 assert.equal(await evaluate('document.querySelector(".tour-meter").value'),0);
 await click('Подробнее');await until('document.querySelector(".tour-details").hidden');
 await click('Турбо');await until(has('К расписанию'));
 assert.equal(await evaluate('document.querySelector(".tour-title").textContent'),'Турбо');
 assert.equal(await evaluate('document.querySelectorAll(".tour-card.is-listing").length'),1);
 assert.equal(await evaluate('document.querySelector(".tour-artwork").dataset.cover'),'turbo');
 await click('К расписанию');await until(has('Ближайший турнир'));
 await click('Академия');await until(has('Начать урок'));await aligned('.lesson-number');
 assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
 const shot=async label=>{if(process.env.QA_CLUB_DIR){const result=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(join(process.env.QA_CLUB_DIR,label+'.png'),Buffer.from(result.data,'base64'));}};
 if(stack){
  await until('document.documentElement.dataset.tgReady==="yes"');
  await evaluate('document.documentElement.style.cssText="--tg-safe-area-inset-top:18px;--tg-content-safe-area-inset-top:24px;--tg-safe-area-inset-bottom:22px;--tg-viewport-stable-height:730px"');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".topbar")).paddingTop'),'42px');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".bottom-nav")).paddingBottom'),'22px');
  await evaluate('document.documentElement.style.cssText=""');
 }
 await shot('home');
 assert.equal(await evaluate('document.querySelector(".lesson-card h2").textContent.includes("Позиция")'),true);
 await click('Начать урок');await until('document.querySelector(".poker-table .hero[data-position=BTN]")!==null');
 assert.equal(await evaluate('document.querySelectorAll(".poker-table .hero[data-position=BTN] .dealer-marker").length'),1);
 assert.equal(await evaluate('document.querySelectorAll(".poker-table .opponent .dealer-marker").length'),0);
 await evaluate('document.querySelector(".glossary summary").click()');
 assert.equal(await evaluate('document.querySelector(".glossary").open'),true);
 await click('← Академия');await until(has('КАРТА ОБУЧЕНИЯ'));
 await click('Цена колла');await until(has('ОТКРЫТАЯ РАЗДАЧА'));
 assert.equal(await evaluate('document.querySelectorAll(".poker-table [data-position=BTN] .dealer-marker").length'),1);
 assert.equal(await evaluate('document.querySelectorAll(".poker-table [data-position=BB] .dealer-marker").length'),0);
 assert.equal(await evaluate('document.querySelectorAll(".pcard.back").length'),0);
 await click('Попробовать самостоятельно');await until(has('Твоё решение'));
 assert.equal(await evaluate('document.querySelectorAll(".pcard.back").length'),2);
 assert.equal(await evaluate('[...document.querySelectorAll(".decision-row button")].length'),2);
 await viewport(320,720);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
 await viewport(390,844);
 if(process.env.QA_SCREENSHOT){const shot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(process.env.QA_SCREENSHOT,Buffer.from(shot.data,'base64'));}
 await click('Уравнять');await until(has('Вариант с повышенным риском'));assert.equal(await evaluate('document.querySelectorAll(".pcard.back").length'),0);
 await click('Вернуться в Академию');await until(has('1 / 6'));
 await cdp('Page.reload');await until(has('Ближайший турнир'));await click('Академия');await until(has('1 / 6'));
 await click('Последний разбор');await until(has('Вариант с повышенным риском'));
 await click('Повторить ситуацию');await until(has('Твоё решение'));
 await click('Сбросить');await until(has('Предпочтительный вариант в примере'));
 await click('Вернуться в Академию');await until(has('Попыток: 2'));
 await click('Практика');await until(has('САМОСТОЯТЕЛЬНЫЕ ЗАДАНИЯ'));
 await click('Позиция: кто ходит первым');await until(has('Твоё решение'));
 assert.equal(await evaluate('document.querySelectorAll(".poker-table .opponent[data-position=BTN] .dealer-marker").length'),1);
 await click('Я — большой блайнд');await until(has('Ошибка в правилах'));
 await click('Повторить ситуацию');await until(has('Твоё решение'));
 await click('Соперник — дилер (BTN)');await until(has('Верный ответ'));
  await click('Вернуться в Академию');await until(has('2 / 6'));
 await click('Практика');await until(has('САМОСТОЯТЕЛЬНЫЕ ЗАДАНИЯ'));
 await click('Флеш-дро: ждём одну карту');await until(has('Твоё решение'));
 await click('Уравнять 5 000');await until(has('Вариант с повышенным риском'));
 assert.equal(await evaluate('document.querySelector(".decision-assessment").innerText.includes("19,6%")'),true);
 assert.equal(await evaluate('document.querySelector(".result-label").classList.contains("caution")'),true);
 await viewport(320,720);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
 await viewport(390,844);
 await click('Вернуться в Академию');await until(has('3 / 6'));
 await click('Профиль');await until(has('РОЗА НАВЫКОВ'));
 await until(has('Глобальный рейтинг'));await until(has('Награды'));
 assert.equal(await evaluate('document.querySelector(".rating-line strong").innerText'),stack?'№ 1 из 1':'№ 1 из 3');
 await aligned('.rating-line strong');
 await click('Каталог рамок');await until(has('Примерь рамку'));
 assert.equal(await evaluate('location.hash'),'#frames');
 assert.equal(await evaluate('document.querySelectorAll(".frame-choice .frame-art").length'),stack?5:6);
 assert.equal(await evaluate('Array.from(document.querySelectorAll(".frame-choice .frame-art")).every(el=>el.getAnimations({subtree:true}).length>0)'),true);
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await until('Array.from(document.querySelectorAll(".frame-art")).every(el=>!el.getAnimations({subtree:true}).length)');
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 await evaluate('document.getElementById("choose-matrix").click()');await until(has('Надеть «Матрица»'));
 assert.equal(await evaluate('document.querySelectorAll(".matrix-arrival").length'),32);
 await click('Надеть «Матрица»');await until(has('На аватаре — Матрица'));
 await cdp('Page.reload');await until(has('На аватаре — Матрица'));
 await click('← В профиль');await until('document.querySelector(".player-banner .ring-matrix .matrix-rain")!==null');
 await click('Главная');await until('document.querySelectorAll(".welcome .matrix-arrival").length===20');
 await click('Профиль');await until(has('Каталог рамок'));await click('Каталог рамок');
 await click('Золото');await until(has('Надеть «Золото»'));await click('Надеть «Золото»');await until(has('На аватаре — Золото'));
 if(stack)assert.equal(await evaluate('document.getElementById("choose-ascii")'),null);
 else{
  await evaluate('document.getElementById("choose-ascii").click()');await until(has('Надеть «essence ASCII»'));
  assert.equal(await evaluate('document.querySelectorAll(".code-wheel text").length'),36);
  await click('Надеть «essence ASCII»');await until(has('На аватаре — essence ASCII'));
  await cdp('Page.reload');await until(has('На аватаре — essence ASCII'));
  await click('← В профиль');await until('document.querySelector(".player-banner .ring-ascii .signature-tag")!==null');
  await click('Главная');await until('document.querySelector(".welcome .ring-ascii .code-wheel")!==null');
  await click('Профиль');await until(has('Каталог рамок'));await click('Каталог рамок');
  await click('Золото');await until(has('Надеть «Золото»'));await click('Надеть «Золото»');await until(has('На аватаре — Золото'));
 }
 await click('Чемпион');await until(has('Надеть «Чемпион»'));
 await click('← В профиль');await until('document.querySelector(".player-banner .ring-gold")!==null');
 await click('Каталог рамок');await until(has('Примерь рамку'));
 await click('Рубин');await until(has('Надеть «Рубин»'));await click('Надеть «Рубин»');await until(has('На аватаре — Рубин'));
 await click('← В профиль');await until('document.querySelector(".player-banner .ring-ruby")!==null');
 await click('Изменить аватар');await until(has('Фото профиля'));
 await evaluate(`(async()=>{
  const canvas=document.createElement("canvas");canvas.width=80;canvas.height=120;
  const ctx=canvas.getContext("2d");ctx.fillStyle="#00452c";ctx.fillRect(0,0,80,120);
  const blob=await new Promise(r=>canvas.toBlob(r));
  const dt=new DataTransfer();dt.items.add(new File([blob],"test.png",{type:"image/png"}));
  const input=document.getElementById("photo-file");input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));
 })()`);
 await until('document.querySelector(".player-banner img")?.naturalWidth===320');
 await cdp('Page.reload');await until('document.querySelector(".welcome .ring-ruby img")?.naturalWidth===320');
 await click('Профиль');await until(has('Изменить аватар'));await click('Изменить аватар');await until(has('Сбросить фото'));
 await click('Сбросить фото');await until('!document.querySelector(".player-banner img")');await click('Закрыть настройки');
 await click('Каталог рамок');await until(has('Примерь рамку'));
 await cdp('Page.reload');await until(has('На аватаре — Рубин'));
 await click('Золото');await until(has('Надеть «Золото»'));await click('Надеть «Золото»');await until(has('На аватаре — Золото'));
 await click('← В профиль');await until(has('РОЗА НАВЫКОВ'));
 await until('!document.querySelector(".appearance")');
 assert.equal(await evaluate('document.querySelectorAll(".skill-row").length'),6);
 assert.equal(await evaluate('document.querySelectorAll("svg.radar").length'),1);
 assert.equal(await evaluate('document.body.innerText.includes("Недостаточно данных")'),true);
 await viewport(320,720);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
 await viewport(390,844);
 if(process.env.QA_PROFILE_SCREENSHOT){const shot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(process.env.QA_PROFILE_SCREENSHOT,Buffer.from(shot.data,'base64'));}
 const before=await attempts();
 await click('Калькулятор');await until(has('УЧЕБНЫЕ ИНСТРУМЕНТЫ'));
 await click('Рассчитать цену колла');await until('document.querySelector(".calc-hero-metric")!==null');
 assert.equal(await evaluate('document.querySelector(".calc-hero-metric strong").textContent.replace(/\\s/g,"")'), '25%');
 await evaluate('(()=>{const input=document.getElementById("odds-call");input.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"3000");input.dispatchEvent(new Event("input",{bubbles:true}));})()');
 assert.equal(await evaluate('document.getElementById("odds-call").value'), '3000');
 await click('Рассчитать цену колла');await until('document.querySelector(".calc-refund")!==null');
 assert.ok((await evaluate('document.querySelector(".calc-refund").textContent')).replace(/\s/g,'').includes('3000'));
 await click('Распределение банка');await until('document.querySelectorAll(".calc-player").length===3');
 assert.equal(await evaluate('document.getElementById("side-button").value'),'3');
 await click('Распределить банк');await until('document.querySelectorAll(".pot-result").length===2');
 assert.equal(await evaluate('document.querySelector(".calc-hero-metric strong").textContent.replace(/\\s/g,"")'),'19000фишек');
 await click('Пример: ничья и возврат');await until('document.querySelectorAll(".calc-player").length===5');
 assert.equal(await evaluate('document.getElementById("fold-3").checked'),true);
 await click('Распределить банк');await until('document.querySelectorAll(".pot-result").length===3');
 assert.equal(await evaluate('document.querySelectorAll(".calc-refund").length'),1);
 assert.equal(await evaluate('document.querySelector(".calc-result").innerText.includes("нечётная фишка")'),true);
 await viewport(320,720);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
 await viewport(390,844);
 if(process.env.QA_CALC_SCREENSHOT){await evaluate('document.querySelector(".calc-result").scrollIntoView()');const shot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(process.env.QA_CALC_SCREENSHOT,Buffer.from(shot.data,'base64'));}
 await click('Покерный стол');await until('document.querySelectorAll(".sim-player").length===2');
 await click('+ Добавить соперника');await until('document.querySelectorAll(".sim-player").length===3');
 await evaluate('document.querySelectorAll(".remove-player")[1].click()');await until('document.querySelectorAll(".sim-player").length===2');
 await evaluate('document.getElementById("sim-board-0").click()');await until('document.querySelector(".card-picker-sheet")!==null');
 await viewport(320,720);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);await viewport(390,844);
 await evaluate('document.getElementById("pick-3s").click()');await until('document.querySelector(".card-picker-sheet")===null');
 await evaluate('document.getElementById("sim-board-1").click()');await until('document.querySelector(".card-picker-sheet")!==null');
 assert.equal(await evaluate('document.getElementById("pick-3s").disabled'),true);
 await evaluate('document.getElementById("pick-8s").click()');await until('document.querySelector(".card-picker-sheet")===null');
 await click('Пример: флеш-дро');await until('document.querySelector(".sim-stages .active").textContent==="Тёрн"');
 if(process.env.QA_TABLE_SCREENSHOT){await evaluate('document.querySelector(".sim-felt").scrollIntoView()');const shot=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(process.env.QA_TABLE_SCREENSHOT,Buffer.from(shot.data,'base64'));}
 await click('Рассчитать победителя');await until('document.querySelector(".table-results")!==null');
 assert.equal(await evaluate('document.querySelector(".table-results .calc-hero-metric strong").textContent'),'Соперник 1');
 assert.equal(await evaluate('document.querySelector(".table-results").innerText.includes("44 возможных")'),true);
 await click('Флоп');await until('document.querySelector(".sim-stages .active").textContent==="Флоп"');
 await click('Рассчитать победителя');await until('document.querySelector(".table-results")!==null');
 assert.equal(await evaluate('document.querySelector(".table-results").innerText.includes("990 возможных")'),true);
 await evaluate('document.getElementById("sim-board-4").click()');await until('document.querySelector(".card-picker-sheet")!==null');
 await evaluate('document.getElementById("suit-s").click()');await evaluate('document.getElementById("pick-As").click()');await until('document.querySelector(".card-picker-sheet")===null');
 await click('Рассчитать победителя');await until('document.querySelector(".table-results")!==null');
 assert.equal(await evaluate('document.querySelector(".table-results .calc-hero-metric strong").textContent'),'Ты');
 assert.equal(await evaluate('document.querySelector(".table-results").innerText.includes("Флеш")'),true);
 await click('Префлоп');await until('document.querySelector(".sim-stages .active").textContent==="Префлоп"');
 await click('Рассчитать победителя');await until('document.querySelector(".table-results")!==null');
 assert.equal(await evaluate('document.querySelector(".table-results .calc-hero-metric strong").textContent'),'Победителя ещё нет');
 assert.equal(await evaluate('document.querySelector(".table-results").innerText.includes("Приблизительная оценка")'),true);
 await viewport(320,720);assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);await viewport(390,844);
 assert.equal(await attempts(),before);
 const tap=async(sel)=>{await until('document.querySelector('+JSON.stringify(sel)+')!=null && !document.querySelector('+JSON.stringify(sel)+').disabled');await evaluate('document.querySelector('+JSON.stringify(sel)+').click()');};
 const field=async(id,value)=>{await evaluate('(()=>{const el=document.getElementById('+JSON.stringify(id)+');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,'+JSON.stringify(value)+');el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));})()');};
 const fits=async()=>assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll(".nav-button")].every(b=>b.scrollWidth<=b.clientWidth+1)'),true);
 await cdp('Network.enable');
 await cdp('Network.setBlockedURLs',{urls:['*/api/club']});
 await click('Главная');await until(has('Нет ответа от клуба'));
 await cdp('Network.setBlockedURLs',{urls:[]});await click('Обновить расписание');await until(has('Вводный вечер'));await fits();await shot('list');
 await click('Вводный вечер');await until(has('Подать тестовую заявку'));await click('Подать тестовую заявку');await until(has('На рассмотрении'));
 await click('Отменить заявку');await click('Да, отменить');await until(has('Подать заявку повторно'));await click('Подать заявку повторно');await until(has('На рассмотрении'));
 await click('К расписанию');await click('Управление');await until(has('Создать событие'));await click('Вводный вечер');
 await until(has('Подтвердить заявку'));await click('Подтвердить заявку');await until(has('Отметить явку'));await click('Отметить явку');await until(has('Снять отметку явки'));await click('Снять отметку явки');await until(has('Отметить явку'));
 await click('Отменить заявку');await click('Да, отменить');await until(has('Заявок пока нет'));
 await click('Скопировать');await until(has('Копия события'));await viewport(320,720);await fits();await field('event-capacity','11');
 await click('Предпросмотр карточки');await until(has('11 из 11'));await click('Сохранить в расписании');await until(has('Событие сохранено'));await fits();
 await click('Изменить');await until(has('Изменить событие'));await field('event-capacity','9');await click('Предпросмотр карточки');await until(has('9 из 9'));await click('Сохранить в расписании');await until(has('Событие сохранено'));
 await click('К расписанию');await click('Создать событие');await until(has('Новое событие'));await evaluate('(()=>{const s=document.querySelector("#event-template");s.value="classic";s.dispatchEvent(new Event("change",{bubbles:true}))})()');
 await until('document.querySelectorAll(".poster-option").length===4');
 await click('Mystery Bounty');await until('document.getElementById("cover-mystery-bounty").getAttribute("aria-pressed")==="true"');
 await click('Предпросмотр карточки');await until(has('24 из 24'));
 assert.equal(await evaluate('document.querySelector(".club-poster").dataset.cover'),'mystery-bounty');
 await click('Сохранить в расписании');await until(has('Событие сохранено'));
 await click('К расписанию');await until(has('За столами'));
 await tap('.club-stack>.club-stack .event-row');await until(has('Завершить турнир'));await click('Завершить турнир');await until(has('Подтвердить завершение'));await click('Подтвердить завершение');await until(has('Внести итог'));
 await fits();await click('Ты');await until(has('Внести показатели'));await click('Внести показатели');await until(has('Сохранить результат'));
 await field('stat-place','1');await field('stat-knockouts','2');await field('stat-reentries','0');await field('stat-extraChips','5000');await field('stat-points','48,75');await fits();
 await viewport(320,480);await fits();
 await cdp('Network.setBlockedURLs',{urls:['*/api/club/manage/result']});
 await click('Сохранить результат');await until(has('Нет ответа от клуба'));
 assert.equal(await evaluate('document.getElementById("stat-points").value'),'48,75');
 await cdp('Network.setBlockedURLs',{urls:[]});
 await click('Сохранить результат');await until(has('48,75'));await fits();
 await viewport(390,844);await shot('stats');await click('К участникам');await until(has('48,75 очк.'));await shot('roster');
 // The player's history must not expose the manager's draft.
 await click('Профиль');await until(has('Мои турниры'));await click('Мои турниры');
 await until(has('Итоги ещё не внесены'));
 assert.equal(await evaluate(has('48,75 очк.')),false);
 await click('Главная');await until(has('Управление'));await click('Управление');
 await until(has('Итоги турниров'));await click('Итоги турниров');await until(has('Выбери дату'));
 await tap('.event-row');await until(has('Опубликовать результаты'));
 for(const [place,points] of [['2','20'],['3','0']]){
  await click('Внести итог');await until(has('Внести показатели'));await click('Внести показатели');
  await until(has('Сохранить результат'));await field('stat-place',place);await field('stat-points',points);
  await click('Сохранить результат');await until(has('Исправить показатели'));await click('К участникам');
  await until(has('48,75 очк.'));
 }
 const acceptPublish=event=>{
  const msg=JSON.parse(event.data);
  if(msg.method==='Page.javascriptDialogOpening'&&msg.params.type==='confirm'){
   socket.removeEventListener('message',acceptPublish);
   void cdp('Page.handleJavaScriptDialog',{accept:true});
  }
 };
 socket.addEventListener('message',acceptPublish);
 await click('Опубликовать результаты');await until(has('Итоги опубликованы.'));
 await click('К итогам');await until(has('Выбери дату'));

 await click('К расписанию');await click('Итоги турниров');await until(has('Выбери дату'));await click('Классический холдем');await until(has('65 очк.'));await click('65 очк.');await until(has('Турнирные очки'));await click('К участникам');await click('К итогам');await click('К расписанию');await click('Журнал действий');await until(has('Добавлен результат'));await until(has('Событие завершено'));
 await click('Профиль');await until(has('Мои турниры'));await click('Мои турниры');await until(has('48,75 очк.'));await until(has('100 очк.'));await until(has('65 очк.'));
 assert.equal(await evaluate('document.querySelectorAll(".event-row").length'),3);
 await click('65 очк.');await until(has('Выбитые соперники'));assert.equal(await evaluate('document.querySelector(".metric-row:last-of-type strong").innerText'),'65');
 assert.equal(await evaluate('document.body.innerText.includes("Исправить показатели")'),false);
 await viewport(320,720);await fits();
 assert.equal(await attempts(),before);
 console.log('Browser QA passed: tournament details, timer, signup and cancellation, lining figures, animated frame gallery and reduced motion, photo and frame persistence, awards, standings, learning, three calculators, staff and personal tournament results at 320/390 px.');
}catch(error){failure=error;console.error(error);}
finally{
 socket?.close();browser.kill();await new Promise(resolve=>{if(browser.exitCode!==null)resolve();else{browser.once('exit',resolve);setTimeout(resolve,1500).unref();}});
 await stop();try{await rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{/* browser profile is temporary */}
 if(failure)process.exitCode=1;
}
