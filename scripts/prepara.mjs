// Limpia las convocatorias en bruto y deja data/ayudas.json lista para el generador.
// Uso: node scripts/prepara.mjs [--hoy=AAAA-MM-DD]
import fs from 'node:fs';
import path from 'node:path';
import { cargaTerritorio } from './lib.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const arg = process.argv.find(a => a.startsWith('--hoy='));
const HOY = arg ? arg.slice(6) : new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });

const N1 = { L: 'LOCAL', A: 'AUTONOMICA', E: 'ESTADO', O: 'OTROS' };
const MESES = { enero: 1, gener: 1, xaneiro: 1, febrero: 2, febrer: 2, febreiro: 2, marzo: 3, marc: 3, marzo_: 3, abril: 4, mayo: 5, maig: 5, maio: 5, junio: 6, juny: 6, xuno: 6, julio: 7, juliol: 7, xullo: 7, agosto: 8, agost: 8, septiembre: 9, setiembre: 9, setembre: 9, outubro: 10, octubre: 10, noviembre: 11, novembre: 11, novembro: 11, diciembre: 12, desembre: 12, decembro: 12 };
const NUMS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, diez: 10, deu: 10, quince: 15, quinze: 15, veinte: 20, vint: 20, treinta: 30, trenta: 30 };
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const sumaDias = (f, n) => { const t = new Date(f + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + Math.round(n)); return t.toISOString().slice(0, 10); };

// Las que no son para personas ni empresas (ayuntamientos, entidades...)
const NO_PUBLICO = /ayuntamientos|entidades locales|a los municipios|municipios de menos|ajuntaments o ens|als municipis de|ens locals|entitats municipals|\bESAL\b|subvenc\w+ a (entitats|entidades)|centros (privados )?concertados|centres privats concertats|comunidades de regantes|comunitats de regants|inversiones municipales|impartici[oó]n de cursos|entidades y actividades|entidades organizadoras|empresas de inserci|empreses d'inserci|centros especiales de empleo|centres especials de treball|L[ií]nia 2\. Entitats/i;

// Concursos, premios, ferias y sorteos: no son ayudas que la gente busque
const RUIDO = /concurso|\bconcurs\b|\bpremios?\b|\bpremis?\b|certamen|sorteo|\bferia\b|\bfira\b|mostra de|muestra de teatro|carnaval|carnestoltes|bel[eé]n|pessebre|lehiaketa|\bsari|jocs florals|hackathon/i;

// El registro dice que el plazo ya terminó (sin fecha): no se puede publicar como abierta
const YA_CERRADA = /(solicitudes|plazo|per[ií]odo|termini)[^.]{0,40}\b(cerrado|tancat|finalizado|finalitzat)\b/i;

// Días hábiles de verdad: sin fines de semana ni festivos nacionales
const FESTIVOS = new Set(['01-01', '01-06', '05-01', '08-15', '10-12', '11-01', '12-06', '12-08', '12-25']);
const VIERNES_SANTO = new Set(['2026-04-03', '2027-03-26', '2028-04-14', '2029-03-30']);
function sumaHabiles(f, n) {
  let d = f;
  for (let i = 0; i < n;) { d = sumaDias(d, 1); const s = new Date(d + 'T12:00:00Z').getUTCDay(); if (s && s !== 6 && !FESTIVOS.has(d.slice(5)) && !VIERNES_SANTO.has(d)) i++; }
  return d;
}
const ORDINALES = [[/decimo ?quint[oa]/, 'quince'], [/vigesim[oa]/, 'veinte'], [/trigesim[oa]/, 'treinta'], [/decim[oa]|\bdese\b/, 'diez']];

