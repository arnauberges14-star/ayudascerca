// Utilidades compartidas por la fábrica y el generador
import fs from 'node:fs';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const slug = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/l·l/g, 'll').replace(/['’`·]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Clave para comparar nombres escritos de formas distintas ("PALLARESOS, ELS" = "Els Pallaresos")
export function clave(s) {
  let t = String(s || '').replace(/[’`´]/g, "'").trim();
  const m = t.match(/^(.*),\s*(el|la|els|les|l'|es|los|las|lo|o|a|os|as)$/i);
  if (m) t = m[2] + ' ' + m[1];
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function cargaTerritorio(file) {
  const T = JSON.parse(fs.readFileSync(file, 'utf8'));
  T.ccaaPor = Object.fromEntries(T.ccaa.map(x => [x.c, x]));
  T.provPor = Object.fromEntries(T.prov.map(x => [x.c, x]));
  T.comPor = Object.fromEntries(T.comCat.map(x => [x.c, x]));
  T.munPor = Object.fromEntries(T.mun.map(x => [x.c, x]));
  T.porClave = new Map();
  for (const m of T.mun) for (const k of new Set([clave(m.n), ...m.n.split('/').map(clave), clave(m.n.replace(/^(el|la|els|les|l'|es|los|las|o|a|os|as) /i, ''))])) {
    if (!T.porClave.has(k)) T.porClave.set(k, []);
    T.porClave.get(k).push(m);
  }
  T.mun.sort((a, b) => a.n.localeCompare(b.n, 'es'));
  return T;
}

// NUTS de la BDNS → provincia y comunidad
const NUTS3 = { ES111: '15', ES112: '27', ES113: '32', ES114: '36', ES120: '33', ES130: '39', ES211: '01', ES212: '20', ES213: '48', ES220: '31', ES230: '26', ES241: '22', ES242: '44', ES243: '50', ES300: '28', ES411: '05', ES412: '09', ES413: '24', ES414: '34', ES415: '37', ES416: '40', ES417: '42', ES418: '47', ES419: '49', ES421: '02', ES422: '13', ES423: '16', ES424: '19', ES425: '45', ES431: '06', ES432: '10', ES511: '08', ES512: '17', ES513: '25', ES514: '43', ES521: '03', ES522: '12', ES523: '46', ES531: '07', ES532: '07', ES533: '07', ES611: '04', ES612: '11', ES613: '14', ES614: '18', ES615: '21', ES616: '23', ES617: '29', ES618: '41', ES620: '30', ES630: '51', ES640: '52', ES703: '38', ES704: '35', ES705: '35', ES706: '38', ES707: '38', ES708: '35', ES709: '38' };
const NUTS2 = { ES11: '12', ES12: '03', ES13: '06', ES21: '16', ES22: '15', ES23: '17', ES24: '02', ES30: '13', ES41: '07', ES42: '08', ES43: '11', ES51: '09', ES52: '10', ES53: '04', ES61: '01', ES62: '14', ES63: '18', ES64: '19', ES70: '05' };
const ISLA_NUTS = { ES703: 'El Hierro', ES704: 'Fuerteventura', ES705: 'Gran Canaria', ES706: 'La Gomera', ES707: 'La Palma', ES708: 'Lanzarote', ES709: 'Tenerife', ES532: 'Mallorca', ES533: 'Menorca' };
const NOMBRE_CCAA = { andalucia: '01', aragon: '02', asturias: '03', principadodeasturias: '03', illesbalears: '04', islasbaleares: '04', canarias: '05', cantabria: '06', castillayleon: '07', castillalamancha: '08', cataluna: '09', catalunya: '09', comunitatvalenciana: '10', comunidadvalenciana: '10', extremadura: '11', galicia: '12', comunidaddemadrid: '13', madrid: '13', regiondemurcia: '14', murcia: '14', comunidadforaldenavarra: '15', navarra: '15', paisvasco: '16', euskadi: '16', larioja: '17', ceuta: '18', ciudadautonomadeceuta: '18', melilla: '19', ciudadautonomademelilla: '19' };

function desdeRegiones(r = []) {
  const p = [...new Set(r.map(x => NUTS3[x]).filter(Boolean))];
  const a = [...new Set([...r.map(x => NUTS2[x]), ...r.map(x => NUTS2[x.slice(0, 4)])].filter(Boolean))];
  return { provs: p, ccaas: a, isla: r.length === 1 ? ISLA_NUTS[r[0]] : null };
}

// Dónde se aplica cada ayuda: municipio, isla, comarca, provincia, comunidad o toda España
export function ambito(a, T) {
  const n1 = a.n1, n2 = a.n2 || '', o = a.o || '';
  const reg = desdeRegiones(a.r);
  const prov = nombre => T.prov.find(p => clave(p.n) === clave(nombre) || clave(nombre).includes(clave(p.n)) || (clave(nombre) === 'araba' && p.c === '01') || (clave(nombre) === 'alava' && p.c === '01') || (clave(nombre) === 'alicante' && p.c === '03'));
  if (n1 === 'LOCAL') {
    let m = (n2 + ' ' + o).match(/DIPUTACI[OÓ]N (?:PROV(?:INCIAL|\.)|FORAL) DE ([\wÁÉÍÓÚÑÀÈÒÇ/ -]+?)(?:\s*\||$| DIPUTACI)/i);
    if (m) { const p = prov(m[1].trim()); if (p) return { t: 'prov', c: p.c }; }
    m = (n2 + ' ' + o).match(/(?:CABILDO INSULAR|CABILDO|CONSELL INSULAR|CONSELL D'|CONSEJO INSULAR) (?:DE |D')?(?:LA |EL )?([\wÁÉÍÓÚÑÀÈÒÇ ]+)/i);
    if (m) { const i = T.islas.find(x => clave(m[1]).startsWith(clave(x.replace(/^(La|El) /, '')))); if (i) return { t: 'isla', c: i }; }
    m = (n2 + ' ' + o).match(/CONSELL COMARCAL\s+(?:DE[LS]?\s+|D'|DE L')?(.+?)$/i) || (n2 + ' ' + o).match(/CONSELH GENERAU D'(ARAN)|VAL D'(ARAN)/i);
    if (m) { const k = clave((m[1] || m[2] || '').replace(/^(DE[LS]?|D'|L'|LA |EL )\s*/i, '').replace(/^(VAL D')/i, '')); const c = T.comCat.find(x => clave(x.n) === k || clave(x.n).endsWith(k) || k.startsWith(clave(x.n))); if (c) return { t: 'com', c: c.c }; }
    const cand = T.porClave.get(clave(n2)) || n2.split('/').map(x => T.porClave.get(clave(x))).find(Boolean) || T.porClave.get(clave(o.replace(/^(AYUNTAMIENTO|AJUNTAMENT|CONCELLO|UDALA|AYUNTAMIENTO DE LA VILLA)( DE[L]?| D')?\s*/i, ''))) || [];
    let mun = cand.length === 1 ? cand[0] : cand.find(x => reg.provs.includes(x.p)) || cand.find(x => reg.ccaas.includes(x.a));
    if (!mun && reg.provs.length === 1) {               // nombre escrito distinto: buscamos dentro de su provincia
      const k = clave(n2);
      mun = T.mun.find(x => x.p === reg.provs[0] && k.length > 4 && (clave(x.n).includes(k) || k.includes(clave(x.n))));
    }
    if (mun) return { t: 'mun', c: mun.c };
    return null;   // ayuntamiento o mancomunidad que no sabemos situar: mejor no publicarla que ponerla en toda la provincia
  }
  if (n1 === 'AUTONOMICA') {
    const c = NOMBRE_CCAA[clave(n2)];
    if (c) return reg.provs.length === 1 && reg.ccaas.length === 0 && T.provPor[reg.provs[0]].a === c ? { t: 'prov', c: reg.provs[0] } : { t: 'ccaa', c };
  }
  if (n1 === 'ESTADO' && (!a.r || a.r.includes('ES') || a.r.length === 0)) return { t: 'es' };
  if (reg.isla) return { t: 'isla', c: reg.isla };
  if (reg.provs.length === 1) return { t: 'prov', c: reg.provs[0] };
  if (reg.ccaas.length === 1) return { t: 'ccaa', c: reg.ccaas[0] };
  if (n1 === 'ESTADO') return { t: 'es' };
  return null; // no sabemos dónde se aplica: no se publica
}

export const aplicaA = (a, m) => a.am.t === 'es' || (a.am.t === 'ccaa' && a.am.c === m.a) || (a.am.t === 'prov' && a.am.c === m.p) || (a.am.t === 'isla' && a.am.c === m.i) || (a.am.t === 'com' && a.am.c === m.k) || (a.am.t === 'mun' && a.am.c === m.c);

// Temas (sobre el título en castellano y en la lengua cooficial)
export const TEMAS = {
  F: [
    ['vivienda', 'Vivienda y alquiler', /vivienda|alquiler|rehabilit|fachada|edific|inmueble|hogar|habitatge|lloguer|vivenda|aluguer|fa[cç]ana/],
    ['educacion', 'Colegio, comedor y libros', /escol|comedor|menjador|libros?\b|llibre|guarder|infantil|matr[ií]cula|material|alumn|educa|bressol|ensino/],
    ['estudios', 'Becas y estudios', /becas?\b|beque|estudi|universit|posobligatori|postobligatori|doctor|predoct|investigador|movilidad|mobilitat/],
    ['transporte', 'Transporte', /transport|abono|bicicl|t[ií]tulo/],
    ['social', 'Ayudas sociales y mayores', /social|urgencia|urg[eè]ncia|emergencia|prestaci|mayores|gent gran|vulnerab|sepelio|discapaci|dependen|odontol|bucodental|salud|autis|orfan|aliment/],
    ['familias', 'Familias e hijos', /natalidad|natalitat|nacimiento|famil|fam[ií]li|infancia|infants|0 a 3|concilia|monoparental/],
    ['ocio', 'Deporte, cultura y ocio', /extraescolar|extracurricular|deport|esport|\bocio\b|lleure|campament|m[uú]sica|cultur|art[ií]stic|idioma/],
    ['empleo', 'Empleo y formación', /empleo|ocupaci|trabaj|treball|contrataci|formaci|desemplead|oposici/],
  ],
  E: [
    ['comercio', 'Comercio y hostelería', /comercio|comer[cç]|tienda|botig|establecimiento|establiment|escaparate|aparador|hostel|restaura|consumo/],
    ['emprendimiento', 'Autónomos y nuevas empresas', /aut[oó]nom|emprend|emprene|creaci[oó]n de (nuevas )?empresas|nuevas empresas|noves empreses|autoempleo|autoocupaci|nueva actividad|actividad empresarial|activitat empresarial|actividades econ[oó]micas/],
    ['contratacion', 'Contratación y empleo', /contrataci|contractaci|empleo|ocupaci|inserci|trabajador/],
    ['digital', 'Digitalización e innovación', /digital|innovaci|tecnol|i\+d|r\+d|investigaci|competitivi/],
    ['agro', 'Agricultura, ganadería y pesca', /agr[ií]col|agrari|ganad|ramad|vitivin|vin[ií]col|vinificaci|forest|pesca|pesquer|regantes|invernadero|razas aut|fitosanit|lecher|lleter|rural|ap[ií]cola|explotaci/],
    ['cultura', 'Cultura y audiovisual', /cultur|audiovisual|espect[aá]cul|espectacle|m[uú]sica|art[ií]stic|literari|editorial|\bcine\b|libros?\b/],
    ['energia', 'Energía y medio ambiente', /energ|sostenib|residu|amiant|clima|ambiental|fotovolt|autoconsumo|eficiencia/],
    ['financiacion', 'Préstamos y financiación', /pr[eé]stamo|pr[eé]stec|cr[eé]dit|aval|financiaci|finan[cç]ament/],
    ['turismo', 'Turismo', /turis/],
  ],
};
export function temas(texto, pub) {
  const t = String(texto).toLowerCase(), out = [];
  for (const p of pub) for (const [k, , re] of TEMAS[p] || []) if (re.test(t)) out.push(k);
  return [...new Set(out)];
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const fechaLarga = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${y}`; };
export const diasEntre = (a, b) => Math.round((Date.UTC(...b.split('-').map((v, i) => i === 1 ? v - 1 : +v)) - Date.UTC(...a.split('-').map((v, i) => i === 1 ? v - 1 : +v))) / 864e5);
export const euros = n => n ? new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 }).format(n) + ' €' : '';
