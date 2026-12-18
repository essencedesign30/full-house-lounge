const fs = require('node:fs');
const {randomBytes} = require('node:crypto');
process.chdir(__dirname);
const server=process.argv.includes('--server');
const output=server?'../dist/desktop':'runtime';
fs.mkdirSync(output, {recursive:true, mode:0o700});
if (!server&&!fs.existsSync('runtime/access')) {
  fs.writeFileSync('runtime/access', randomBytes(32).toString('hex'), {mode:0o600, flag:'wx'});
}
for (const name of ['admin','tv','mobile']) {
  const page = fs.readFileSync(name+'.template.html','utf8')
    .replace('{{mobile.css}}', () => fs.readFileSync('mobile.css','utf8'))
    .replace('{{mobile.js}}', () => fs.readFileSync('mobile.js','utf8'))
    .replace('{{qr.js}}', () => fs.readFileSync(require.resolve('qrcode-generator'),'utf8'))
    .replace('{{clock-sync.js}}', () => fs.readFileSync('clock-sync.js','utf8'))
    .replace('{{clock-client.js}}', () => fs.readFileSync('clock-client.js','utf8'))
    .replace('{{structures.js}}', () => fs.readFileSync('structures.js','utf8'))
    .replace('{{access.js}}', () => fs.readFileSync('access.js','utf8'))
    .replace('{{schedule.js}}', () => fs.readFileSync('schedule.js','utf8'))
    .replace('{{notifications.js}}', () => fs.readFileSync('notifications.js','utf8'))
    .replace('{{players.js}}', () => fs.readFileSync('players.js','utf8'))
    .replace('{{card.js}}', () => fs.readFileSync('card.js','utf8').replace('/* scoring */',()=>fs.readFileSync('scoring.js','utf8')).replace('/* seating */',()=>fs.readFileSync('seating.js','utf8')))
    .replace('{{balance.js}}', () => fs.readFileSync('balance.js','utf8'))
    .replace('{{balance.css}}', () => fs.readFileSync('balance.css','utf8'))
    .replace('{{card.css}}', () => fs.readFileSync('card.css','utf8'))
    .replace('{{render.js}}', () => fs.readFileSync('render.js','utf8'))
    .replace(/{{([\w.]+)}}/g, (_,asset) => {
      if (asset === 'CONTROL_KEY') {
        if (name !== 'admin') throw Error('Private key in TV template');
        if(server)return '';return fs.readFileSync('runtime/access','utf8');
      }
      return fs.readFileSync('assets/'+asset,'base64');
    });
  fs.writeFileSync(output+'/'+name+'.html',server?page.replace('<script>','<script>window.serverDesktop=true;'):page,{mode:server?0o644:0o600});
}
