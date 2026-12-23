// Buscador de municipios, buscadores de ayudas, pestañas, ayudas guardadas y avisos
{
  const ROOT = document.body.dataset.root || '';
  const PREVIEW = !!document.body.dataset.preview;
  const CLAVE = 'ayudascerca-guardadas';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dias = (a, b) => Math.round((Date.UTC(...b.split('-').map((v, i) => i === 1 ? v - 1 : +v)) - Date.UTC(...a.split('-').map((v, i) => i === 1 ? v - 1 : +v))) / 864e5);
  const euros = n => n ? new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 }).format(n) + ' €' : '';
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const fechaLarga = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${y}`; };

  // En la web publicada cada municipio y cada ayuda tienen su página; en la vista previa, una sola que cambia según el enlace
  const hrefMun = (s, P) => PREVIEW ? `${ROOT}municipio.html#${s}${P === 'E' ? '-empresas' : ''}` : `${ROOT}municipio/${s}.html${P === 'E' ? '#empresas' : ''}`;
  const hrefAyuda = a => PREVIEW ? `${ROOT}ayuda.html#${a.id}` : `${ROOT}ayuda/${a.s}.html`;

  let datos = null;
  const carga = async () => datos || (datos = await fetch(ROOT + 'assets/datos.json').then(r => r.json()));

  // ---- Guardadas (en este navegador) ----
  const lee = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; } };
  const escribe = v => { try { localStorage.setItem(CLAVE, JSON.stringify(v)); } catch { } };
  function pintaGuardadas() {
    const g = lee(), n = document.getElementById('nguard');
    if (n) n.textContent = g.length || '';
    document.querySelectorAll('[data-guarda]').forEach(b => {
      const on = g.includes(b.dataset.guarda);
      b.setAttribute('aria-pressed', on);
      b.textContent = on ? 'Guardada' : (b.classList.contains('guarda-grande') ? 'Guardar esta ayuda' : 'Guardar');
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-guarda]');
    if (!b) return;
    const g = lee(), id = b.dataset.guarda;
    escribe(g.includes(id) ? g.filter(x => x !== id) : [...g, id]);
    pintaGuardadas();
  });

  // ---- Textos y tarjetas ----
  const PROV = c => datos.p.find(p => p[0] === c);
  const CCAA = c => datos.c.find(x => x[0] === c);
  function ambitoTxt(a) {
    const [t, c] = a.am.split(':');
    return { es: () => 'Toda España', ccaa: () => CCAA(c)[1], prov: () => 'Provincia de ' + PROV(c)[1], isla: () => 'Isla de ' + c, com: () => 'Comarca: ' + (datos.k.find(k => k[0] === c)?.[1] || ''), mun: () => datos.m.find(m => m[0] === c)?.[1] || '' }[t]();
  }
  function plazo(a, hoy) {
    if (a.fi && a.fi > hoy) return { corto: `Abre el ${fechaLarga(a.fi).replace(/ de \d{4}$/, '')}`, txt: `Se puede pedir desde el ${fechaLarga(a.fi)}${a.ff ? `, hasta el ${fechaLarga(a.ff)}` : ''}`, urg: false };
    if (a.ff) { const d = dias(hoy, a.ff); return { corto: d <= 0 ? 'Último día hoy' : d === 1 ? 'Queda 1 día' : `Quedan ${d} días`, txt: `Hasta el ${fechaLarga(a.ff)}`, urg: d <= 10 }; }
    if (a.fe) { const d = dias(hoy, a.fe); return { corto: d <= 10 ? 'Puede cerrar pronto' : 'Plazo aproximado', txt: `Plazo aproximado: hacia el ${fechaLarga(a.fe)}. La convocatoria dice «${a.tf}»: confirma la fecha exacta antes de presentarla.`, urg: d <= 10 }; }
    return { corto: 'Consulta el plazo', txt: a.tf ? `Plazo: ${a.tf}` : 'Plazo: consulta la convocatoria', urg: false };
  }
  function tarjeta(a, hoy, conAmbito = true) {
    const p = plazo(a, hoy);
    return `<article class="aj${p.urg ? ' urgente' : ''}"><div class="aj-cab">${[...a.p].map(x => `<span class="et et-${x}">${x === 'F' ? 'Particulares' : 'Empresas'}</span>`).join('')}${conAmbito ? `<span class="on">${esc(ambitoTxt(a))}</span>` : ''}</div>
<h3><a href="${hrefAyuda(a)}">${esc(a.t)}</a></h3><p class="org">${esc(a.o)}</p>
<div class="aj-pie"><span class="plazo${p.urg ? ' u' : ''}">${esc(p.corto)}</span>${a.pr ? `<span class="pres">${euros(a.pr)} en total</span>` : ''}<button class="guarda" type="button" data-guarda="${esc(a.id)}" aria-pressed="false">Guardar</button></div></article>`;
  }
  const NIVEL = { mun: 0, com: 1, isla: 1, prov: 2, ccaa: 3, es: 4 };
  const NIVELES = ['De tu ayuntamiento', 'De la comarca o la isla', 'De la diputación o la provincia', 'De tu comunidad autónoma', 'Del Estado (toda España)'];
  const nivel = a => NIVEL[a.am.split(':')[0]];
  const ordena = l => l.sort((x, y) => nivel(x) - nivel(y) || (x.ff || x.fe || '9').localeCompare(y.ff || y.fe || '9'));
  const aplica = (a, m) => { const [t, c] = a.am.split(':'); return t === 'es' || (t === 'ccaa' && c === m[3]) || (t === 'prov' && c === m[2]) || (t === 'isla' && c === m[4]) || (t === 'com' && c === m[5]) || (t === 'mun' && c === m[0]); };
  const porNiveles = (l, hoy, vacio) => l.length ? [0, 1, 2, 3, 4].map(n => { const g = l.filter(a => nivel(a) === n); return g.length ? `<h3 class="niv">${NIVELES[n]} <span>${g.length}</span></h3><div class="rejilla">${g.map(a => tarjeta(a, hoy, n > 0)).join('')}</div>` : ''; }).join('') : `<p class="vacio">${vacio}</p>`;

  // ---- Buscador de municipios con sugerencias ----
  document.querySelectorAll('[data-combo]').forEach(box => {
    const input = box.querySelector('input'), ul = box.querySelector('ul');
    let opciones = [], activo = -1;
    const cierra = () => { ul.hidden = true; input.setAttribute('aria-expanded', 'false'); activo = -1; };
    const elige = m => { input.value = m[1]; input.dataset.codigo = m[0]; cierra(); };
    const pinta = () => {
      ul.innerHTML = opciones.map((m, i) => `<li role="option" id="${input.id}-op${i}" aria-selected="${i === activo}" data-i="${i}">${esc(m[1])}<small>${esc(PROV(m[2])[1])}</small></li>`).join('');
      ul.hidden = !opciones.length; input.setAttribute('aria-expanded', String(!!opciones.length));
      if (activo >= 0) input.setAttribute('aria-activedescendant', `${input.id}-op${activo}`);
    };
    input.addEventListener('input', async () => {
      delete input.dataset.codigo;
      const q = norm(input.value);
      if (q.length < 2) { opciones = []; return pinta(); }
      await carga();
      const empieza = datos.m.filter(m => norm(m[1]).startsWith(q)), contiene = datos.m.filter(m => !norm(m[1]).startsWith(q) && norm(m[1]).includes(q));
      opciones = [...empieza, ...contiene].slice(0, 8); activo = -1; pinta();
    });
    input.addEventListener('keydown', e => {
      if (ul.hidden) return;
      if (e.key === 'ArrowDown') { activo = Math.min(activo + 1, opciones.length - 1); pinta(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { activo = Math.max(activo - 1, 0); pinta(); e.preventDefault(); }
      else if (e.key === 'Enter' && activo >= 0) { elige(opciones[activo]); e.preventDefault(); }
      else if (e.key === 'Escape') cierra();
    });
    ul.addEventListener('mousedown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); elige(opciones[+li.dataset.i]); } });
    input.addEventListener('blur', () => setTimeout(cierra, 150));
  });
  async function municipioDe(input) {
    await carga();
    if (input.dataset.codigo) return datos.m.find(m => m[0] === input.dataset.codigo);
    const q = norm(input.value);
    if (!q) return null;
    const exactos = datos.m.filter(m => norm(m[1]) === q);
    return exactos.length === 1 ? exactos[0] : (exactos[0] || datos.m.find(m => norm(m[1]).startsWith(q)) || null);
  }

  // Portada: va directamente a la página del municipio
  document.querySelectorAll('[data-busca]').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault();
    const m = await municipioDe(f.elements.m);
    if (m) location.href = hrefMun(m[6], f.elements.para?.value);
    else f.querySelector('.busca-msg').textContent = 'No encontramos ese municipio. Escribe las primeras letras y elígelo de la lista.';
  }));

  // Pestañas de la página de municipio
  function activaPestanas(inicio) {
    const tabs = document.querySelectorAll('[data-tab]');
    const abre = p => { tabs.forEach(t => t.setAttribute('aria-selected', t.dataset.tab === p)); document.querySelectorAll('[data-panel]').forEach(x => { x.hidden = x.dataset.panel !== p; }); };
    tabs.forEach(t => t.addEventListener('click', () => abre(t.dataset.tab)));
    abre(inicio);
  }
  const dinamico = document.querySelector('[data-dinamico]');
  if (!dinamico && document.querySelector('[data-tab]')) activaPestanas(location.hash === '#empresas' ? 'E' : 'F');

  // Buscadores de particulares y empresas
  document.querySelectorAll('[data-finder]').forEach(f => {
    const P = f.dataset.finder;
    f.addEventListener('submit', async e => {
      e.preventDefault();
      await carga();
      const hoy = hoyLocal(), out = document.getElementById('resultados');
      const nombre = f.elements.m.value.trim();
      const m = nombre ? await municipioDe(f.elements.m) : null;
      if (nombre && !m) { out.innerHTML = `<p class="vacio">No encontramos «${esc(nombre)}». Escribe las primeras letras y elige el municipio de la lista.</p>`; return; }
      const cats = [...f.querySelectorAll('input[name=c]:checked')].map(i => i.value);
      const grande = P === 'E' && (f.elements.forma?.value === 'grande' || f.elements.fact?.value === '5');
      const todas = datos.a.filter(a => a.p.includes(P) && (!m || aplica(a, m)));
      const encajan = cats.length ? todas.filter(a => a.c.some(k => cats.includes(k))) : todas;
      const otras = cats.length ? todas.filter(a => !a.c.some(k => cats.includes(k))) : [];
      const lugar = m ? ` en ${esc(m[1])}` : ' en España';
      let html = `<h2>${encajan.length ? `${encajan.length} ayudas que te pueden encajar${lugar}` : `Ninguna ayuda abierta con estos criterios${lugar}`}</h2>`;
      if (grande) html += `<p class="vacio">La mayoría de estas ayudas son para pymes y autónomos. Si sois una gran empresa, comprobad en cada convocatoria si podéis optar.</p>`;
      html += `<p class="sub">Primero las de tu ayuntamiento, después las de la provincia, tu comunidad y el Estado. Ordenadas por plazo.</p>`;
      html += porNiveles(ordena(encajan), hoy, 'Prueba a quitar algún filtro.');
      if (otras.length) html += `<h2>Otras ayudas abiertas${lugar} <span class="n">${otras.length}</span></h2><p class="sub">No son del tema que has marcado, pero puedes optar por el lugar donde ${P === 'E' ? 'tienes el negocio' : 'vives'}.</p>${porNiveles(ordena(otras), hoy, '')}`;
      if (m) html += `<p class="mas">Todo lo de ${esc(m[1])}, en una sola página: <a href="${hrefMun(m[6], P)}">ayudas en ${esc(m[1])}</a>.</p>`;
      out.innerHTML = html;
      pintaGuardadas();
      out.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
  });

  // ---- Vista previa: páginas que se dibujan según el enlace ----
  const migas = items => `<nav class="migas" aria-label="Estás aquí"><a href="${ROOT}index.html">Inicio</a>${items.map(([n, u]) => u ? ` / <a href="${u}">${esc(n)}</a>` : ` / <span>${esc(n)}</span>`).join('')}</nav>`;
  async function pintaMunicipio() {
    await carga();
    const hoy = hoyLocal(), h = decodeURIComponent(location.hash.slice(1)), s = h.replace(/-empresas$/, '');
    const m = datos.m.find(x => x[6] === s) || datos.m.find(x => x[6] === 'madrid');
    const p = PROV(m[2]), c = CCAA(m[3]);
    const todas = datos.a.filter(a => aplica(a, m)), sinEs = todas.filter(a => !a.am.startsWith('es'));
    const F = sinEs.filter(a => a.p.includes('F')), E = sinEs.filter(a => a.p.includes('E'));
    const nEs = datos.a.filter(a => a.am === 'es').length;
    const vecinos = datos.m.filter(x => x[2] === m[2] && x[0] !== m[0] && (!m[5] || x[5] === m[5])).slice(0, 12);
    document.title = `Ayudas y subvenciones en ${m[1]} | ${document.title.split('|').pop().trim()}`;
    dinamico.innerHTML = `<section class="hero hero-corto"><div class="wrap">${migas([[c[1], `${ROOT}comunidad/${c[2]}.html`], [p[1], `${ROOT}provincia/${p[3]}.html`], [m[1]]])}
<h1>Ayudas y subvenciones en ${esc(m[1])}</h1>
<p class="lead">${todas.length} ayudas abiertas si vives o trabajas en ${esc(m[1])}: ${todas.filter(a => /^(mun|isla|com|prov)/.test(a.am)).length} de tu ayuntamiento, comarca o provincia, ${todas.filter(a => a.am.startsWith('ccaa')).length} de ${esc(c[1])} y <a href="${ROOT}estatales.html">${nEs} del Estado</a>.</p>
<div class="tabs" role="tablist"><button role="tab" type="button" aria-selected="true" data-tab="F">Particulares y familias <span>${F.length}</span></button><button role="tab" type="button" aria-selected="false" data-tab="E">Empresas y autónomos <span>${E.length}</span></button></div></div></section>
<section class="sec"><div class="wrap"><div class="panel" data-panel="F">${porNiveles(ordena(F), hoy, `Ahora mismo no hay ayudas locales ni autonómicas abiertas para particulares en ${esc(m[1])}.`)}</div><div class="panel" data-panel="E" hidden>${porNiveles(ordena(E), hoy, `Ahora mismo no hay ayudas locales ni autonómicas abiertas para negocios en ${esc(m[1])}.`)}</div>
<p class="mas">Además, hay <a href="${ROOT}estatales.html">${nEs} ayudas del Estado</a> que puedes pedir desde ${esc(m[1])}.</p>
<div class="ad ad-prueba"><span>Publicidad</span><p>Espacio de anuncio (vista previa)</p></div>
<h2>Otros municipios cerca</h2><div class="lista-mun">${vecinos.map(v => `<a href="${hrefMun(v[6])}">${esc(v[1])}</a>`).join('')}<a href="${ROOT}provincia/${p[3]}.html">Toda la provincia</a></div></div></section>`;
    activaPestanas(h.endsWith('-empresas') ? 'E' : 'F');
    pintaGuardadas(); scrollTo(0, 0);
  }
  async function pintaAyuda() {
    await carga();
    const hoy = hoyLocal(), a = datos.a.find(x => x.id === location.hash.slice(1)) || datos.a[0];
    const p = plazo(a, hoy), pub = [...a.p].map(x => x === 'F' ? 'particulares y familias' : 'empresas y autónomos').join(' y ');
    const [t, cod] = a.am.split(':'), mun = t === 'mun' ? datos.m.find(m => m[0] === cod) : null;
    document.title = `${a.t.slice(0, 80)} | ${document.title.split('|').pop().trim()}`;
    dinamico.innerHTML = `<section class="hero hero-${a.p[0]} hero-corto"><div class="wrap">${migas([[a.p[0] === 'F' ? 'Particulares' : 'Empresas', `${ROOT}${a.p[0] === 'F' ? 'particulares' : 'empresas'}.html`], ['Ficha de la ayuda']])}
<div class="aj-cab">${[...a.p].map(x => `<span class="et et-${x}">${x === 'F' ? 'Particulares y familias' : 'Empresas y autónomos'}</span>`).join('')}</div>
<h1 class="h1-ayuda">${esc(a.t)}</h1><p class="lead">${esc(a.o)}</p></div></section>
<section class="sec"><div class="wrap ficha"><div class="ficha-main"><div class="plazo-grande${p.urg ? ' u' : ''}"><b>${esc(p.corto)}</b><span>${esc(p.txt)}</span></div>
<dl class="datos"><div><dt>Quién la da</dt><dd>${esc(a.o)}</dd></div><div><dt>Para quién</dt><dd>${esc(pub[0].toUpperCase() + pub.slice(1))}</dd></div><div><dt>Dónde se aplica</dt><dd>${esc(ambitoTxt(a))}</dd></div>
${a.pr ? `<div><dt>Dinero total de la convocatoria</dt><dd>${euros(a.pr)}</dd></div>` : ''}${a.fin ? `<div><dt>Ámbito</dt><dd>${esc(a.fin)}</dd></div>` : ''}${a.fi ? `<div><dt>Se puede pedir desde</dt><dd>${fechaLarga(a.fi)}</dd></div>` : ''}<div><dt>Publicada el</dt><dd>${fechaLarga(a.d)}</dd></div><div><dt>Código BDNS</dt><dd>${esc(a.id)}</dd></div></dl>
<a class="boton-oficial" href="${esc(a.u)}" rel="noopener nofollow" target="_blank">Ver la convocatoria oficial y pedirla</a>
<p class="aviso-legal">Esta web no es el organismo que da la ayuda. Los requisitos, importes y plazos exactos son los de la convocatoria oficial: léela antes de presentar la solicitud.</p>
<button class="guarda guarda-grande" type="button" data-guarda="${esc(a.id)}" aria-pressed="false">Guardar esta ayuda</button>
${mun ? `<p class="peq">Mira todas las <a href="${hrefMun(mun[6])}">ayudas en ${esc(mun[1])}</a>.</p>` : ''}</div>
<aside class="ficha-lat"><div class="ad ad-prueba"><span>Publicidad</span><p>Espacio de anuncio (vista previa)</p></div></aside></div></section>`;
    pintaGuardadas(); scrollTo(0, 0);
  }
  if (dinamico) {
    const pinta = dinamico.dataset.dinamico === 'ayuda' ? pintaAyuda : pintaMunicipio;
    pinta(); addEventListener('hashchange', pinta);
  }

  // Página de guardadas
  const lugarG = document.getElementById('guardadas');
  if (lugarG) carga().then(() => {
    const ids = lee(), l = datos.a.filter(a => ids.includes(a.id));
    lugarG.innerHTML = l.map(a => tarjeta(a, hoyLocal())).join('');
    document.getElementById('guardadas-vacio').hidden = l.length > 0;
    pintaGuardadas();
  });

  // Avisos por correo: se envían al servicio de newsletter configurado (Brevo, Mailchimp...)
  const accion = document.body.dataset.news || '';
  document.querySelectorAll('[data-aviso]').forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = f.querySelector('.aviso-msg');
    if (!accion) { msg.textContent = 'Vista previa: este formulario todavía no está conectado a ninguna lista de correo, así que no se ha enviado nada.'; return; }
    try { await fetch(accion, { method: 'POST', mode: 'no-cors', body: new FormData(f) }); msg.textContent = '¡Hecho! Revisa tu correo para confirmar la suscripción.'; f.reset(); }
    catch { msg.textContent = 'No se ha podido enviar. Vuelve a intentarlo en un rato.'; }
  }));

  pintaGuardadas();
}