function estimaFin(a) {
  let t = (a.tf || '').toLowerCase().replace(/[`´’]/g, "'").normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (!t) return null;
  let m = t.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return { d: iso(m[3], m[2], m[1]), exacto: true };
  m = t.match(/(\d{1,2}) (?:d(?:e |'))?(\w+) (?:de |del )(\d{4})/);
  if (m && MESES[m[2]]) return { d: iso(m[3], MESES[m[2]], m[1]), exacto: true };
  if (/ultim dia de l'any|final del ano|fin de ano/.test(t)) return { d: `${a.d.slice(0, 4)}-12-31`, exacto: true };
  m = t.match(/todo el ano (\d{4})|tot l'any (\d{4})/);
  if (m) return { d: `${m[1] || m[2]}-12-31`, exacto: true };
  for (const [re, por] of ORDINALES) if (re.test(t) && /\bdia\b/.test(t)) { t = t.replace(re, por).replace(/\bdia (habil|natural)\b/, (x, y) => y === 'habil' ? 'dias habiles' : 'dias naturales').replace(/\bdia\b/, 'dias'); break; }
  m = t.match(/(\d+|un|una|uno|dos|tres|diez|deu|quince|quinze|veinte|vint|treinta|trenta)\s*(?:\(\d+\)\s*)?(dias|dies|mes(?:os|es)?)\s*(habils|habiles|laborales|naturals|naturales)?/);
  if (m) {
    const n = NUMS[m[1]] ?? +m[1], meses = m[2].startsWith('mes'), habiles = /habil|laboral/.test(m[3] || '');
    return { d: sumaDias(habiles && !meses ? sumaHabiles(a.fi || a.d, n) : sumaDias(a.fi || a.d, meses ? n * 30.5 : n), a.fi ? 0 : 10), exacto: false };
  }
  return null;
}

// Nombres propios que hay que recuperar al pasar un título a minúsculas
const T = cargaTerritorio(path.join(ROOT, 'data/territorio.json'));
const PROPIOS = [...new Set([...T.mun.map(m => m.n.replace(/^(el|la|els|les|l'|es|los|las|o|a|os|as) /i, '')), ...T.prov.map(p => p.n), ...T.ccaa.map(c => c.n), ...T.comCat.map(c => c.n), ...T.islas, 'España', 'Generalitat', 'Xunta', 'Junta de Andalucía', 'Gobierno de Canarias', 'Unión Europea', 'Fondo Social Europeo'])]
  .filter(n => n.length > 3).sort((a, b) => b.length - a.length).map(n => [n, n.toLowerCase(), new RegExp(`(^|[^\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'giu')]);
const SIGLAS = ['ESO', 'IBI', 'AIM', 'BOP', 'BOE', 'PAC', 'CEIP', 'I+D', 'I+D+i', 'R+D', 'PYME', 'PYMES', 'FSE', 'FEDER', 'TIC', 'DANA', 'IRPF'].map(s => [s, new RegExp(`(^|[^\\p{L}])${s.replace(/[+]/g, '\\+')}(?![\\p{L}])`, 'giu')]);
function recuperaPropios(s) {
  const low = s.toLowerCase();
  for (const [n, l, re] of PROPIOS) if (low.includes(l)) s = s.replace(re, (m, a) => a + n);
  for (const [g, re] of SIGLAS) s = s.replace(re, (m, a) => a + g);
  return s;
}
const mayusculas = s => { const l = s.replace(/[^A-Za-zÀ-ÿ]/g, ''); return l.length && l.replace(/[^A-ZÀ-Þ]/g, '').length / l.length > 0.6; };

// Arregla caracteres que llegan rotos del registro (una «?» en lugar de una tilde, una ñ o un apóstrofo)
const ROTOS = [
  [/\b([dlsnmDLSNM])\?(?=[aeiouhàèéíòóúAEIOUH])/g, "$1'"],
  [/([cs])i\?n\b/gi, '$1ión'], [/([cs])i\?ns\b/gi, '$1ions'], [/\?nes\b/g, 'ones'],
  [/a\?o(s?)\b/g, 'año$1'], [/A\?O(S?)\b/g, 'AÑO$1'], [/\b([Jj])\?venes/g, '$1óvenes'], [/([cs])i\?(?=[\s,.;:)]|$)/gi, '$1ió'],
  [/\?a\b/g, 'ía'], [/\?o\b/g, 'ío'],
];
const reparaRotos = t => t && t.includes('?') ? ROTOS.reduce((x, [re, por]) => x.replace(re, por), t) : t;

function limpiaTitulo(t) {
  let s = t.replace(/[`´’]/g, "'").replace(/l¿/gi, "l'").replace(/d¿/gi, "d'").replace(/\s+/g, ' ').trim();
  const ref = s.match(/^(.{0,200}?)\b(por (el|la) (que|cual) se (aprueba|convoca|establece|abre)n?|que aprueba[n]?|pola que se \w+|per la qual s'aprov\w+|per la qual es convoquen)\s+/i);
  const punto = s.match(/^(decreto|orden|resoluci[oó]n|acuerdo|df)\b[^.]{0,140}\d[^.]{0,60}\.\s+(?=\p{Lu})/iu);
  if (punto && s.length - punto[0].length >= 14) s = s.slice(punto[0].length);
  if (ref && /\d/.test(ref[1]) && s.length - ref[0].length >= 14) s = s.slice(ref[0].length);
  const limpio = s
    .replace(/^(extracto|extracte|extracte de l'acord|anuncio)\s+(de|del|de la|de l')?\s*/i, '')
    .replace(/^(aprobada por |la |el )?(resoluci[oó]n|orden|acuerdo|decreto|anuncio)\b.{0,220}?(de aprobaci[oó]n de|por (la|el) (que|cual) se (convoca|aprueba|abre|establece|efect[uú]a)n?|pola que se (convoca|aproba|establece)n?|que establece|per la qual (es convoquen|s'aproven?))\s+(para el a[nñ]o \d{4},?\s*)?/i, '')
    .replace(/^(la |el )?(resoluci[oó]n?|orden|ordre|acuerdo|acord|decreto|decret)\b[^,]{0,220}?\b(por (la|el) que se (convoca[n]?|aprueba[n]?|efect[uú]a)|per la qual (es convoquen|s'aproven?|s'obre)|pel qual (es convoquen|s'aprova)|de convocatoria de|que aprueba|se aprueba[n]?)\s+(la |las |el |los |les )?((convocatoria|convocat[oò]ria) (de |para |per a |del? )?)?(la concesi[oó]n de |la concessi[oó] de )?/i, '')
    .replace(/^(expediente?|expedient|exp\.?)\s*[\w/.-]+\s*-+\s*-*\s*/i, '')
    .replace(/^\d{4}\s*-\s*/, '')
    .replace(/^(aprobaci[oó]n de (la )?|aprovaci[oó] (de )?)?(la |les )?(segunda |segona |primera |2a )?(convocatoria|convocat[oò]ri(a|es))( p[uú]blica)?( y bases| i bases)?( \d{4})?( anticipada| extraordinaria| extraordin[aà]ria| derivada)?( de las bases reguladoras| de les bases reguladores)?( para el a[nñ]o \d{4}| per a l'any \d{4})?( para la concesi[oó]n| de concesi[oó]n| per a la concessi[oó]| per la concessi[oó]| per a l'atorgament| para el otorgamiento)?\s*,?\s*(de |d'|dels |de les |del |de las |de los )?/i, '');
  const limpio2 = limpio.replace(/^(las |les |as )?(bases( particulares)?( reguladoras| reguladores)?|reguladoras|reguladores)( y (la )?convocatorias?| i (la )?convocat[oò]ria)?( espec[ií]ficas)?( p[uú]blica)? (de|para|per a|del?|das|dos) (la concesi[oó]n de |la concessi[oó] de |el otorgamiento de |la convocatoria de )?(las |los |les |els )?/i, '');
  if (limpio2.length >= 14 && limpio2 !== s) s = limpio2.replace(/^(la|las|el|los|les) (?=(subvenci|ayuda|ajut|ajud|becas?|beque|prestaci|tarjeta|target))/i, '');
  else if (limpio.length >= 14 && limpio !== s) s = limpio.replace(/^(la|las|el|los|les) (?=(subvenci|ayuda|ajut|ajud|becas?|beque|prestaci|tarjeta|target))/i, '');
  if (mayusculas(s)) s = recuperaPropios(s.toLowerCase());
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function limpiaOrgano(o) {
  let s = o.replace(/[`´’]/g, "'").replace(/ I'(?=INFANT)/i, " L'").trim();
  if (mayusculas(s)) s = s.toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .replace(/ (De|Del|Dels|La|Las|Los|Les|El|Els|I|Y|E|Per|Para|A|Al|En|Da|Do|Dos|Das)(?= )/g, m => m.toLowerCase())
    .replace(/ D'(\p{L})/gu, (m, b) => " d'" + b.toUpperCase()).replace(/ L'(\p{L})/gu, (m, b) => " l'" + b.toUpperCase());
  s = s.replace(/^(Ayuntamiento|Ajuntament|Concello) de (.*?), (El|La|Els|Les|L'|Los|Las|O|A|Os|As)$/i, (m, ay, n, art) => `${ay} de ${art}${art.endsWith("'") ? '' : ' '}${n}`)
    .replace(/^Excmo\.? /i, '').replace(/^Diputaci[oó]n Prov\. de /i, 'Diputación Provincial de ');
  return recuperaPropios(s);
}

const fuentes = fs.readdirSync(path.join(ROOT, 'data')).filter(f => /^bruto.*\.json$/.test(f));
const bruto = fuentes.flatMap(f => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8')));
const acorta = (s, n = 170) => s && s.length > n ? s.slice(0, n - 1).replace(/[\s,;:]+\S*$/, '') + '…' : s;
const rutaCorr = path.join(ROOT, 'data/correcciones.json');      // comprobadas a mano; mandan sobre el registro
const CORR = fs.existsSync(rutaCorr) ? JSON.parse(fs.readFileSync(rutaCorr, 'utf8')) : {};
const vistos = new Set(), out = [], archivo = [];
let cerradas = 0, excluidas = 0;
for (const r of bruto) {
  if (vistos.has(r.id)) continue;
  vistos.add(r.id);
  const corr = CORR[r.id];
  if (!r.o || !corr && (NO_PUBLICO.test(r.t + ' ' + (r.tl || '')) || RUIDO.test(r.t + ' ' + (r.tl || '')))) { excluidas++; continue; }
  const a = { ...r, n1: N1[r.n1] || r.n1, t: limpiaTitulo(reparaRotos(r.t)), o: limpiaOrgano(reparaRotos(r.o)) };
  if (a.tl) a.tl = limpiaTitulo(reparaRotos(a.tl));
  if (a.fin) a.fin = reparaRotos(a.fin);
  if (a.s && !/^https?:\/\//.test(a.s.trim())) delete a.s; else if (a.s) a.s = a.s.trim();
  a.t = acorta(a.t); if (a.tl) a.tl = acorta(a.tl);
  if (corr) {
    for (const k of ['t', 'ff', 'fi', 'b', 'nota']) if (corr[k]) a[k] = corr[k];
    if (corr.t) delete a.tl;
    if (corr.ff) { a.ok = corr.comprobado; delete a.tf; }
    if (corr.cerrada) { cerradas++; delete a.ff; archivo.push(a); continue; }
  } else if (a.ff && a.ff.endsWith('-12-31')) a.dud = 1;      // suele ser el fin del programa y no el del plazo: se avisa en la ficha
  if (!a.ff && YA_CERRADA.test(a.tf || '')) { cerradas++; archivo.push(a); continue; }
  if (!a.ff) { const e = estimaFin(a); if (e) { a.ffe = e.d; a.ffx = e.exacto; } }
  const fin = a.ff || a.ffe;
  if (fin && fin < HOY) { cerradas++; archivo.push(a); continue; }
  out.push(a);
}
fs.writeFileSync(path.join(ROOT, 'data/ayudas.json'), JSON.stringify(out));
fs.writeFileSync(path.join(ROOT, 'data/archivo.json'), JSON.stringify(archivo));   // ayudas ya cerradas: se mantienen como páginas de archivo
console.log(`Convocatorias: ${bruto.length} · abiertas: ${out.length} · ya cerradas: ${cerradas} · no son para personas ni empresas: ${excluidas}`);
