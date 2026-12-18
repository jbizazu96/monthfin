// Builds the public Privacy Policy and Terms of Use pages (web/privacy, web/terms) from
// docs/privacy-policy.md and docs/terms-of-use.md, so the docs stay the one place to edit them.
//
//   node scripts/build-legal.mjs "December 20, 2026"            -> web/privacy, web/terms
//   node scripts/build-legal.mjs "December 20, 2026" --out DIR  -> a preview somewhere else
//
// It stops if a [placeholder] is still in a document (like [state]), so a draft can't go live.
// Notes for Josue written as "[Check ... before publishing.]" are left out of the pages.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [date, flag, outArg] = process.argv.slice(2);
if (!date) {
  console.error('Give the publishing date, like: node scripts/build-legal.mjs "December 20, 2026"');
  process.exit(1);
}
const out = flag === '--out' && outArg ? outArg : join(root, 'web');

const SITE = 'https://www.monthfin.com';
const PAGES = [
  {
    doc: 'docs/privacy-policy.md',
    dir: 'privacy',
    title: 'Privacy Policy',
    description: 'What MonthFin collects, why, who sees it, and how to export or delete it.',
  },
  {
    doc: 'docs/terms-of-use.md',
    dir: 'terms',
    title: 'Terms of Use',
    description: 'The terms for using the MonthFin app and website.',
  },
];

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

const escape = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Bold, italics and links inside a line. */
function inline(text) {
  return escape(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|\W)_(.+?)_(?=\W|$)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => `<a href="${url}">${label}</a>`);
}

/** The small part of Markdown these documents use: headings, paragraphs, lists, one table. */
function toHtml(markdown) {
  const html = [];
  const lines = markdown.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.startsWith('# ')) continue; // The page header shows the title.
    if (line.startsWith('## ')) {
      html.push(`<h2>${inline(line.slice(3))}</h2>`);
    } else if (line.startsWith('- ')) {
      const items = [];
      while (i < lines.length && lines[i].trim().startsWith('- ')) {
        items.push(`<li>${inline(lines[i].trim().slice(2))}</li>`);
        i++;
      }
      i--;
      html.push(`<ul>${items.join('')}</ul>`);
    } else if (line.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const cells = lines[i]
          .trim()
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim());
        if (!cells.every((c) => /^-+$/.test(c))) rows.push(cells);
        i++;
      }
      i--;
      const [head, ...body] = rows;
      html.push(
        `<div class="table"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
    } else {
      html.push(`<p>${inline(line)}</p>`);
    }
  }
  return html.join('\n');
}

let problems = 0;
for (const page of PAGES) {
  const markdown = readFileSync(join(root, page.doc), 'utf8')
    .replace(/\s*\[Check [^\]]*before publishing\.\]/g, '')
    .replace('[date of publishing]', date);
  // Any [word] that isn't a link's text is a placeholder still to fill in.
  const left = [...markdown.matchAll(/\[([^\]]+)\](?!\()/g)].map((m) => m[0]);
  if (left.length > 0) {
    console.error(`${page.doc}: fill in ${[...new Set(left)].join(', ')} first.`);
    problems++;
    continue;
  }
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>MonthFin ${page.title}</title>
    <meta name="description" content="${page.description}" />
    <link rel="canonical" href="${SITE}/${page.dir}" />
    <link rel="icon" href="/logo.png" type="image/png" />
    <link rel="stylesheet" href="/legal.css" />
  </head>
  <body>
    <main class="doc">
      <header class="brand">
        <img src="/logo.png" width="44" height="44" alt="" />
        <div>
          <div class="name">MonthFin</div>
          <div class="tagline">${page.title}</div>
        </div>
      </header>
      <div class="bar"></div>
      <article>
${toHtml(markdown)}
      </article>
      <footer>© MonthFin. MonthFin never connects to your bank. · <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Use</a></footer>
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
