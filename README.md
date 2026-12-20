# AyudasCerca

Buscador gratuït d'ajudes i subvencions públiques de tota Espanya, per a particulars, famílies, autònoms i empreses. La web és en castellà. El nom és a `config.json` i es pot canviar.

## El model de negoci

Una **fàbrica** automàtica omple cada dia la web amb les ajudes obertes de tot Espanya. Hi ha **una pàgina per a cada municipi (8.131), província, comunitat, tema i ajuda**, pensades per sortir a Google quan algú busca «ayudas alquiler Getafe» o «subvenciones autónomos Zaragoza». Aquest trànsit es converteix en diners amb **anuncis** (AdSense) i en **fidelització** (avisos per correu i ajudes guardades).

```
BDNS (dades oficials) → fàbrica (cada matí) → milers de pàgines → Google → visites → anuncis
                                                                              ↘ avisos per correu → tornen
```

## Què hi ha

| Peça | Fitxer | Què fa |
|---|---|---|
| Fàbrica | `scripts/fabrica.mjs` | Descarrega de la Base de Datos Nacional de Subvenciones (API oficial i gratuïta) les convocatòries de tot Espanya per a persones i pimes. Cada dia només baixa les noves; els dilluns fa un repàs complet dels últims 120 dies. |
| Neteja | `scripts/prepara.mjs` | Arregla títols i noms, calcula el termini (exacte o aproximat), treu les tancades i les que són per a ajuntaments o entitats. |
| Resums (opcional) | `scripts/resumenes.mjs` | Si poses una clau de l'API de Claude, escriu un resum planer de cada ajuda nova, sense inventar requisits. |
| Generador | `scripts/build.mjs` | Crea la web a `dist/`: inici, particulars, empreses, ajudes de l'Estat, 19 comunitats, 52 províncies, 8.131 municipis, 17 temes, una fitxa per ajuda i els sitemaps. |
| Web | `src/estilo.css`, `src/app.js` | Disseny, cercador de municipis amb suggeriments, cercador per situació o per sector, ajudes guardades, avisos. |
| Territori | `data/territorio.json` | Municipis de l'INE amb província, comunitat, illa (Balears i Canàries) i comarca (Catalunya). |
| Automatització | `.github/workflows/fabrica.yml` | Executa la fàbrica cada matí i publica la web a GitHub Pages. |

## On s'aplica cada ajuda

| Qui la dona | On surt |
|---|---|
| Ajuntament | Només en aquell municipi |
| Consell comarcal (Catalunya), cabildo o consell insular | Tots els municipis de la comarca o l'illa |
| Diputació (també les forals) | Tots els municipis de la província |
| Comunitat autònoma | Tots els municipis de la comunitat |
| Estat | Pàgina pròpia «Ayudas del Estado», enllaçada des de cada municipi |

Les pàgines de municipis sense cap ajuda pròpia (de l'ajuntament, la comarca o l'illa) es generen però porten `noindex` i no surten al sitemap. Així Google no veu milers de pàgines gairebé iguals.

## Posar-ho en marxa

1. **GitHub**: crea un repositori **públic** i puja-hi tot el contingut d'aquesta carpeta (també la carpeta oculta `.github`).
2. *Settings → Pages → Source*: **GitHub Actions**.
3. *Settings → Actions → General → Workflow permissions*: **Read and write**.
4. A `config.json`, posa `siteUrl` = `https://ELTEUUSUARI.github.io/NOMREPOSITORI` (o el teu domini quan el tinguis).
5. *Actions → Fábrica diaria → Run workflow*. La primera vegada tarda uns 25 minuts; després, uns minuts cada dia.
6. **Google Search Console**: dona d'alta la web i envia `sitemap.xml`.

## Abans d'activar anuncis i correus (obligatori a la UE)

- **Galetes**: amb AdSense cal un banner de consentiment certificat per Google (AdSense en té un de gratuït).
- **RGPD**: el formulari d'avisos ja porta la casella d'acceptació; et falta escriure la política de privacitat.
- **Avís legal**: la web ja diu que no és oficial (al peu i a cada fitxa).

## Coses a vigilar

- Els ingressos per anuncis depenen del trànsit, i Google tarda mesos a posicionar una web nova.
- Gent en situació vulnerable farà servir la web: cada fitxa enllaça a la convocatòria oficial i avisa quan el termini és aproximat.
- Si la BDNS canvia la seva API, la fàbrica fallarà i GitHub t'enviarà un correu. Les dades del dia anterior es mantenen publicades.
