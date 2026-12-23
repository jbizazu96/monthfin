// Builds the website's guides from docs/guides/*.md and keeps the rest of the site in step:
//
//   node scripts/build-site.mjs
//
// - web/guides/<slug>.html   one page per guide (served at /guides/<slug>)
// - web/guides/index.html    the Guides page, grouped by topic (served at /guides)
// - web/index.html           the "Guides" cards on Home, between the guides:start/end markers
// - web/sitemap.xml          every public page, so Google and Bing find new guides
//
// A guide is Markdown (see scripts/markdown.mjs) with a header like:
//
//   ---
//   title: How to Budget as a Couple
//   description: One or two sentences for Google (about 150 characters).
//   card: Short title for cards
//   topic: Couples and families
//   home: yes                      (optional: one of the cards on Home)
//   related: family-budget, monthly-budget-check-in
//   order: 2                       (optional: place within its topic on the Guides page)
//   updated: 2026-12-18
//   ---
//
// The site header and footer are copied from web/index.html, so edit them there.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { escape, toHtml } from './markdown.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(root, 'web');
const SITE = 'https://www.monthfin.com';
/** The order of the groups on the Guides page. */
const TOPICS = [
  'Budgeting basics',
  'Couples and families',
  'Debt',
  'Saving',
  'Paychecks and income',
];

const icon = (paths) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
const BOOK = icon(
  '<path d="M12 5v16"/><path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z"/>',
);
const ARROW = icon('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>');

// ---------------------------------------------------------------- read the guides

function readGuide(file) {
  const text = readFileSync(join(root, 'docs/guides', file), 'utf8');
  const match = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) throw new Error(`${file}: missing the --- header`);
  const meta = Object.fromEntries(
    match[1].split('\n').map((line) => {
      const at = line.indexOf(':');
      return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
    }),
  );
  for (const key of ['title', 'description', 'card', 'topic', 'updated']) {
    if (!meta[key]) throw new Error(`${file}: "${key}" is missing`);
  }
  if (!TOPICS.includes(meta.topic)) throw new Error(`${file}: topic must be one of ${TOPICS}`);
  const words = match[2].split(/\s+/).length;
  return {
    ...meta,
    slug: file.replace(/\.md$/, ''),
    body: match[2],
    minutes: Math.max(3, Math.round(words / 220)),
    related: (meta.related ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };
}

// Within a topic, guides follow their "order" (reading order), then the file name.
const guides = readdirSync(join(root, 'docs/guides'))
  .filter((f) => f.endsWith('.md'))
  .sort()
  .map(readGuide)
  .sort(
    (a, b) =>
      TOPICS.indexOf(a.topic) - TOPICS.indexOf(b.topic) ||
      Number(a.order ?? 50) - Number(b.order ?? 50),
  );
const bySlug = Object.fromEntries(guides.map((g) => [g.slug, g]));
for (const g of guides) {
  for (const r of g.related) if (!bySlug[r]) throw new Error(`${g.slug}: related "${r}" not found`);
}

// ---------------------------------------------------------------- Coach's list of guides

// Coach may link one guide under an answer (functions/src/coach.ts): it gets this list, made
// from the same files, so a new or renamed guide reaches Coach with the next build and deploy.
writeFileSync(
  join(root, 'functions/src/guides.gen.ts'),
  `// Made by scripts/build-site.mjs from docs/guides. Don't edit: run node scripts/build-site.mjs.

/** The website's guides, for Coach's links (https://www.monthfin.com/guides/<slug>). */
export const GUIDES: readonly { slug: string; card: string; description: string }[] = ${JSON.stringify(
    guides.map((g) => ({ slug: g.slug, card: g.card, description: g.description })),
    null,
    2,
  )};
`,
);

// ---------------------------------------------------------------- page parts

const home = readFileSync(join(web, 'index.html'), 'utf8');
const header = home.slice(home.indexOf('<a class="skip"'), home.indexOf('</header>') + 9);
const footer = home.slice(home.indexOf('<footer'), home.indexOf('</footer>') + 9);
// Marks "Guides" as the current page in the top menu.
const guidesHeader = header.replace(
  '<a href="/guides">Guides</a>',
  '<a href="/guides" aria-current="page">Guides</a>',
);

