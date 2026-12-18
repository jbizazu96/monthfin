// The small part of Markdown the legal documents and guides use, turned into HTML.
// Shared by scripts/build-legal.mjs and scripts/build-site.mjs.
//
//   ## Heading           -> <h2 id="heading">   (ids let a guide's "In this guide" list link to it)
//   ### Heading          -> <h3>
//   - item / 1. item     -> lists
//   | a | b |            -> a table
//   > text               -> a tip box
//   **bold**, _italic_, [text](url)

export const escape = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Bold, italics and links inside a line. */
export function inline(text) {
  return escape(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|\W)_(.+?)_(?=\W|$)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => `<a href="${url}">${label}</a>`);
}

/** "Why it works" -> "why-it-works". */
export const slugify = (text) =>
  text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Returns the HTML and the list of ## headings (for a table of contents). */
export function toHtml(markdown) {
  const html = [];
  const headings = [];
  const lines = markdown.split('\n');
  const take = (test) => {
    const items = [];
    let i = 0;
    while (i < lines.length && test(lines[i].trim())) items.push(lines.splice(i, 1)[0].trim());
    return items;
  };
  while (lines.length) {
    const line = lines[0].trim();
    if (!line || line.startsWith('# ')) {
      lines.shift(); // The page header shows the title.
    } else if (line.startsWith('## ')) {
      lines.shift();
      const text = line.slice(3);
      const id = slugify(text);
      headings.push({ id, text });
      html.push(`<h2 id="${id}">${inline(text)}</h2>`);
    } else if (line.startsWith('### ')) {
      lines.shift();
      html.push(`<h3>${inline(line.slice(4))}</h3>`);
    } else if (line.startsWith('- ')) {
      const items = take((l) => l.startsWith('- ')).map((l) => `<li>${inline(l.slice(2))}</li>`);
      html.push(`<ul>${items.join('')}</ul>`);
    } else if (/^\d+\. /.test(line)) {
      const items = take((l) => /^\d+\. /.test(l)).map(
        (l) => `<li>${inline(l.replace(/^\d+\. /, ''))}</li>`,
      );
      html.push(`<ol>${items.join('')}</ol>`);
    } else if (line.startsWith('> ')) {
      const text = take((l) => l.startsWith('> ')).map((l) => l.slice(2));
      html.push(`<aside class="tip"><p>${inline(text.join(' '))}</p></aside>`);
    } else if (line.startsWith('|')) {
      const rows = take((l) => l.startsWith('|'))
        .map((l) =>
          l
            .slice(1, -1)
            .split('|')
            .map((c) => c.trim()),
        )
        .filter((cells) => !cells.every((c) => /^:?-+:?$/.test(c)));
      const [head, ...body] = rows;
      html.push(
        `<div class="table"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
    } else {
      lines.shift();
      html.push(`<p>${inline(line)}</p>`);
    }
  }
  return { html: html.join('\n'), headings };
}
