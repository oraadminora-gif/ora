// scripts/prerender.mjs — lancé par « npm run build », après « vite build ».
//
// Pour les moteurs de recherche :
//   1. écrit dist/sitemap.xml (liste des pages publiques) ;
//   2. écrit une page HTML complète par page publique (texte, titre,
//      description) : dist/accueil.html, dist/apprentis.html, dist/faq.html…
//      Nginx les sert directement (voir deploy/ora_nginx.conf) ; le navigateur
//      reprend ensuite la main comme d'habitude.
//
// Sécurité : ce script ne fait JAMAIS échouer la construction du site. En cas
// de problème, il le signale et le site reste construit comme avant.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const racine = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(racine, 'dist');
const distSsr = path.join(racine, 'dist-ssr');

const echapper = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Fichier HTML d'une page : chemin « / » → accueil.html, « /a/b » → a/b.html */
const fichierDe = chemin => path.join(dist, chemin === '/' ? 'accueil.html' : `${chemin.slice(1)}.html`);

function enTete(gabarit, page, url) {
  let h = gabarit;
  const remplacer = (re, val) => { h = re.test(h) ? h.replace(re, val) : h; };
  remplacer(/<title>[\s\S]*?<\/title>/, `<title>${echapper(page.titre)}</title>`);
  remplacer(/(<meta name="description" content=")[^"]*(")/, `$1${echapper(page.description)}$2`);
  remplacer(/(<meta property="og:title" content=")[^"]*(")/, `$1${echapper(page.titre)}$2`);
  remplacer(/(<meta property="og:description" content=")[^"]*(")/, `$1${echapper(page.description)}$2`);
  return h.replace('</head>',
    `    <link rel="canonical" href="${url}" />\n` +
    `    <meta property="og:url" content="${url}" />\n` +
    `    <meta name="robots" content="index, follow" />\n  </head>`);
}

async function main() {
  const gabarit = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  if (!gabarit.includes('<div id="root"></div>')) throw new Error('index.html : <div id="root"></div> introuvable');

  // Rendu des pages : construction d'une version « serveur » de l'application
  const { build } = await import('vite');
  await build({
    root: racine,
    logLevel: 'error',
    build: { ssr: 'src/entry-server.tsx', outDir: distSsr, emptyOutDir: true },
  });
  // Quelques objets du navigateur, absents de Node : versions vides
  const memoire = () => { const m = new Map(); return {
    getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
    removeItem: k => m.delete(k), clear: () => m.clear(), key: () => null, length: 0 }; };
  globalThis.localStorage ??= memoire();
  globalThis.sessionStorage ??= memoire();

  const entree = fs.readdirSync(distSsr).find(f => /^entry-server\.(m?js)$/.test(f));
  const { render, PAGES_PUBLIQUES, SITE_URL } = await import(pathToFileURL(path.join(distSsr, entree)).href);

  // 1. Plan du site
  const jour = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(path.join(dist, 'sitemap.xml'),
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    PAGES_PUBLIQUES.map(p =>
      `  <url><loc>${SITE_URL}${p.chemin}</loc><lastmod>${jour}</lastmod><priority>${p.priorite.toFixed(1)}</priority></url>`,
    ).join('\n') + '\n</urlset>\n');
  console.log(`  ✓ sitemap.xml : ${PAGES_PUBLIQUES.length} pages`);

  // 2. Pages HTML
  let ok = 0;
  for (const page of PAGES_PUBLIQUES) {
    const url = SITE_URL + page.chemin;
    let contenu = '';
    try {
      contenu = render(page.chemin);
      ok++;
    } catch (e) {
      console.warn(`  ⚠ ${page.chemin} : texte non généré (${e.message}) — titre et description seuls`);
    }
    const html = enTete(gabarit, page, url).replace('<div id="root"></div>', `<div id="root">${contenu}</div>`);
    const f = fichierDe(page.chemin);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, html);
  }
  console.log(`  ✓ pages pour les moteurs de recherche : ${ok}/${PAGES_PUBLIQUES.length} avec leur texte`);
}

try {
  await main();
} catch (e) {
  console.warn(`  ⚠ Pages pour les moteurs de recherche non générées : ${e.message}`);
  console.warn('    (le site est construit normalement, seul le référencement en profite moins)');
} finally {
  fs.rmSync(distSsr, { recursive: true, force: true });
}
