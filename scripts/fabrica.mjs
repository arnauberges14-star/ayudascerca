// LA FÁBRICA: cada día descarga de la BDNS las convocatorias nuevas de toda España,
// se queda con las que son para particulares, familias, autónomos y empresas, y regenera la web.
//
//   node scripts/fabrica.mjs              solo lo nuevo desde la última vez (rápido: unos minutos)
//   node scripts/fabrica.mjs --completo   vuelve a mirar los últimos 120 días (la primera vez, y una vez por semana)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const API = 'https://www.infosubvenciones.es/bdnstrans/api';
const BRUTO = path.join(ROOT, 'data/bruto.json');
const ESTADO = path.join(ROOT, 'data/estado.json');
const PAUSA = 350;                 // ms entre peticiones: la API es pública y hay que tratarla bien
const DIAS_COMPLETO = 120;
const VERSION = 2;                 // al subirla, la siguiente ejecución hace un repaso completo

const hoy = new Date();
const estado = fs.existsSync(ESTADO) ? JSON.parse(fs.readFileSync(ESTADO, 'utf8')) : {};
const completo = process.argv.includes('--completo') || !estado.ultima || estado.version !== VERSION || (hoy.getDay() === 1 && estado.completo !== hoy.toISOString().slice(0, 10));   // los lunes, un repaso completo (solo una vez)
const desde = completo ? new Date(Date.now() - DIAS_COMPLETO * 864e5) : new Date(new Date(estado.ultima).getTime() - 3 * 864e5);

const dma = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
const duerme = ms => new Promise(r => setTimeout(r, ms));
async function json(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'AyudasCerca/1.0 (buscador de ayudas públicas)' } });
      if (r.ok) return r.json();
    } catch { }
    await duerme(3000 * (i + 1));
  }
  throw new Error('No responde: ' + url);
}

// Ruido: subvenciones ya adjudicadas a alguien concreto, convenios, premios y concursos
const RUIDO = /conveni|convenio|nominativ|concesi[oó]n directa|concessi[oó] directa|adjudicaci[oó]n directa|addenda|exclosa|exclòs|excluida|ajut extra|participaci|compra accions|associaci|asociaci|fundaci|club |afa |ampa|concurs|concurso|premi|certamen|rua |carnaval|carnestoltes|pessebre|belén|sorteo|anulada|\bsl\b|s\.l\.|gratificacion/i;
const corta = (s, n) => { s = (s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s\S*$/, '') + '…' : s; };

const anteriores = fs.existsSync(BRUTO) ? JSON.parse(fs.readFileSync(BRUTO, 'utf8')) : [];
const yaTengo = new Set(anteriores.map(a => a.id));

console.log(`${completo ? 'Repaso completo' : 'Solo novedades'} desde el ${dma(desde)}`);
const candidatas = new Map();
for (const [b, tipo] of [['F', 1], ['E', 3]]) {          // 1: personas físicas · 3: pymes y personas con actividad económica
  for (let p = 0; p < 60; p++) {
    const j = await json(`${API}/convocatorias/busqueda?vpd=GE&order=fechaRecepcion&direccion=desc&fechaDesde=${dma(desde)}&fechaHasta=${dma(hoy)}&tiposBeneficiario=${tipo}&page=${p}&pageSize=500`);
    for (const x of j.content) {
      if (RUIDO.test(x.descripcionLeng || x.descripcion || '')) continue;
      const ya = candidatas.get(x.numeroConvocatoria);
      candidatas.set(x.numeroConvocatoria, ya && ya.b !== b ? { ...ya, b: 'FE' } : { ...x, b });
    }
    if (j.last) break;
    await duerme(PAUSA);
  }
}
console.log(`Candidatas: ${candidatas.size}`);

const nuevas = [];
let n = 0;
for (const x of candidatas.values()) {
  if (++n % 100 === 0) console.log(`  fichas leídas: ${n}`);
  if (!completo && yaTengo.has(x.numeroConvocatoria)) continue;
  try {
    const c = await json(`${API}/convocatorias?vpd=GE&numConv=${x.numeroConvocatoria}`);
    if (!/concurrencia/i.test(c.tipoConvocatoria || '')) continue;      // las de concesión directa ya tienen destinatario
    const o = { id: c.codigoBDNS, t: corta(c.descripcion, 420), o: corta(c.organo.nivel3 || c.organo.nivel2, 80), n1: c.organo.nivel1[0], d: c.fechaRecepcion, b: x.b };
    if (c.descripcionLeng) o.tl = corta(c.descripcionLeng, 420);
    if (o.n1 === 'L' || o.n1 === 'A') o.n2 = c.organo.nivel2;
    if (c.presupuestoTotal) o.p = Math.round(c.presupuestoTotal);
    if (c.fechaInicioSolicitud) o.fi = c.fechaInicioSolicitud;
    if (c.fechaFinSolicitud) o.ff = c.fechaFinSolicitud; else if (c.textFin) o.tf = corta(c.textFin, 160);
    if (/^https?:/.test(c.sedeElectronica || '')) o.s = c.sedeElectronica.trim();
    const r = (c.regiones || []).map(r => (r.descripcion || '').split(' ')[0]).filter(Boolean);
    if (r.length) o.r = r;
    if (c.descripcionFinalidad) o.fin = c.descripcionFinalidad.slice(0, 40);
    nuevas.push(o);
  } catch (e) { console.warn('  error', x.numeroConvocatoria, e.message); }
  await duerme(PAUSA);
}

// Junta lo nuevo con lo anterior y olvida lo que ya no sirve (más de un año)
const limite = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
const todas = new Map(anteriores.filter(a => a.d >= limite).map(a => [a.id, a]));
for (const a of nuevas) todas.set(a.id, a);
fs.writeFileSync(BRUTO, JSON.stringify([...todas.values()]));
fs.writeFileSync(ESTADO, JSON.stringify({ ultima: hoy.toISOString().slice(0, 10), completo: completo ? hoy.toISOString().slice(0, 10) : estado.completo, version: VERSION }));
console.log(`Nuevas o actualizadas: ${nuevas.length} · total guardadas: ${todas.size}`);

const node = process.execPath;
execFileSync(node, [path.join(ROOT, 'scripts/prepara.mjs')], { stdio: 'inherit' });
if (process.env.ANTHROPIC_API_KEY) execFileSync(node, [path.join(ROOT, 'scripts/resumenes.mjs')], { stdio: 'inherit' });
execFileSync(node, [path.join(ROOT, 'scripts/build.mjs')], { stdio: 'inherit' });
