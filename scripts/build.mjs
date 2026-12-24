// Generador de la web estática
// Uso: node scripts/build.mjs [--hoy=AAAA-MM-DD] [--preview]
import fs from 'node:fs';
import path from 'node:path';
import { esc, slug, cargaTerritorio, ambito, aplicaA, temas, TEMAS, fechaLarga, diasEntre, euros } from './lib.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CFG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const NOMBRE = CFG.siteName || 'AyudasCerca';
const PREVIEW = process.argv.includes('--preview');
const OUT = path.join(ROOT, PREVIEW ? 'dist-preview' : 'dist');
const arg = process.argv.find(a => a.startsWith('--hoy='));
const HOY = arg ? arg.slice(6) : new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
const ANO = HOY.slice(0, 4);
const BASE = CFG.siteUrl.replace(/\/$/, '');

// ---------- Datos ----------
const T = cargaTerritorio(path.join(ROOT, 'data/territorio.json'));
const resumenes = fs.existsSync(path.join(ROOT, 'data/resumenes.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'data/resumenes.json'), 'utf8')) : {};
// La dirección de cada ficha no cambia aunque se corrija el título (Google ya la conoce)
const rutaSlugs = path.join(ROOT, 'data/slugs.json');
const SLUGS = fs.existsSync(rutaSlugs) ? JSON.parse(fs.readFileSync(rutaSlugs, 'utf8')) : {};
const slugDe = a => SLUGS[a.id] ||= `${a.id}-${slug(a.t).slice(0, 42).replace(/-[^-]*$/, '')}`;
const ayudas = [];
let sinLugar = 0;
for (const a of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/ayudas.json'), 'utf8'))) {
  const fin = a.ff || a.ffe;
  if (fin && fin < HOY) continue;
  if (!fin && diasEntre(a.d, HOY) > 75) continue;          // sin fecha y antigua: no podemos garantizar que siga abierta
  const am = ambito(a, T);
  if (!am) { sinLugar++; continue; }
  const pub = a.b === 'FE' ? ['F', 'E'] : [a.b];
  ayudas.push({ ...a, pub, cats: temas(`${a.t} ${a.tl || ''} ${a.fin || ''}`, pub), am, slug: slugDe(a) });
}
ayudas.sort((x, y) => (x.ff || x.ffe || '9999').localeCompare(y.ff || y.ffe || '9999') || y.d.localeCompare(x.d));
console.log(`Ayudas publicadas: ${ayudas.length} (sin lugar claro: ${sinLugar})`);

// Archivo: ayudas ya cerradas (del último año). Su página se mantiene para no perder lo que Google ya conoce.
const abiertasId = new Set(ayudas.map(a => a.id));
const archivo = [];
const rutaArchivo = path.join(ROOT, 'data/archivo.json');
for (const a of fs.existsSync(rutaArchivo) ? JSON.parse(fs.readFileSync(rutaArchivo, 'utf8')) : []) {
  if (abiertasId.has(a.id)) continue;
  const am = ambito(a, T);
  if (!am) continue;
  const pub = a.b === 'FE' ? ['F', 'E'] : [a.b];
  archivo.push({ ...a, pub, cats: temas(`${a.t} ${a.tl || ''} ${a.fin || ''}`, pub), am, cerrada: a.ff || a.ffe || '', slug: slugDe(a) });
}
archivo.sort((x, y) => (y.cerrada || '').localeCompare(x.cerrada || ''));
if (!PREVIEW) fs.writeFileSync(rutaSlugs, JSON.stringify(SLUGS));
console.log(`Ayudas en el archivo: ${archivo.length}`);

const NIVEL = { mun: 0, com: 1, isla: 1, prov: 2, ccaa: 3, es: 4 };
const NIVELES = ['De tu ayuntamiento', 'De la comarca o la isla', 'De la diputación o la provincia', 'De tu comunidad autónoma', 'Del Estado (toda España)'];
const ambitoTxt = a => ({ es: () => 'Toda España', ccaa: () => T.ccaaPor[a.am.c].n, prov: () => `Provincia de ${T.provPor[a.am.c].n}`, isla: () => `Isla de ${a.am.c}`, com: () => `Comarca: ${T.comPor[a.am.c].n}`, mun: () => T.munPor[a.am.c].n }[a.am.t]());
const temaNombre = k => [...TEMAS.F, ...TEMAS.E].find(c => c[0] === k)?.[1] || k;
const urlOficial = a => a.s || `https://www.infosubvenciones.es/bdnstrans/GE/es/convocatorias/${a.id}`;
const enM = n => `en ${n}`;

const href = {
  mun: (r, m) => PREVIEW ? `${r}municipio.html#${m.s}` : `${r}municipio/${m.s}.html`,
  ayuda: (r, a) => PREVIEW ? `${r}ayuda.html#${a.id}` : `${r}ayuda/${a.slug}.html`,
  prov: (r, p) => `${r}provincia/${p.s}.html`,
  ccaa: (r, c) => `${r}comunidad/${c.s}.html`,
};

const abierta = a => !(a.fi > HOY);
function plazo(a) {
  if (!abierta(a)) return { txt: `Se puede pedir desde el ${fechaLarga(a.fi)}${a.ff ? `, hasta el ${fechaLarga(a.ff)}` : ''}`, corto: `Abre el ${fechaLarga(a.fi).replace(/ de \d{4}$/, '')}`, urg: false };
  if (a.ff) {
    const d = diasEntre(HOY, a.ff);
    return { txt: `Hasta el ${fechaLarga(a.ff)}`, corto: d === 0 ? 'Último día hoy' : d === 1 ? 'Queda 1 día' : `Quedan ${d} días`, urg: d <= 10 };
  }
  if (a.ffe) {
    const d = diasEntre(HOY, a.ffe);
    if (a.ffx) return { txt: `Hasta el ${fechaLarga(a.ffe)} (${a.tf})`, corto: d <= 1 ? 'Termina hoy o mañana' : `Quedan ${d} días`, urg: d <= 10 };
    return { txt: `Plazo aproximado: hacia el ${fechaLarga(a.ffe)}. La convocatoria dice «${a.tf}»: confirma la fecha exacta antes de presentarla.`, corto: d <= 10 ? 'Puede cerrar pronto' : 'Plazo aproximado', urg: d <= 10 };
  }
  return { txt: a.tf ? `Plazo: ${a.tf}` : 'Plazo: consulta la convocatoria', corto: 'Consulta el plazo', urg: false };
}

// ---------- Plantilla ----------
const FUENTES = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Red+Hat+Display:wght@700;800&family=Red+Hat+Text:wght@400;500;700&display=swap" rel="stylesheet">';
const ADS = CFG.adsenseClient ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(CFG.adsenseClient)}" crossorigin="anonymous"></script>` : '';
// Contador de visitas sin cookies (GoatCounter): solo se activa si config.json tiene su código
const CONTADOR = CFG.goatcounter && !PREVIEW ? `<script data-goatcounter="https://${esc(CFG.goatcounter)}.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>` : '';
const rutas = [], indexables = [];

function pagina({ ruta, titulo, desc, cuerpo, jsonld = [], noindex = false, h = '' }) {
  const r = '../'.repeat(ruta.split('/').length - 1);
  const canon = `${BASE}/${ruta.replace(/index\.html$/, '')}`;
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(titulo)}</title>
<meta name="claude:search" content="Buscador gratuito de ayudas y subvenciones públicas de España para particulares, familias, autónomos y empresas. Buscas tu municipio y aparecen las ayudas abiertas de tu ayuntamiento, provincia, comunidad y del Estado, con el plazo y el enlace oficial. Fondo azul marino con tarjetas y colores por tipo de ayuda.">
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex,follow">' : ''}
<link rel="canonical" href="${esc(canon)}">
<meta property="og:title" content="${esc(titulo)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:locale" content="es_ES">
${FUENTES}
<link rel="stylesheet" href="${r}assets/estilo.css">
<link rel="icon" href="${r}favicon.ico" sizes="48x48"><link rel="icon" href="${r}assets/favicon.svg" type="image/svg+xml"><link rel="icon" href="${r}assets/favicon-96.png" type="image/png" sizes="96x96"><link rel="apple-touch-icon" href="${r}assets/apple-touch-icon.png"><meta name="theme-color" content="#0b1433">
${ADS}${CONTADOR}${CFG.googleVerification ? `<meta name="google-site-verification" content="${esc(CFG.googleVerification)}">` : ''}
${jsonld.map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body data-root="${r}"${PREVIEW ? ' data-preview="1"' : ''} data-news="${esc(CFG.newsletterAction || '')}">
<header class="top"><div class="wrap topin">
<a class="logo" href="${r}index.html"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="13" cy="13" r="9" fill="none" stroke="currentColor" stroke-width="3.5"/><path d="M20 20l8 8" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/><path d="M9 13.5l3 3 5.5-6" fill="none" stroke="#f7e463" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>${esc(NOMBRE)}</a>
<nav class="menu"><a href="${r}particulares.html"${h === 'F' ? ' aria-current="page"' : ''}>Particulares</a><a href="${r}empresas.html"${h === 'E' ? ' aria-current="page"' : ''}>Empresas y autónomos</a><a href="${r}comunidades.html"${h === 'C' ? ' aria-current="page"' : ''} class="m-oculto">Comunidades</a><a href="${r}guardadas.html">Guardadas <span id="nguard"></span></a></nav>
</div></header>
${cuerpo(r)}
<footer class="pie"><div class="wrap piein">
<div><a class="logo" href="${r}index.html">${esc(NOMBRE)}</a><p>Buscador independiente y gratuito de ayudas públicas. No somos una administración: recogemos las convocatorias de la Base de Datos Nacional de Subvenciones y las explicamos claro. Antes de pedir una ayuda, lee siempre la convocatoria oficial.</p><p class="pet">Datos actualizados el ${fechaLarga(HOY)}.</p></div>
<div><h3>Para quién</h3><a href="${r}particulares.html">Particulares y familias</a><a href="${r}empresas.html">Empresas y autónomos</a><a href="${r}estatales.html">Ayudas del Estado</a><a href="${r}guardadas.html">Mis ayudas guardadas</a></div>
<div><h3>Temas</h3>${[...TEMAS.F.slice(0, 4), ...TEMAS.E.slice(0, 3)].map(c => `<a href="${r}tema/${c[0]}.html">${esc(c[1])}</a>`).join('')}</div>
<div><h3>Por territorio</h3>${['Madrid', 'Barcelona', 'Valencia', 'Sevilla', 'Zaragoza', 'Málaga', 'Bilbao'].map(n => { const m = T.mun.find(x => x.n === n); return m ? `<a href="${href.mun(r, m)}">Ayudas en ${esc(n)}</a>` : ''; }).join('')}<a href="${r}comunidades.html">Todas las comunidades</a></div>
</div></footer>
<script src="${r}assets/app.js" defer></script>
</body></html>`;
  const f = path.join(OUT, ruta);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, html);
  rutas.push(ruta);
  if (!noindex) indexables.push(ruta);
}

const anuncio = lugar => CFG.adsenseClient
  ? `<div class="ad"><span>Publicidad</span><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(CFG.adsenseClient)}" data-ad-slot="${esc(CFG.adSlots?.[lugar] || '')}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>`
  : '';   // sin cuenta de AdSense no se muestra ningún hueco

function tarjeta(a, r, conAmbito = true) {
  const p = plazo(a);
  return `<article class="aj${p.urg ? ' urgente' : ''}">
<div class="aj-cab">${a.pub.map(x => `<span class="et et-${x}">${x === 'F' ? 'Particulares' : 'Empresas'}</span>`).join('')}${conAmbito ? `<span class="on">${esc(ambitoTxt(a))}</span>` : ''}</div>
<h3><a href="${href.ayuda(r, a)}">${esc(a.t)}</a></h3>
<p class="org">${esc(a.o)}</p>
<div class="aj-pie"><span class="plazo${p.urg ? ' u' : ''}">${esc(p.corto)}</span>${a.p ? `<span class="pres">${euros(a.p)} en total</span>` : ''}<button class="guarda" type="button" data-guarda="${a.id}" aria-pressed="false">Guardar</button></div>
</article>`;
}
const NIVELES_GEN = ['De los ayuntamientos', 'De comarcas e islas', 'De las diputaciones', 'Del gobierno autonómico', 'Del Estado (toda España)'];
function porNiveles(lista, r, vacio, sinEstado = false, general = false) {
  const l = sinEstado ? lista.filter(a => a.am.t !== 'es') : lista;
  if (!l.length) return `<p class="vacio">${vacio}</p>`;
  return [0, 1, 2, 3, 4].map(n => { const g = l.filter(a => NIVEL[a.am.t] === n); return g.length ? `<h3 class="niv">${(general ? NIVELES_GEN : NIVELES)[n]} <span>${g.length}</span></h3><div class="rejilla">${g.map(a => tarjeta(a, r, general || n > 0)).join('')}</div>` : ''; }).join('');
}
function avisos(r, donde) {
  if (!CFG.newsletterAction) return '';   // sin servicio de correo conectado, no se muestra el formulario
  return `<section class="aviso"><div class="wrap avisoin">
<div><h2>Que no se te escape ninguna ayuda</h2><p>Déjanos tu correo y te avisamos cuando salga una ayuda nueva que te pueda interesar${donde ? ` ${esc(donde)}` : ''}. Como mucho, un correo a la semana.</p></div>
<form class="aviso-form" data-aviso>
<label for="av-email">Correo electrónico</label><input id="av-email" name="email" type="email" required autocomplete="email" placeholder="nombre@ejemplo.es">
<label for="av-perfil">Qué te interesa</label><select id="av-perfil" name="perfil"><option value="F">Ayudas para mí y mi familia</option><option value="E">Ayudas para mi negocio</option><option value="FE">Las dos</option></select>
<label class="acepto"><input id="av-ok" type="checkbox" required> Acepto recibir avisos por correo y la política de privacidad.</label>
<button type="submit">Avísame</button><p class="aviso-msg" role="status"></p>
</form></div></section>`;
}
const migas = (r, items) => `<nav class="migas" aria-label="Estás aquí"><a href="${r}index.html">Inicio</a>${items.map(([n, u]) => u ? ` / <a href="${u}">${esc(n)}</a>` : ` / <span>${esc(n)}</span>`).join('')}</nav>`;
const bc = items => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: `${BASE}/${u}` })) });
const buscadorMun = (id, ph) => `<div class="combo" data-combo><input id="${id}" name="m" placeholder="${esc(ph)}" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="${id}-lista" aria-autocomplete="list"><ul id="${id}-lista" role="listbox" hidden></ul></div>`;

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'assets'), { recursive: true });
for (const f of fs.readdirSync(path.join(ROOT, 'src'))) fs.copyFileSync(path.join(ROOT, 'src', f), path.join(OUT, 'assets', f));
fs.copyFileSync(path.join(ROOT, 'src', 'favicon.ico'), path.join(OUT, 'favicon.ico'));  // Google y los navegadores también lo buscan en la raíz

// Datos para el buscador del navegador (y para las páginas dinámicas de la vista previa)
fs.writeFileSync(path.join(OUT, 'assets/datos.json'), JSON.stringify({
  hoy: HOY,
  m: T.mun.map(m => [m.c, m.n, m.p, m.a, m.i || '', m.k || '', m.s]),
  p: T.prov.map(p => [p.c, p.n, p.a, p.s]),
  c: T.ccaa.map(c => [c.c, c.n, c.s]),
  k: T.comCat.map(c => [c.c, c.n]),
  a: ayudas.map(a => ({ id: a.id, s: a.slug, t: a.t, o: a.o, p: a.pub.join(''), c: a.cats, am: a.am.t + (a.am.c ? ':' + a.am.c : ''), ff: a.ff || (a.ffx ? a.ffe : ''), fe: !a.ff && !a.ffx ? (a.ffe || '') : '', tf: a.tf || '', pr: a.p || 0, d: a.d, fi: a.fi || '', u: urlOficial(a), fin: a.fin || '' })),
}));

const nF = ayudas.filter(a => a.pub.includes('F')).length, nE = ayudas.filter(a => a.pub.includes('E')).length;
const estatales = ayudas.filter(a => a.am.t === 'es');

// ---------- Inicio ----------
pagina({
  ruta: 'index.html',
  titulo: `Ayudas y subvenciones ${ANO} cerca de ti: buscador por municipio | ${NOMBRE}`,
  desc: `Encuentra las ${ayudas.length.toLocaleString('es-ES')} ayudas y subvenciones abiertas ahora en España para particulares, familias, autónomos y empresas. Busca por tu municipio. Gratis y actualizado cada día.`,
  jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: NOMBRE, url: BASE, inLanguage: 'es' }],
  cuerpo: r => `<main>
<section class="hero"><div class="wrap heroin">
<div class="hero-txt"><h1>Todas las ayudas públicas de tu pueblo, en un solo sitio</h1>
<p class="lead">Ahora mismo hay <b>${ayudas.length.toLocaleString('es-ES')} ayudas abiertas</b> en España: ayuntamientos, diputaciones, cabildos, comunidades y Estado. Dinos dónde vives y te decimos cuáles te tocan.</p></div>
<form class="busca" data-busca>
<label for="q-mun">Tu municipio</label>
<div class="busca-fila">${buscadorMun('q-mun', 'Escribe tu municipio, p. ej. Getafe')}<button type="submit">Buscar</button></div>
<fieldset class="elige"><legend>Buscas ayudas para…</legend>
<label class="op op-F"><input type="radio" name="para" value="F" checked><span><b>Mí y mi familia</b><small>${nF.toLocaleString('es-ES')} ayudas: alquiler, colegio, becas, ayudas sociales</small></span></label>
<label class="op op-E"><input type="radio" name="para" value="E"><span><b>Mi negocio</b><small>${nE.toLocaleString('es-ES')} ayudas: comercio, autónomos, contratación, digital</small></span></label>
</fieldset><p class="busca-msg" role="status"></p>
</form>
</div></section>
<section class="banda"><div class="wrap"><div class="cifras"><div><b>${ayudas.length.toLocaleString('es-ES')}</b><span>ayudas abiertas</span></div><div><b>${new Set(ayudas.map(a => a.o)).size.toLocaleString('es-ES')}</b><span>organismos</span></div><div><b>${T.mun.length.toLocaleString('es-ES')}</b><span>municipios</span></div><div><b>0 €</b><span>siempre gratis</span></div></div></div></section>
<section class="sec"><div class="wrap">
<h2>Cierran pronto</h2><p class="sub">Los plazos más cercanos. No lo dejes para el último día. <a href="${r}cierran-esta-semana.html">Ver todas las que cierran esta semana</a>.</p>
<div class="rejilla">${ayudas.filter(a => (a.ff || a.ffx) && abierta(a)).slice(0, 6).map(a => tarjeta(a, r)).join('')}</div>
${anuncio('inicio')}
<h2>Busca por comunidad</h2>
<div class="cgrid">${T.ccaa.map(c => `<a class="cc" href="${href.ccaa(r, c)}"><b>${esc(c.n)}</b><span>${ayudas.filter(a => (a.am.t === 'ccaa' && a.am.c === c.c) || (a.am.t !== 'es' && a.am.t !== 'ccaa' && (a.am.t === 'prov' ? T.provPor[a.am.c].a === c.c : a.am.t === 'mun' ? T.munPor[a.am.c].a === c.c : a.am.t === 'com' ? c.c === '09' : (a.am.t === 'isla' && (['Mallorca', 'Menorca', 'Eivissa', 'Formentera'].includes(a.am.c) ? '04' : '05') === c.c)))).length} ayudas propias</span></a>`).join('')}</div>
<h2>Busca por tema</h2>
<div class="temas"><div><h3 class="et-F">Para particulares y familias</h3>${TEMAS.F.map(([k, n]) => `<a href="${r}tema/${k}.html">${esc(n)} <span>${ayudas.filter(a => a.cats.includes(k)).length}</span></a>`).join('')}</div>
<div><h3 class="et-E">Para empresas y autónomos</h3>${TEMAS.E.map(([k, n]) => `<a href="${r}tema/${k}.html">${esc(n)} <span>${ayudas.filter(a => a.cats.includes(k)).length}</span></a>`).join('')}</div></div>
<h2>Cómo funciona</h2>
<ol class="pasos"><li><b>Elige tu municipio</b><span>Ayuntamiento, provincia, comunidad y Estado: todo junto.</span></li><li><b>Mira qué te toca</b><span>Cada ayuda explica para quién es y hasta cuándo.</span></li><li><b>Pídela en la web oficial</b><span>Te llevamos directamente. No cobramos nada.</span></li></ol>
</div></section>
${avisos(r)}
</main>`,
});

// ---------- Buscadores ----------
const formF = () => `<form class="finder" data-finder="F">
<div class="campo"><label for="f-mun">¿Dónde vives?</label>${buscadorMun('f-mun', 'Tu municipio')}</div>
<fieldset class="campo"><legend>¿Qué te pasa ahora mismo? (puedes marcar varias)</legend><div class="chips">
${[['educacion', 'Tengo hijos en el colegio'], ['familias', 'Tengo un bebé o hijos pequeños'], ['vivienda', 'Pago alquiler o quiero reformar'], ['estudios', 'Estudio'], ['transporte', 'Me desplazo para estudiar'], ['social', 'Pocos ingresos o mayores en casa'], ['empleo', 'Busco trabajo o formación'], ['ocio', 'Deporte, música o extraescolares']].map(([k, n], i) => `<label class="chip"><input type="checkbox" id="fx-${i}" name="c" value="${k}"><span>${esc(n)}</span></label>`).join('')}
</div></fieldset><button type="submit">Ver mis ayudas</button></form>`;
const formE = () => `<form class="finder" data-finder="E">
<div class="campo"><label for="e-mun">¿Dónde tienes la actividad?</label>${buscadorMun('e-mun', 'Municipio del negocio')}</div>
<div class="fila2"><div class="campo"><label for="e-forma">Eres…</label><select id="e-forma" name="forma"><option value="autonomo">Autónomo/a</option><option value="micro">Empresa pequeña (menos de 10 personas)</option><option value="pyme">Pyme (10 a 249 personas)</option><option value="grande">Gran empresa (250 o más)</option><option value="nuevo">Todavía no he empezado</option></select></div>
<div class="campo"><label for="e-fact">Facturación anual</label><select id="e-fact" name="fact"><option value="1">Menos de 100.000 €</option><option value="2">100.000 € – 2 millones</option><option value="3">2 – 10 millones</option><option value="4">10 – 50 millones</option><option value="5">Más de 50 millones</option></select></div></div>
<fieldset class="campo"><legend>Sector o qué quieres hacer (puedes marcar varios)</legend><div class="chips">
${TEMAS.E.map(([k, n], i) => `<label class="chip"><input type="checkbox" id="ex-${i}" name="c" value="${k}"><span>${esc(n)}</span></label>`).join('')}
</div></fieldset><button type="submit">Ver ayudas para mi negocio</button></form>`;
for (const [P, ruta, titulo, h1, sub, form] of [
  ['F', 'particulares.html', `Ayudas para particulares y familias ${ANO} | ${NOMBRE}`, 'Ayudas para ti y tu familia', 'Alquiler, colegio y comedor, becas, transporte, ayudas sociales. Dinos dónde vives y qué necesitas.', formF],
  ['E', 'empresas.html', `Subvenciones para empresas y autónomos ${ANO} | ${NOMBRE}`, 'Subvenciones para tu negocio', 'Comercio, autónomos, contratación, digitalización, agricultura. Pon los datos de tu negocio y te decimos qué puedes pedir.', formE],
]) {
  const l = ayudas.filter(a => a.pub.includes(P));
  pagina({
    ruta, titulo, h: P,
    desc: `${l.length.toLocaleString('es-ES')} ayudas abiertas en España para ${P === 'F' ? 'particulares y familias' : 'empresas, pymes y autónomos'}. Busca por tu municipio y situación y mira el plazo y el enlace oficial.`,
    jsonld: [bc([['Inicio', ''], [h1, ruta]])],
    cuerpo: r => `<main><section class="hero hero-${P}"><div class="wrap heroin"><div class="hero-txt">${migas(r, [[h1]])}<h1>${h1}</h1><p class="lead">${sub}</p></div>${form()}</div></section>
<section class="sec"><div class="wrap"><div id="resultados" aria-live="polite"><h2>Las que cierran antes <span class="n">${l.length.toLocaleString('es-ES')} abiertas</span></h2><p class="sub">Rellena el formulario para ver solo las que te tocan.</p>
<div class="rejilla">${l.filter(a => (a.ff || a.ffx) && abierta(a)).slice(0, 18).map(a => tarjeta(a, r)).join('')}</div></div>${anuncio(P)}</div></section>${avisos(r)}</main>`,
  });
}

// ---------- Ayudas del Estado ----------
pagina({
  ruta: 'estatales.html',
  titulo: `Ayudas del Estado para toda España ${ANO} | ${NOMBRE}`,
  desc: `${estatales.length} ayudas estatales abiertas que se pueden pedir desde cualquier lugar de España: ministerios y organismos del Estado.`,
  cuerpo: r => `<main><section class="hero hero-corto"><div class="wrap">${migas(r, [['Ayudas del Estado']])}<h1>Ayudas del Estado para toda España</h1><p class="lead">${estatales.length} ayudas de ministerios y organismos estatales. Valen vivas donde vivas.</p></div></section>
<section class="sec"><div class="wrap"><h2>Para particulares y familias</h2><div class="rejilla">${estatales.filter(a => a.pub.includes('F')).map(a => tarjeta(a, r, false)).join('') || '<p class="vacio">Ahora mismo no hay ninguna abierta.</p>'}</div>
<h2>Para empresas y autónomos</h2><div class="rejilla">${estatales.filter(a => a.pub.includes('E')).map(a => tarjeta(a, r, false)).join('') || '<p class="vacio">Ahora mismo no hay ninguna abierta.</p>'}</div>${anuncio('estatales')}</div></section>${avisos(r)}</main>`,
});

// ---------- Temas ----------
for (const [k, n] of [...TEMAS.F, ...TEMAS.E]) {
  const l = ayudas.filter(a => a.cats.includes(k));
  const P = TEMAS.F.some(c => c[0] === k) ? 'F' : 'E';
  pagina({
    ruta: `tema/${k}.html`, h: P, noindex: l.length === 0,
    titulo: `${n}: ayudas y subvenciones abiertas ${ANO} | ${NOMBRE}`,
    desc: `${l.length} ayudas abiertas de ${n.toLowerCase()} en España. Mira cuáles hay en tu municipio, hasta cuándo se pueden pedir y dónde.`,
    jsonld: [bc([['Inicio', ''], [n, `tema/${k}.html`]])],
    cuerpo: r => `<main><section class="hero hero-${P} hero-corto"><div class="wrap">${migas(r, [[P === 'F' ? 'Particulares' : 'Empresas', `${r}${P === 'F' ? 'particulares' : 'empresas'}.html`], [n]])}<h1>${esc(n)}</h1><p class="lead">${l.length} ayudas abiertas ahora mismo. Para ver solo las de tu municipio, usa el <a href="${r}${P === 'F' ? 'particulares' : 'empresas'}.html">buscador</a>.</p></div></section>
<section class="sec"><div class="wrap">${porNiveles(l, r, 'Ahora mismo no hay ninguna ayuda abierta de este tema. Vuelve pronto: la web se actualiza cada día.')}${anuncio('tema')}</div></section>${avisos(r)}</main>`,
  });
}

// ---------- Páginas combinadas: tema × comunidad y tema × provincia ----------
// Solo se crean si tienen ayudas propias suficientes: nada de páginas vacías.
const ISLA_CCAA = i => ['Mallorca', 'Menorca', 'Eivissa', 'Formentera'].includes(i) ? '04' : '05';
const enCcaa = (a, cc) => (a.am.t === 'ccaa' && a.am.c === cc) || (a.am.t === 'prov' && T.provPor[a.am.c].a === cc) || (a.am.t === 'mun' && T.munPor[a.am.c].a === cc) || (a.am.t === 'com' && cc === '09') || (a.am.t === 'isla' && ISLA_CCAA(a.am.c) === cc);
const enProv = (a, p) => (a.am.t === 'prov' && a.am.c === p.c) || (a.am.t === 'mun' && T.munPor[a.am.c].p === p.c) || (a.am.t === 'isla' && T.mun.some(m => m.p === p.c && m.i === a.am.c)) || (a.am.t === 'com' && p.a === '09' && T.mun.some(m => m.p === p.c && m.k === a.am.c));
const TODOS_TEMAS = [...TEMAS.F, ...TEMAS.E];
const combosCcaa = {}, combosProv = {};
for (const c of T.ccaa) combosCcaa[c.c] = TODOS_TEMAS.map(([k, n]) => [k, n, ayudas.filter(a => a.cats.includes(k) && enCcaa(a, c.c))]).filter(x => x[2].length >= 3);
for (const p of T.prov) combosProv[p.c] = TODOS_TEMAS.map(([k, n]) => [k, n, ayudas.filter(a => a.cats.includes(k) && enProv(a, p))]).filter(x => x[2].length >= 2)
  .map(([k, n, l]) => [k, n, [...l, ...ayudas.filter(a => a.cats.includes(k) && a.am.t === 'ccaa' && a.am.c === p.a)]]);
const chipsTema = (r, base, lista) => lista.length ? `<h2 class="h-peq">Por tema</h2><div class="lista-mun">${lista.map(([k, n, l]) => `<a href="${r}${base}/${k}.html">${esc(n)} <span>${l.length}</span></a>`).join('')}</div>` : '';
const tituloTema = (k, n) => `${TEMAS.F.some(c => c[0] === k) ? 'Ayudas' : 'Subvenciones'} de ${n.toLowerCase()}`;
const estatalesTema = (r, k) => { const n = estatales.filter(a => a.cats.includes(k)).length; return n ? `<p class="mas">Además, hay <a href="${r}tema/${k}.html">${n} ayudas del Estado de este tema</a> que se pueden pedir desde cualquier lugar.</p>` : ''; };

// ---------- Comunidades y provincias ----------
pagina({
  ruta: 'comunidades.html', h: 'C',
  titulo: `Ayudas y subvenciones por comunidad autónoma ${ANO} | ${NOMBRE}`,
  desc: 'Elige tu comunidad, tu provincia y tu municipio para ver todas las ayudas públicas abiertas.',
  cuerpo: r => `<main><section class="hero hero-corto"><div class="wrap">${migas(r, [['Comunidades']])}<h1>Ayudas por comunidad autónoma</h1><p class="lead">Las ${T.ccaa.length} comunidades y ciudades autónomas, sus ${T.prov.length} provincias y ${T.mun.length.toLocaleString('es-ES')} municipios.</p></div></section>
<section class="sec"><div class="wrap">${T.ccaa.map(c => `<h2 class="h-cc"><a href="${href.ccaa(r, c)}">${esc(c.n)}</a></h2><div class="lista-mun">${T.prov.filter(p => p.a === c.c).map(p => `<a href="${href.prov(r, p)}">${esc(p.n)}</a>`).join('')}</div>`).join('')}</div></section></main>`,
});
const propiasProv = p => ayudas.filter(a => (a.am.t === 'prov' && a.am.c === p.c) || (a.am.t === 'mun' && T.munPor[a.am.c].p === p.c) || (a.am.t === 'isla' && T.mun.some(m => m.p === p.c && m.i === a.am.c)) || (a.am.t === 'com' && p.a === '09' && T.mun.some(m => m.p === p.c && m.k === a.am.c)));
for (const c of T.ccaa) {
  const provs = T.prov.filter(p => p.a === c.c);
  const deCcaa = ayudas.filter(a => a.am.t === 'ccaa' && a.am.c === c.c);
  pagina({
    ruta: `comunidad/${c.s}.html`, h: 'C',
    titulo: `Ayudas y subvenciones en ${c.n} ${ANO} | ${NOMBRE}`,
    desc: `${deCcaa.length} ayudas abiertas de ${c.n} para particulares, familias, autónomos y empresas, además de las de cada provincia y ayuntamiento.`,
    jsonld: [bc([['Inicio', ''], ['Comunidades', 'comunidades.html'], [c.n, `comunidad/${c.s}.html`]])],
    cuerpo: r => `<main><section class="hero hero-corto"><div class="wrap">${migas(r, [['Comunidades', `${r}comunidades.html`], [c.n]])}<h1>Ayudas en ${esc(c.n)}</h1><p class="lead">${deCcaa.length} ayudas del gobierno autonómico abiertas. Elige tu provincia para ver también las de tu ayuntamiento y tu diputación.</p>
<div class="lista-mun">${provs.map(p => `<a href="${href.prov(r, p)}">${esc(p.n)} <span>${propiasProv(p).length}</span></a>`).join('')}</div>${chipsTema(r, `comunidad/${c.s}`, combosCcaa[c.c])}</div></section>
<section class="sec"><div class="wrap"><h2>Para particulares y familias <span class="n">${deCcaa.filter(a => a.pub.includes('F')).length}</span></h2><div class="rejilla">${deCcaa.filter(a => a.pub.includes('F')).map(a => tarjeta(a, r, false)).join('') || '<p class="vacio">Ahora mismo no hay ninguna abierta.</p>'}</div>
<h2>Para empresas y autónomos <span class="n">${deCcaa.filter(a => a.pub.includes('E')).length}</span></h2><div class="rejilla">${deCcaa.filter(a => a.pub.includes('E')).map(a => tarjeta(a, r, false)).join('') || '<p class="vacio">Ahora mismo no hay ninguna abierta.</p>'}</div>${anuncio('comunidad')}</div></section>${avisos(r, `en ${c.n}`)}</main>`,
  });
}
for (const p of T.prov) {
  const c = T.ccaaPor[p.a];
  const muns = T.mun.filter(m => m.p === p.c);
  const propias = propiasProv(p);
  const conLocales = muns.map(m => [m, ayudas.filter(a => a.am.t === 'mun' && a.am.c === m.c).length]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  pagina({
    ruta: `provincia/${p.s}.html`, h: 'C',
    titulo: `Ayudas y subvenciones en la provincia de ${p.n} ${ANO} | ${NOMBRE}`,
    desc: `${propias.length} ayudas abiertas de la diputación y los ayuntamientos de ${p.n}, más las de ${c.n} y el Estado. Elige tu municipio.`,
    jsonld: [bc([['Inicio', ''], [c.n, `comunidad/${c.s}.html`], [p.n, `provincia/${p.s}.html`]])],
    cuerpo: r => `<main><section class="hero hero-corto"><div class="wrap">${migas(r, [[c.n, href.ccaa(r, c)], [p.n]])}<h1>Ayudas en la provincia de ${esc(p.n)}</h1><p class="lead">${propias.length} ayudas propias de la diputación, cabildos, consejos y ayuntamientos de la provincia. Elige tu municipio para verlas todas juntas.</p>
${conLocales.length ? `<h2 class="h-peq">Municipios con ayudas propias abiertas</h2><div class="lista-mun">${conLocales.map(([m, n]) => `<a href="${href.mun(r, m)}">${esc(m.n)} <span>${n}</span></a>`).join('')}</div>` : ''}${chipsTema(r, `provincia/${p.s}`, combosProv[p.c])}</div></section>
<section class="sec"><div class="wrap">${porNiveles(propias.filter(a => a.am.t !== 'mun'), r, `Ahora mismo no hay ayudas abiertas de la diputación de ${esc(p.n)}.`)}${anuncio('provincia')}
<h2>Todos los municipios de ${esc(p.n)} <span class="n">${muns.length}</span></h2><div class="lista-mun lista-peq">${muns.map(m => `<a href="${href.mun(r, m)}">${esc(m.n)}</a>`).join('')}</div></div></section>${avisos(r, `en la provincia de ${p.n}`)}</main>`,
  });
}

for (const c of T.ccaa) for (const [k, n, l] of combosCcaa[c.c]) {
  const P = TEMAS.F.some(x => x[0] === k) ? 'F' : 'E', tt = tituloTema(k, n);
  pagina({
    ruta: `comunidad/${c.s}/${k}.html`, h: P,
    titulo: `${tt} en ${c.n} ${ANO}: ${l.length} abiertas | ${NOMBRE}`,
    desc: `${l.length} ${tt.toLowerCase()} abiertas ahora en ${c.n}: del gobierno autonómico, las diputaciones y los ayuntamientos. Plazos y enlace oficial.`,
    jsonld: [bc([['Inicio', ''], [c.n, `comunidad/${c.s}.html`], [n, `comunidad/${c.s}/${k}.html`]])],
    cuerpo: r => `<main><section class="hero hero-${P} hero-corto"><div class="wrap">${migas(r, [[c.n, href.ccaa(r, c)], [n]])}<h1>${esc(tt)} en ${esc(c.n)}</h1><p class="lead">${l.length} ayudas abiertas ahora mismo en ${esc(c.n)}. Para ver solo las de tu pueblo, busca tu <a href="${href.ccaa(r, c)}">provincia y municipio</a>.</p></div></section>
<section class="sec"><div class="wrap">${porNiveles(l, r, '', false, true)}${estatalesTema(r, k)}${anuncio('tema')}
${chipsTema(r, `comunidad/${c.s}`, combosCcaa[c.c].filter(x => x[0] !== k))}</div></section>${avisos(r, `en ${c.n}`)}</main>`,
  });
}
for (const p of T.prov) for (const [k, n, l] of combosProv[p.c]) {
  const c = T.ccaaPor[p.a], P = TEMAS.F.some(x => x[0] === k) ? 'F' : 'E', tt = tituloTema(k, n);
  pagina({
    ruta: `provincia/${p.s}/${k}.html`, h: P,
    titulo: `${tt} en ${p.n} ${ANO}: ${l.length} abiertas | ${NOMBRE}`,
    desc: `${l.length} ${tt.toLowerCase()} abiertas ahora en la provincia de ${p.n}: ayuntamientos, diputación y ${c.n}. Plazos y enlace oficial.`,
    jsonld: [bc([['Inicio', ''], [c.n, `comunidad/${c.s}.html`], [p.n, `provincia/${p.s}.html`], [n, `provincia/${p.s}/${k}.html`]])],
    cuerpo: r => `<main><section class="hero hero-${P} hero-corto"><div class="wrap">${migas(r, [[c.n, href.ccaa(r, c)], [p.n, href.prov(r, p)], [n]])}<h1>${esc(tt)} en ${esc(p.n)}</h1><p class="lead">${l.length} ayudas abiertas en la provincia de ${esc(p.n)}, de los ayuntamientos a ${esc(c.n)}.</p></div></section>
<section class="sec"><div class="wrap">${porNiveles(l, r, '', false, true)}${estatalesTema(r, k)}${anuncio('tema')}
${chipsTema(r, `provincia/${p.s}`, combosProv[p.c].filter(x => x[0] !== k))}</div></section>${avisos(r, `en la provincia de ${p.n}`)}</main>`,
  });
}

// ---------- Cierran esta semana ----------
const semana = ayudas.filter(a => { const f = a.ff || (a.ffx ? a.ffe : ''); return f && abierta(a) && diasEntre(HOY, f) <= 7; });
pagina({
  ruta: 'cierran-esta-semana.html',
  titulo: `Ayudas que cierran esta semana (${fechaLarga(HOY)}) | ${NOMBRE}`,
  desc: `${semana.length} ayudas y subvenciones públicas que se pueden pedir solo hasta los próximos 7 días. Que no se te pase el plazo.`,
  jsonld: [bc([['Inicio', ''], ['Cierran esta semana', 'cierran-esta-semana.html']])],
  cuerpo: r => `<main><section class="hero hero-corto"><div class="wrap">${migas(r, [['Cierran esta semana']])}<h1>Ayudas que cierran esta semana</h1><p class="lead">${semana.length} ayudas con el plazo a punto de acabar. Si alguna es para ti, pídela ya.</p></div></section>
<section class="sec"><div class="wrap"><h2>Para particulares y familias</h2><div class="rejilla">${semana.filter(a => a.pub.includes('F')).map(a => tarjeta(a, r)).join('') || '<p class="vacio">Ninguna esta semana.</p>'}</div>
<h2>Para empresas y autónomos</h2><div class="rejilla">${semana.filter(a => a.pub.includes('E')).map(a => tarjeta(a, r)).join('') || '<p class="vacio">Ninguna esta semana.</p>'}</div>${anuncio('tema')}</div></section>${avisos(r)}</main>`,
});

// ---------- Municipios ----------
if (PREVIEW) pagina({ ruta: 'municipio.html', noindex: true, titulo: `Ayudas en tu municipio | ${NOMBRE}`, desc: 'Ayudas abiertas en tu municipio.', cuerpo: () => '<main data-dinamico="municipio"><section class="hero hero-corto"><div class="wrap"><p class="lead">Cargando…</p></div></section></main>' });
for (const m of PREVIEW ? [] : T.mun) {
  const p = T.provPor[m.p], c = T.ccaaPor[m.a];
  const todas = ayudas.filter(a => aplicaA(a, m));
  const sinEs = todas.filter(a => a.am.t !== 'es');
  const F = sinEs.filter(a => a.pub.includes('F')), E = sinEs.filter(a => a.pub.includes('E'));
  const propias = todas.filter(a => ['mun', 'isla', 'com', 'prov'].includes(a.am.t)).length;
  const vecinos = T.mun.filter(x => x.p === m.p && x.c !== m.c && (!m.k || x.k === m.k)).slice(0, 12);
  const faq = [
    [`¿Cuántas ayudas hay abiertas en ${m.n}?`, `Ahora mismo se pueden pedir ${todas.length} ayudas si vives o trabajas en ${m.n}: ${todas.filter(a => a.am.t === 'mun').length} del ayuntamiento, ${todas.filter(a => ['prov', 'isla', 'com'].includes(a.am.t)).length} de la provincia, la isla o la comarca, ${todas.filter(a => a.am.t === 'ccaa').length} de ${c.n} y ${estatales.length} del Estado.`],
    [`¿Qué ayudas hay para familias en ${m.n}?`, F.length ? `Por ejemplo: ${F.slice(0, 3).map(a => a.t).join('; ')}.` : `Ahora mismo no hay ayudas locales o autonómicas abiertas para particulares. La lista se actualiza cada día.`],
    [`¿Qué subvenciones hay para empresas y autónomos en ${m.n}?`, E.length ? `Por ejemplo: ${E.slice(0, 3).map(a => a.t).join('; ')}.` : `Ahora mismo no hay ayudas locales o autonómicas abiertas para negocios. La lista se actualiza cada día.`],
  ];
  pagina({
    ruta: `municipio/${m.s}.html`,
    titulo: `Ayudas y subvenciones en ${m.n} (${p.n}) ${ANO} | ${NOMBRE}`,
    desc: `${todas.length} ayudas abiertas en ${m.n}: ${F.length} para particulares y familias y ${E.length} para empresas y autónomos, más las del Estado. Plazos y enlace oficial.`,
    noindex: !todas.some(a => ['mun', 'isla', 'com'].includes(a.am.t)),   // sin ayudas propias sería casi igual a las demás páginas de su provincia
    jsonld: [bc([['Inicio', ''], [c.n, `comunidad/${c.s}.html`], [p.n, `provincia/${p.s}.html`], [m.n, `municipio/${m.s}.html`]]),
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }],
    cuerpo: r => `<main>
<section class="hero hero-corto"><div class="wrap">${migas(r, [[c.n, href.ccaa(r, c)], [p.n, href.prov(r, p)], [m.n]])}
<h1>Ayudas y subvenciones en ${esc(m.n)}</h1>
<p class="lead">${todas.length} ayudas abiertas si vives o trabajas en ${esc(m.n)}${propias ? `: <b>${propias} de tu ayuntamiento, comarca o provincia</b>` : ''}, ${todas.filter(a => a.am.t === 'ccaa').length} de ${esc(c.n)} y <a href="${r}estatales.html">${estatales.length} del Estado</a>.</p>
<div class="tabs" role="tablist"><button role="tab" type="button" aria-selected="true" data-tab="F">Particulares y familias <span>${F.length}</span></button><button role="tab" type="button" aria-selected="false" data-tab="E">Empresas y autónomos <span>${E.length}</span></button></div>
</div></section>
<section class="sec"><div class="wrap">
<div class="panel" data-panel="F">${porNiveles(F, r, `Ahora mismo no hay ayudas locales ni autonómicas abiertas para particulares en ${esc(m.n)}.`)}</div>
<div class="panel" data-panel="E" hidden>${porNiveles(E, r, `Ahora mismo no hay ayudas locales ni autonómicas abiertas para negocios en ${esc(m.n)}.`)}</div>
<p class="mas">Además, hay <a href="${r}estatales.html">${estatales.length} ayudas del Estado</a> que puedes pedir desde ${esc(m.n)}.</p>
${anuncio('municipio')}
<h2>Preguntas frecuentes</h2><div class="faq">${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
${(() => { const ce = archivo.filter(a => aplicaA(a, m) && ['mun', 'isla', 'com', 'prov'].includes(a.am.t)).slice(0, 6); return ce.length ? `<h2>Cerradas hace poco</h2><p class="sub">Suelen volver a convocarse: así sabes qué esperar.</p><ul class="cerradas">${ce.map(a => `<li><a href="${href.ayuda(r, a)}">${esc(a.t)}</a>${a.cerrada ? ` <span>cerró el ${fechaLarga(a.cerrada)}</span>` : ''}</li>`).join('')}</ul>` : ''; })()}
<h2>Otros municipios cerca</h2><div class="lista-mun">${vecinos.map(v => `<a href="${href.mun(r, v)}">${esc(v.n)}</a>`).join('')}<a href="${href.prov(r, p)}">Toda la provincia</a></div>
</div></section>${avisos(r, enM(m.n))}</main>`,
  });
}

// ---------- Ficha de cada ayuda ----------
if (PREVIEW) pagina({ ruta: 'ayuda.html', noindex: true, titulo: `Ficha de la ayuda | ${NOMBRE}`, desc: 'Ficha de la ayuda.', cuerpo: () => '<main data-dinamico="ayuda"><section class="hero hero-corto"><div class="wrap"><p class="lead">Cargando…</p></div></section></main>' });
for (const a of PREVIEW ? [] : ayudas) {
  const p = plazo(a), res = resumenes[a.id];
  const pubTxt = a.pub.map(x => x === 'F' ? 'particulares y familias' : 'empresas y autónomos').join(' y ');
  const rel = ayudas.filter(b => b.id !== a.id && b.cats.some(k => a.cats.includes(k)) && b.am.t === a.am.t && b.am.c === a.am.c).slice(0, 3);
  const munLink = a.am.t === 'mun' ? T.munPor[a.am.c] : null;
  pagina({
    ruta: `ayuda/${a.slug}.html`, h: a.pub[0],
    titulo: `${a.t.slice(0, 80)}${a.t.length > 80 ? '…' : ''} | ${NOMBRE}`,
    desc: `${a.t.slice(0, 110)}. Para ${pubTxt}. ${p.txt.slice(0, 60)}. ${a.o}.`,
    jsonld: [bc([['Inicio', ''], [a.t.slice(0, 60), `ayuda/${a.slug}.html`]]),
      { '@context': 'https://schema.org', '@type': 'GovernmentService', name: a.t, serviceType: 'Subvención pública', provider: { '@type': 'GovernmentOrganization', name: a.o }, areaServed: ambitoTxt(a), audience: { '@type': 'Audience', audienceType: pubTxt }, url: urlOficial(a) }],
    cuerpo: r => `<main>
<section class="hero hero-${a.pub[0]} hero-corto"><div class="wrap">${migas(r, [[a.pub[0] === 'F' ? 'Particulares' : 'Empresas', `${r}${a.pub[0] === 'F' ? 'particulares' : 'empresas'}.html`], ['Ficha de la ayuda']])}
<div class="aj-cab">${a.pub.map(x => `<span class="et et-${x}">${x === 'F' ? 'Particulares y familias' : 'Empresas y autónomos'}</span>`).join('')}${a.cats.map(k => `<a class="et et-tema" href="${r}tema/${k}.html">${esc(temaNombre(k))}</a>`).join('')}</div>
<h1 class="h1-ayuda">${esc(a.t)}</h1><p class="lead">${esc(a.o)}</p>${a.tl && a.tl !== a.t ? `<p class="tl">${esc(a.tl)}</p>` : ''}</div></section>
<section class="sec"><div class="wrap ficha"><div class="ficha-main">
<div class="plazo-grande${p.urg ? ' u' : ''}"><b>${esc(p.corto)}</b><span>${esc(p.txt)}</span></div>
${a.nota ? `<p class="nota-plazo">${esc(a.nota)}</p>` : ''}${a.ok ? `<p class="nota-plazo">Plazo comprobado por ${esc(NOMBRE)} el ${fechaLarga(a.ok)}.</p>` : a.dud ? '<p class="nota-plazo">El 31 de diciembre es la fecha que consta en el registro oficial. A veces indica el final del programa y el plazo para pedirla acaba antes: confírmalo en la convocatoria.</p>' : ''}
${res ? `<h2>En pocas palabras</h2><p>${esc(res.resumen)}</p>${res.quien ? `<h2>Quién la puede pedir</h2><p>${esc(res.quien)}</p>` : ''}` : ''}
<dl class="datos">
<div><dt>Quién la da</dt><dd>${esc(a.o)}</dd></div>
<div><dt>Para quién</dt><dd>${esc(pubTxt[0].toUpperCase() + pubTxt.slice(1))}</dd></div>
<div><dt>Dónde se aplica</dt><dd>${esc(ambitoTxt(a))}</dd></div>
${a.p ? `<div><dt>Dinero total de la convocatoria</dt><dd>${euros(a.p)}</dd></div>` : ''}
${a.fin ? `<div><dt>Ámbito</dt><dd>${esc(a.fin)}</dd></div>` : ''}
${a.fi ? `<div><dt>Se puede pedir desde</dt><dd>${fechaLarga(a.fi)}</dd></div>` : ''}
<div><dt>Publicada el</dt><dd>${fechaLarga(a.d)}</dd></div>
<div><dt>Código BDNS</dt><dd>${esc(a.id)}</dd></div>
</dl>
<a class="boton-oficial" href="${esc(urlOficial(a))}" rel="noopener nofollow" target="_blank">Ver la convocatoria oficial y pedirla</a>
<p class="aviso-legal">${esc(NOMBRE)} no es el organismo que da la ayuda. Los requisitos, importes y plazos exactos son los de la convocatoria oficial: léela antes de presentar la solicitud.</p>
<button class="guarda guarda-grande" type="button" data-guarda="${a.id}" aria-pressed="false">Guardar esta ayuda</button>
${munLink ? `<p class="peq">Mira todas las <a href="${href.mun(r, munLink)}">ayudas en ${esc(munLink.n)}</a>.</p>` : ''}
</div><aside class="ficha-lat">${anuncio('ficha')}${rel.length ? `<h2>También te puede interesar</h2>${rel.map(b => tarjeta(b, r)).join('')}` : ''}</aside></div></section>${avisos(r)}</main>`,
  });
}

// ---------- Archivo: fichas de ayudas ya cerradas ----------
for (const a of PREVIEW ? [] : archivo) {
  const pubTxt = a.pub.map(x => x === 'F' ? 'particulares y familias' : 'empresas y autónomos').join(' y ');
  const mismoSitio = b => b.am.t === a.am.t && b.am.c === a.am.c;
  const parecidas = ayudas.filter(b => b.cats.some(k => a.cats.includes(k)) && (mismoSitio(b) || (a.am.t !== 'es' && b.am.t === 'ccaa' && enCcaa(a, b.am.c)))).slice(0, 6);
  const munLink = a.am.t === 'mun' ? T.munPor[a.am.c] : null;
  pagina({
    ruta: `ayuda/${a.slug}.html`, h: a.pub[0],
    titulo: `${a.t.slice(0, 70)}${a.t.length > 70 ? '…' : ''} (cerrada) | ${NOMBRE}`,
    desc: `Esta ayuda de ${a.o} para ${pubTxt} ya está cerrada${a.cerrada ? ` desde el ${fechaLarga(a.cerrada)}` : ''}. Mira las ayudas parecidas que están abiertas ahora.`,
    jsonld: [bc([['Inicio', ''], [a.t.slice(0, 60), `ayuda/${a.slug}.html`]])],
    cuerpo: r => `<main>
<section class="hero hero-corto"><div class="wrap">${migas(r, [[a.pub[0] === 'F' ? 'Particulares' : 'Empresas', `${r}${a.pub[0] === 'F' ? 'particulares' : 'empresas'}.html`], ['Ayuda cerrada']])}
<div class="aj-cab"><span class="et et-cerrada">Plazo cerrado</span>${a.cats.map(k => `<a class="et et-tema" href="${r}tema/${k}.html">${esc(temaNombre(k))}</a>`).join('')}</div>
<h1 class="h1-ayuda">${esc(a.t)}</h1><p class="lead">${esc(a.o)}</p></div></section>
<section class="sec"><div class="wrap ficha"><div class="ficha-main">
<div class="plazo-grande cerrada"><b>Esta ayuda ya está cerrada</b><span>${a.cerrada ? `El plazo terminó el ${fechaLarga(a.cerrada)}. ` : ''}Muchas ayudas como esta se vuelven a convocar: cuando salga una nueva, aparecerá en esta web.</span></div>
${a.nota ? `<p class="nota-plazo">${esc(a.nota)}</p>` : ''}
<dl class="datos">
<div><dt>Quién la daba</dt><dd>${esc(a.o)}</dd></div>
<div><dt>Para quién</dt><dd>${esc(pubTxt[0].toUpperCase() + pubTxt.slice(1))}</dd></div>
<div><dt>Dónde se aplicaba</dt><dd>${esc(ambitoTxt(a))}</dd></div>
${a.p ? `<div><dt>Dinero total de la convocatoria</dt><dd>${euros(a.p)}</dd></div>` : ''}
<div><dt>Publicada el</dt><dd>${fechaLarga(a.d)}</dd></div>
<div><dt>Código BDNS</dt><dd>${esc(a.id)}</dd></div>
</dl>
<a class="boton-oficial secundario" href="${esc(urlOficial(a))}" rel="noopener nofollow" target="_blank">Ver la convocatoria oficial</a>
${munLink ? `<p class="peq">Mira las <a href="${href.mun(r, munLink)}">ayudas abiertas ahora en ${esc(munLink.n)}</a>.</p>` : ''}
</div><aside class="ficha-lat">${parecidas.length ? `<h2>Ayudas parecidas abiertas ahora</h2>${parecidas.map(b => tarjeta(b, r)).join('')}` : `<h2>Busca otras ayudas</h2><p><a href="${r}${a.pub[0] === 'F' ? 'particulares' : 'empresas'}.html">Ver las ayudas abiertas para ${a.pub[0] === 'F' ? 'particulares' : 'empresas'}</a>.</p>`}</aside></div></section></main>`,
  });
}

// ---------- Guardadas ----------
pagina({
  ruta: 'guardadas.html', noindex: true, titulo: `Mis ayudas guardadas | ${NOMBRE}`, desc: 'Las ayudas que has guardado para pedirlas más tarde.',
  cuerpo: r => `<main><section class="hero hero-corto"><div class="wrap">${migas(r, [['Guardadas']])}<h1>Mis ayudas guardadas</h1><p class="lead">Se guardan en este navegador. Vuelve antes de que se acabe el plazo.</p></div></section>
<section class="sec"><div class="wrap"><div id="guardadas" class="rejilla"></div><p class="vacio" id="guardadas-vacio" hidden>Todavía no has guardado ninguna ayuda. Pulsa «Guardar» en cualquier ayuda y la encontrarás aquí.</p></div></section>${avisos(r)}</main>`,
});

// ---------- SEO ----------
const mapas = [];
for (let i = 0; i < indexables.length; i += 45000) {
  const f = `sitemap-${mapas.length + 1}.xml`;
  fs.writeFileSync(path.join(OUT, f), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexables.slice(i, i + 45000).map(u => `<url><loc>${BASE}/${u.replace(/index\.html$/, '')}</loc><lastmod>${HOY}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  mapas.push(f);
}
fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${mapas.map(f => `<sitemap><loc>${BASE}/${f}</loc><lastmod>${HOY}</lastmod></sitemap>`).join('\n')}\n</sitemapindex>\n`);
// IndexNow: clave pública y lista de direcciones nuevas para avisar a Bing y otros buscadores
if (CFG.indexnowKey && !PREVIEW) {
  fs.writeFileSync(path.join(OUT, `${CFG.indexnowKey}.txt`), CFG.indexnowKey);
  const rutaIdx = path.join(ROOT, 'data/indexables.json');
  const antes = new Set(fs.existsSync(rutaIdx) ? JSON.parse(fs.readFileSync(rutaIdx, 'utf8')) : []);
  const urls = indexables.map(u => `${BASE}/${u.replace(/index\.html$/, '')}`);
  const nuevas = urls.filter(u => !antes.has(u));
  const siempre = [`${BASE}/`, `${BASE}/cierran-esta-semana.html`];
  fs.writeFileSync(path.join(ROOT, 'data/indexnow-pendientes.json'), JSON.stringify([...new Set([...siempre, ...nuevas])].slice(0, 10000)));
  fs.writeFileSync(rutaIdx, JSON.stringify(urls));
}
// Orden de prioridad para pedir a Google que indexe (lo usa la tarea diaria del panel)
if (!PREVIEW) {
  // Primero lo de empresas y autónomos (es lo que más impresiones tiene en Search Console), luego lo de particulares
  const esE = new Set(TEMAS.E.map(([k]) => k));
  const porN = (lista, base, filtro) => lista.flatMap(x => x.combos.filter(([k]) => filtro(k)).map(([k, n, l]) => [`${base}/${x.s}/${k}.html`, l.length])).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const ccaaC = T.ccaa.map(c => ({ s: c.s, combos: combosCcaa[c.c] })), provC = T.prov.map(p => ({ s: p.s, combos: combosProv[p.c] }));
  const pr = [...new Set(['index.html', 'empresas.html',
    ...TEMAS.E.map(([k]) => `tema/${k}.html`),
    ...porN(ccaaC, 'comunidad', k => esE.has(k)),
    'particulares.html', 'comunidades.html', 'estatales.html', 'cierran-esta-semana.html',
    ...TEMAS.F.map(([k]) => `tema/${k}.html`),
    ...T.ccaa.map(c => `comunidad/${c.s}.html`),
    ...porN(ccaaC, 'comunidad', k => !esE.has(k)),
    ...T.prov.map(p => `provincia/${p.s}.html`),
    ...porN(provC, 'provincia', k => esE.has(k)),
    ...porN(provC, 'provincia', k => !esE.has(k)),
  ])].filter(u => indexables.includes(u));
  fs.writeFileSync(path.join(OUT, 'assets/prioridad.json'), JSON.stringify(pr.map(u => `${BASE}/${u.replace(/index\.html$/, '')}`)));
}
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
fs.writeFileSync(path.join(OUT, 'assets/estadisticas.json'), JSON.stringify({ fecha: HOY, ayudas_abiertas: ayudas.length, archivo: archivo.length, paginas: rutas.length, indexables: indexables.length }));
console.log(`Páginas generadas: ${rutas.length} · en el sitemap: ${indexables.length}`);
