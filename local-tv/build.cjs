const fs = require('node:fs');
const {randomBytes} = require('node:crypto');
process.chdir(__dirname);
fs.mkdirSync('runtime', {recursive:true, mode:0o700});
if (!fs.existsSync('runtime/access')) {
  fs.writeFileSync('runtime/access', randomBytes(32).toString('hex'), {mode:0o600, flag:'wx'});
}
for (const name of ['admin','tv']) {
  const page = fs.readFileSync(name+'.template.html','utf8')
    .replace('{{schedule.js}}', () => fs.readFileSync('schedule.js','utf8'))
    .replace('{{notifications.js}}', () => fs.readFileSync('notifications.js','utf8'))
    .replace('{{players.js}}', () => fs.readFileSync('players.js','utf8'))
    .replace('{{card.js}}', () => fs.readFileSync('card.js','utf8').replace('/* seating */',()=>fs.readFileSync('seating.js','utf8')))
    .replace('{{card.css}}', () => fs.readFileSync('card.css','utf8'))
    .replace('{{render.js}}', () => fs.readFileSync('render.js','utf8'))
    .replace(/{{([\w.]+)}}/g, (_,asset) => {
      if (asset === 'CONTROL_KEY') {
        if (name !== 'admin') throw Error('Private key in TV template');
        return fs.readFileSync('runtime/access','utf8');
      }
      return fs.readFileSync('assets/'+asset,'base64');
    });
  fs.writeFileSync('runtime/'+name+'.html',page,{mode:0o600});
}
