// Avisa a los buscadores compatibles con IndexNow (Bing, Yandex, Seznam…) de las páginas nuevas.
// Se ejecuta después de publicar la web, para que la clave ya esté en línea.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const f = path.join(ROOT, 'data/indexnow-pendientes.json');
if (!CFG.indexnowKey || !fs.existsSync(f)) process.exit(0);
const urls = JSON.parse(fs.readFileSync(f, 'utf8'));
if (!urls.length) process.exit(0);
const host = new URL(CFG.siteUrl).host;
const envia = () => fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host, key: CFG.indexnowKey, keyLocation: `${CFG.siteUrl.replace(/\/$/, '')}/${CFG.indexnowKey}.txt`, urlList: urls }),
});
const espera = ms => new Promise(r => setTimeout(r, ms));
await espera(60000);   // deja que la web recién publicada llegue a todos los servidores
let r = await envia();
for (let i = 0; i < 3 && r.status === 403; i++) { await espera(60000); r = await envia(); }
console.log(`IndexNow: ${urls.length} direcciones enviadas · respuesta ${r.status}`);
