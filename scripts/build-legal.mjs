// Builds the public Privacy Policy and Terms of Use pages from the docs, so the docs stay the one
// place to edit them: docs/privacy-policy.md and docs/terms-of-use.md -> web/privacy, web/terms;
// their French translations docs/*.fr.md -> web/fr/confidentialite, web/fr/conditions.
//
//   node scripts/build-legal.mjs "December 20, 2026"            -> all four pages
//   node scripts/build-legal.mjs "December 20, 2026" --lang fr  -> only the French ones (or en)
//   node scripts/build-legal.mjs "December 20, 2026" --out DIR  -> a preview somewhere else
//
// It stops if a [placeholder] is still in a document (like [state]), so a draft can't go live.
// Notes for Josue written as "[Check ... before publishing.]" are left out of the pages.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { toHtml } from './markdown.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [date, ...flags] = process.argv.slice(2);
const option = (name) => {
  const at = flags.indexOf(name);
  return at >= 0 ? flags[at + 1] : undefined;
};
const when = new Date(`${date} 12:00`);
if (!date || Number.isNaN(when.getTime())) {
  console.error('Give the publishing date, like: node scripts/build-legal.mjs "December 20, 2026"');
  process.exit(1);
}
const out = option('--out') ?? join(root, 'web');
const only = option('--lang');
// The same day written the French way: "20 décembre 2026" (1er for the first).
const frenchDate = when
  .toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  .replace(/^1 /, '1er ');

const SITE = 'https://www.monthfin.com';
const PAGES = [
  {
    lang: 'en',
    doc: 'docs/privacy-policy.md',
    dir: 'privacy',
    other: 'fr/confidentialite',
    title: 'Privacy Policy',
    description: 'What MonthFin collects, why, who sees it, and how to export or delete it.',
  },
  {
    lang: 'en',
    doc: 'docs/terms-of-use.md',
    dir: 'terms',
    other: 'fr/conditions',
    title: 'Terms of Use',
    description: 'The terms for using the MonthFin app and website.',
  },
  {
    lang: 'fr',
    doc: 'docs/privacy-policy.fr.md',
    dir: 'fr/confidentialite',
    other: 'privacy',
    title: 'Politique de confidentialité',
    description:
      'Ce que MonthFin conserve, pourquoi, qui le voit, et comment l’exporter ou le supprimer.',
  },
  {
    lang: 'fr',
    doc: 'docs/terms-of-use.fr.md',
    dir: 'fr/conditions',
    other: 'terms',
    title: 'Conditions d’utilisation',
    description: 'Les conditions d’utilisation de l’application et du site MonthFin.',
  },
];

/** Words around the document, in its language. */
const CHROME = {
  en: {
    home: '/',
    homeLabel: 'MonthFin home',
    footer: (other) =>
      `© MonthFin. MonthFin never connects to your bank. · <a href="/">Home</a> · <a href="/guides">Guides</a> · <a href="/help">Help</a> · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Use</a> · <a href="/${other}" hreflang="fr" lang="fr">Français</a>`,
  },
  fr: {
    home: '/fr',
    homeLabel: 'Accueil MonthFin',
    footer: (other) =>
      `© MonthFin. MonthFin ne se connecte jamais à votre banque. · <a href="/fr">Accueil</a> · <a href="/fr/aide">Aide</a> · <a href="/fr/confidentialite">Confidentialité</a> · <a href="/fr/conditions">Conditions d’utilisation</a> · <a href="/${other}" hreflang="en" lang="en">English</a>`,
  },
};

/** Lists a published page in web/sitemap.xml (once), so search engines find it. */
function addToSitemap(path) {
  const file = join(out, 'sitemap.xml');
  let xml;
  try {
    xml = readFileSync(file, 'utf8');
  } catch {
    return; // A preview folder has no sitemap.
  }
  const loc = `${SITE}/${path}`;
  if (xml.includes(`<loc>${loc}</loc>`)) return;
  const day = new Date().toISOString().slice(0, 10);
  writeFileSync(
    file,
    xml.replace('</urlset>', `  <url><loc>${loc}</loc><lastmod>${day}</lastmod></url>\n</urlset>`),
  );
}

let problems = 0;
for (const page of PAGES) {
  if (only && page.lang !== only) continue;
  const words = CHROME[page.lang];
  const [enPath, frPath] = page.lang === 'en' ? [page.dir, page.other] : [page.other, page.dir];
  const markdown = readFileSync(join(root, page.doc), 'utf8')
    .replace(/\s*\[Check [^\]]*before publishing\.\]/g, '')
    .replace('[date of publishing]', page.lang === 'fr' ? frenchDate : date);
  // Any [word] that isn't a link's text is a placeholder still to fill in.
  const left = [...markdown.matchAll(/\[([^\]]+)\](?!\()/g)].map((m) => m[0]);
  if (left.length > 0) {
    console.error(`${page.doc}: fill in ${[...new Set(left)].join(', ')} first.`);
    problems++;
    continue;
  }
  const html = `<!doctype html>
<html lang="${page.lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>MonthFin ${page.title}</title>
    <meta name="description" content="${page.description}" />
    <link rel="canonical" href="${SITE}/${page.dir}" />
    <link rel="alternate" hreflang="en" href="${SITE}/${enPath}" />
    <link rel="alternate" hreflang="fr" href="${SITE}/${frPath}" />
    <link rel="alternate" hreflang="x-default" href="${SITE}/${enPath}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="MonthFin" />
    <meta property="og:url" content="${SITE}/${page.dir}" />
    <meta property="og:title" content="MonthFin ${page.title}" />
    <meta property="og:description" content="${page.description}" />
    <meta property="og:image" content="${SITE}/og-image.png" />
    <meta property="og:locale" content="${page.lang === 'fr' ? 'fr_FR' : 'en_US'}" />
    <link rel="icon" href="/logo.png" type="image/png" />
    <link rel="stylesheet" href="/legal.css" />
  </head>
  <body>
    <main class="doc">
      <header class="brand">
        <a href="${words.home}" aria-label="${words.homeLabel}"><img src="/logo.png" width="44" height="44" alt="" /></a>
        <div>
          <a class="name" href="${words.home}">MonthFin</a>
          <h1 class="tagline">${page.title}</h1>
        </div>
      </header>
      <div class="bar"></div>
      <article>
${toHtml(markdown).html}
      </article>
      <footer>${words.footer(page.other)}</footer>
    </main>
  </body>
</html>
`;
  mkdirSync(join(out, page.dir), { recursive: true });
  writeFileSync(join(out, page.dir, 'index.html'), html);
  addToSitemap(page.dir);
  console.log(`Wrote ${join(out, page.dir, 'index.html')}`);
}
process.exit(problems ? 1 : 0);