const longDate = (day) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

function page({ path, title, description, ld, main }) {
  const url = `${SITE}${path}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}" />
<link rel="canonical" href="${url}" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="MonthFin" />
<meta property="og:url" content="${url}" />
<meta property="og:title" content="${escape(title)}" />
<meta property="og:description" content="${escape(description)}" />
<meta property="og:image" content="${SITE}/og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="theme-color" content="#1F5F4A" />
<link rel="icon" href="/logo.png" type="image/png" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="manifest" href="/site.webmanifest" />
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<link rel="stylesheet" href="/site.css" />
<script src="/menu.js" defer></script>
</head>
<body>
${guidesHeader}
<main id="main">
${main}
</main>
${footer}
</body>
</html>
`;
}

const card = (g) => `<a class="guide-card" href="/guides/${g.slug}">
  <span class="kind">${escape(g.topic)}</span>
  <h3>${escape(g.card)}</h3>
  <p>${escape(g.description)}</p>
</a>`;

const crumbsLd = (items) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name,
    item: `${SITE}${path}`,
  })),
});

// ---------------------------------------------------------------- one page per guide

mkdirSync(join(web, 'guides'), { recursive: true });
for (const g of guides) {
  const { html, headings } = toHtml(g.body);
  const related = (
    g.related.length
      ? g.related.map((s) => bySlug[s])
      : guides.filter((o) => o.topic === g.topic && o !== g)
  ).slice(0, 3);
  const toc =
    headings.length >= 3
      ? `<nav class="toc" aria-label="In this guide"><h2>In this guide</h2><ol>${headings
          .map((h) => `<li><a href="#${h.id}">${escape(h.text)}</a></li>`)
          .join('')}</ol></nav>`
      : '';
  const main = `<section class="page-head">
  <div class="wrap prose">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/guides">Guides</a> / ${escape(g.topic)}</nav>
    <p class="eyebrow">${BOOK} ${escape(g.topic)}</p>
    <h1>${escape(g.title)}</h1>
    <p class="lead">${escape(g.description)}</p>
    <p class="guide-meta">Updated ${longDate(g.updated)} · ${g.minutes} min read</p>
  </div>
</section>
<section class="white">
  <div class="wrap">
    <article class="article">
${toc}
${html}
      <div class="guide-cta">
        <h2>Do this with MonthFin</h2>
        <p>The budget app for singles, couples and families. You log every dollar, MonthFin does the math. No bank link, on purpose.</p>
        <a class="button harvest" href="/#get">Get MonthFin ${ARROW}</a>
      </div>
      <p class="disclaimer">This guide is general information, not financial, tax or legal advice. Your situation is your own: for big decisions, talk with a qualified professional.</p>
    </article>
  </div>
</section>
${
  related.length
    ? `<section>
  <div class="wrap">
    <h2>Keep reading</h2>
    <div class="guide-cards">
${related.map(card).join('\n')}
    </div>
  </div>
</section>`
    : ''
}`;
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: g.title,
        description: g.description,
        datePublished: g.published ?? g.updated,
        dateModified: g.updated,
        mainEntityOfPage: `${SITE}/guides/${g.slug}`,
        image: `${SITE}/og-image.png`,
        inLanguage: 'en-US',
        author: { '@type': 'Organization', name: 'MonthFin', url: `${SITE}/` },
        publisher: {
          '@type': 'Organization',
          name: 'MonthFin',
          logo: { '@type': 'ImageObject', url: `${SITE}/icon-512.png` },
        },
      },
      crumbsLd([
        ['Home', '/'],
        ['Guides', '/guides'],
        [g.card, `/guides/${g.slug}`],
      ]),
    ],
  };
  writeFileSync(
    join(web, 'guides', `${g.slug}.html`),
    page({
      path: `/guides/${g.slug}`,
      // Search results cut titles at about 60 characters: add the brand only when it fits.
      title: g.title.length <= 48 ? `${g.title} | MonthFin` : g.title,
      description: g.description,
      ld,
      main,
    }),
  );
}

