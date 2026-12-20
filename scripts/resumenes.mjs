// Opcional: Claude escribe un resumen en lenguaje llano de cada ayuda nueva.
// Solo se ejecuta si existe ANTHROPIC_API_KEY. Guarda los resúmenes en data/resumenes.json
// (cada ayuda se resume una sola vez).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.AYUDAS_MODEL || 'claude-haiku-5-5';
if (!KEY) { console.log('Sin ANTHROPIC_API_KEY: no se generan resúmenes.'); process.exit(0); }

const fitxer = path.join(ROOT, 'data/resumenes.json');
const resums = fs.existsSync(fitxer) ? JSON.parse(fs.readFileSync(fitxer, 'utf8')) : {};
const ajuts = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/ayudas.json'), 'utf8'));
const pendents = ajuts.filter(a => !resums[a.id]);
console.log(`Resúmenes pendientes: ${pendents.length}`);

const INSTRUCCIONS = `Eres redactor de un buscador de ayudas públicas. Escribes en castellano llano, para gente que no conoce el lenguaje administrativo.
Solo puedes usar la información que te damos. No inventes requisitos, importes por persona, documentos ni plazos: si no están, no los menciones.
Responde solo con JSON: {"resumen": "una o dos frases sobre qué es la ayuda y para qué sirve", "quien": "quién la puede pedir, solo si se deduce claramente de los datos; si no, déjalo vacío"}`;

for (const a of pendents) {
  const dades = { titulo: a.t, organismo: a.o, ambito: a.fin, presupuesto_total: a.p, plazo: a.ff || a.tf, publico: a.b === 'E' ? 'empresas y autónomos' : a.b === 'F' ? 'particulares y familias' : 'particulares, familias y empresas' };
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: MODEL, max_tokens: 300, system: INSTRUCCIONS, messages: [{ role: 'user', content: JSON.stringify(dades) }] }),
    });
    const j = await r.json();
    const text = j.content?.[0]?.text || '';
    const obj = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    if (obj.resumen) resums[a.id] = { resumen: obj.resumen, quien: obj.quien || '' };
  } catch (e) { console.warn('  sin resumen', a.id, e.message); }
}
fs.writeFileSync(fitxer, JSON.stringify(resums, null, 1));
console.log(`Resúmenes guardados: ${Object.keys(resums).length}`);