// ---------------------------------------------------------------- the Guides page

const groups = TOPICS.map((topic) => [topic, guides.filter((g) => g.topic === topic)]).filter(
  ([, list]) => list.length,
);
writeFileSync(
  join(web, 'guides', 'index.html'),
  page({
    path: '/guides',
    title: 'Money Guides: Budgeting, Debt and Saving | MonthFin',
    description:
      'Plain-language guides to budgeting, paying off debt and saving, for singles, couples and families. No jargon, no guilt.',
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          name: 'MonthFin guides',
          url: `${SITE}/guides`,
          hasPart: guides.map((g) => ({
            '@type': 'Article',
            headline: g.title,
            url: `${SITE}/guides/${g.slug}`,
          })),
        },
        crumbsLd([
          ['Home', '/'],
          ['Guides', '/guides'],
        ]),
      ],
    },
    main: `<section class="page-head">
  <div class="wrap prose">
    <p class="eyebrow">${BOOK} Guides</p>
    <h1>Money guides, in plain words</h1>
    <p class="lead">How to budget, pay off debt and save, for one person, two, or the whole family. Real examples, no jargon, no guilt.</p>
  </div>
</section>
<section class="white">
  <div class="wrap">
${groups
  .map(
    ([topic, list]) => `    <div class="guide-group">
      <h2>${escape(topic)}</h2>
      <div class="guide-cards">
${list.map(card).join('\n')}
      </div>
    </div>`,
  )
  .join('\n')}
  </div>
</section>`,
  }),
);

// ---------------------------------------------------------------- the cards on Home

const START = '<!-- guides:start (written by scripts/build-site.mjs) -->';
const END = '<!-- guides:end -->';
const picks = guides.filter((g) => g.home === 'yes').slice(0, 6);
const homeCards = `${START}
<section>
  <div class="wrap">
    <div class="section-head">
      <p class="eyebrow">${BOOK} Guides</p>
      <h2>Learn the habits behind the numbers.</h2>
      <p class="lead">Plain-language guides to budgeting, debt and saving, with real examples.</p>
    </div>
    <div class="guide-cards">
${picks.map(card).join('\n')}
    </div>
    <p class="center fineprint"><a href="/guides">See all ${guides.length} guides</a></p>
  </div>
</section>
${END}`;
if (!home.includes(START) || !home.includes(END))
  throw new Error('web/index.html: guides markers missing');
writeFileSync(
  join(web, 'index.html'),
  home.slice(0, home.indexOf(START)) + homeCards + home.slice(home.indexOf(END) + END.length),
);

// ---------------------------------------------------------------- sitemap

const today = new Date().toISOString().slice(0, 10);
const oldSitemap = existsSync(join(web, 'sitemap.xml'))
  ? readFileSync(join(web, 'sitemap.xml'), 'utf8')
  : '';
const lastmodOf = (loc) =>
  oldSitemap.match(
    new RegExp(
      `<loc>${loc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc><lastmod>([^<]+)</lastmod>`,
    ),
  )?.[1] ?? today;
const pages = [
  ['/', null],
  ['/about', null],
  ['/help', null],
  [
    '/guides',
    guides
      .map((g) => g.updated)
      .sort()
      .at(-1),
  ],
  ...guides.map((g) => [`/guides/${g.slug}`, g.updated]),
  ...['privacy', 'terms', 'fr/confidentialite', 'fr/conditions']
    .filter((dir) => existsSync(join(web, dir, 'index.html')))
    .map((dir) => [`/${dir}`, null]),
];
writeFileSync(
  join(web, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
  .map(
    ([path, day]) =>
      `  <url><loc>${SITE}${path}</loc><lastmod>${day ?? lastmodOf(`${SITE}${path}`)}</lastmod></url>`,
  )
  .join('\n')}
</urlset>
`,
);

console.log(
  `Built ${guides.length} guides, the Guides page, Home's cards, the sitemap (${pages.length} pages) and Coach's guide list.`,
);
