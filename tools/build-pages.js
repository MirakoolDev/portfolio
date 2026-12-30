#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════
   build-pages.js — static project pages

   A project page is a real HTML file so that link unfurlers (iMessage,
   Discord, Slack, X) get their metadata from one request. The single-page
   site can't do that, which is why these live outside it.

   Adding one:
     1. write pages/<slug>.json  (copy an existing file, it's all optional
        except slug / title / description)
     2. npm run pages

   That writes:
     <slug>/index.html   the page itself
     pages.js            window.PROJECT_PAGES, so the builds/art/… lists
                         on the main site can link to the page
     sitemap.xml         the homepage plus every generated page

   Nothing here is hand-edited. Edit the JSON and run it again.
   ═══════════════════════════════════════════════════════════════════════ */

'use strict';

const fs   = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT      = path.join(__dirname, '..');
const PAGES_DIR = path.join(ROOT, 'pages');
const SITE       = 'https://miracleotugo.art';
const OWNER      = 'Miracle Otugo';
const EMAIL      = 'miracleotugo@gmail.com';

/* Baked into each page at build time so the static HTML gets responsive
   images without the page having to fetch the manifest at runtime. */
let MEDIA = {};
try {
  MEDIA = JSON.parse(fs.readFileSync(path.join(ROOT, 'images', 'manifest.json'), 'utf8'));
} catch (e) {
  console.warn('  ! images/manifest.json not readable — images will use originals');
}

/* ───────────────────────────── helpers ───────────────────────────── */

/** For attributes and anything that must never carry markup. */
const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

/* `lede` and spec values are written by hand in the JSON, so a little inline
   markup (<strong>, <em>, <a>) is allowed through them on purpose. They are
   not user input. Everything else goes through esc(). */
const raw = s => String(s == null ? '' : s);

const isVideo = m => m.type === 'video' || /\.(mp4|webm)$/i.test(m.url || '');

/** Page-relative URL: pages sit one directory deep. */
const rel = url => /^(https?:)?\/\//.test(url) ? url : `../${url.replace(/^\.?\//, '')}`;
const abs = url => /^(https?:)?\/\//.test(url) ? url : `${SITE}/${url.replace(/^\.?\//, '')}`;

/** Intrinsic size, from the spec if given, else the image manifest. */
function sizeOf(m) {
  if (m.w && m.h) return { w: m.w, h: m.h };
  const e = MEDIA[m.url];
  if (e && e.w && e.h) return { w: e.w, h: e.h };
  return null;
}

/** srcset/sizes for a manifest-known image, falling back to the original. */
function imgTag(m, sizes, loading, extra = '') {
  const alt = esc(m.alt || m.caption || '');
  const e   = MEDIA[m.url];
  if (!e || !e.src) {
    return `<img src="${esc(rel(m.url))}" alt="${alt}" loading="${loading}" decoding="async"${extra}>`;
  }
  const widths = Object.keys(e.src).map(Number).sort((a, b) => a - b);
  const srcset = widths.map(w => `${rel(e.src[w])} ${w}w`).join(', ');
  return `<img src="${esc(rel(e.src[widths[0]]))}" srcset="${esc(srcset)}" sizes="${esc(sizes)}"` +
         ` alt="${alt}" loading="${loading}" decoding="async"${extra}>`;
}

/* ───────────────────────────── template ───────────────────────────── */

function render(p) {
  const media    = Array.isArray(p.media) ? p.media : [];
  const hero     = media[0] || null;
  const rest     = media.slice(1);
  const heroSize = hero ? sizeOf(hero) : null;
  // A phone-shot clip gets a narrow column beside the text; anything wider
  // takes the lead and the text becomes the sidebar.
  const portrait = heroSize ? heroSize.h > heroSize.w : true;
  const ratio    = heroSize ? `${heroSize.w} / ${heroSize.h}` : '9 / 16';

  const ogVideo  = media.find(isVideo);
  const ogVidSz  = ogVideo ? sizeOf(ogVideo) : null;
  /* The unfurl still, in order of preference: a purpose-made 1200x630 card,
     the hero's poster frame, the hero itself if it's an image, then any
     image in the gallery. Without one a shared link is a bare text blob. */
  const card = p.card
    || (hero && hero.poster)
    || (hero && !isVideo(hero) ? hero.url : null)
    || (media.find(m => !isVideo(m)) || {}).url
    || null;
  if (!card) console.warn(`  ! ${p.slug}: no card image — shared links will unfurl without a picture`);

  // Declared size first, then the manifest, then the 1200x630 a purpose-made
  // card would be. Getting this wrong makes some unfurlers crop oddly.
  const cardMeta = card ? MEDIA[card] : null;
  const cardW = p.cardWidth  || (cardMeta && cardMeta.w) || 1200;
  const cardH = p.cardHeight || (cardMeta && cardMeta.h) || 630;
  const cardType = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }
    [(card || '').split('.').pop().toLowerCase()] || 'image/jpeg';

  const heroHTML = !hero ? '' : isVideo(hero)
    ? `<video src="${esc(rel(hero.url))}"${hero.poster ? ` poster="${esc(rel(hero.poster))}"` : ''}
                muted loop autoplay playsinline controls preload="metadata"
                aria-label="${esc(p.title)} ${esc(hero.caption || 'recording')}"></video>`
    : imgTag(hero, portrait ? '(max-width: 760px) 92vw, 320px' : '(max-width: 760px) 92vw, 62vw', 'eager');

  const galleryHTML = !rest.length ? '' : `
    <section class="more" aria-label="More from ${esc(p.title)}">
      ${rest.map((m, i) => {
        const s  = sizeOf(m);
        const ar = s ? ` style="aspect-ratio:${s.w} / ${s.h}"` : '';
        const body = isVideo(m)
          ? `<video src="${esc(rel(m.url))}"${m.poster ? ` poster="${esc(rel(m.poster))}"` : ''}
                 muted loop playsinline preload="none" data-inview
                 aria-label="${esc(m.caption || p.title)}"></video>`
          : imgTag(m, '(max-width: 760px) 92vw, 46vw', i < 2 ? 'eager' : 'lazy');
        return `<figure class="more-item"${ar}>${body}` +
               (m.caption ? `<figcaption>${esc(m.caption)}</figcaption>` : '') +
               `</figure>`;
      }).join('\n      ')}
    </section>`;

  const specsHTML = !(p.specs || []).length ? '' : `
            <ul class="specs">
                ${p.specs.map(s => `<li><span>${esc(s.label)}</span>${raw(s.value)}</li>`).join('\n                ')}
            </ul>`;

  const actionsHTML = !(p.actions || []).length ? '' : `
            <div class="actions">
                ${p.actions.map(a => {
          const external = /^(https?:)?\/\//.test(a.href);
          return `<a class="btn${a.style ? ` btn--${a.style}` : ''}" href="${esc(a.href)}"` +
                 (external ? ' target="_blank" rel="noopener"' : '') +
                 `>${esc(a.label)}</a>`;
        }).join('\n                ')}
            </div>`;

  const backLabel = p.backLabel || (p.category ? `More ${p.category}` : 'More work');
  const backHref  = p.category ? `../#${p.category}` : '../';

  const head = [
    `<title>${esc(p.headline || `${p.title} | ${OWNER}`)}</title>`,
    `<meta name="description" content="${esc(p.description)}">`,
    `<meta name="robots" content="index, follow">`,
    `<link rel="canonical" href="${SITE}/${p.slug}/">`,
    ``,
    `    <!-- Social preview: the card carries the still; og:video lets players that`,
    `         support it (iMessage, Discord, Telegram, Facebook) play it inline. -->`,
    `<meta property="og:site_name" content="${esc(OWNER)}">`,
    `<meta property="og:title" content="${esc(p.ogTitle || p.title)}">`,
    `<meta property="og:description" content="${esc(p.ogDescription || p.description)}">`,
    `<meta property="og:url" content="${SITE}/${p.slug}/">`,
    `<meta property="og:type" content="${p.ogType || (ogVideo ? 'video.other' : 'article')}">`,
    ...(card ? [
      `<meta property="og:image" content="${esc(abs(card))}">`,
      // Some older crawlers only look at secure_url, and a couple want the
      // mime type spelled out before they'll fetch the file at all.
      `<meta property="og:image:secure_url" content="${esc(abs(card))}">`,
      `<meta property="og:image:type" content="${cardType}">`,
      `<meta property="og:image:width" content="${cardW}">`,
      `<meta property="og:image:height" content="${cardH}">`,
      `<meta property="og:image:alt" content="${esc(p.cardAlt || p.ogDescription || p.description)}">`
    ] : []),
    ...(ogVideo ? [
      `<meta property="og:video" content="${esc(abs(ogVideo.url))}">`,
      `<meta property="og:video:secure_url" content="${esc(abs(ogVideo.url))}">`,
      `<meta property="og:video:type" content="video/mp4">`,
      ...(ogVidSz ? [
        `<meta property="og:video:width" content="${ogVidSz.w}">`,
        `<meta property="og:video:height" content="${ogVidSz.h}">`
      ] : [])
    ] : []),
    ``,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(p.ogTitle || p.title)}">`,
    `<meta name="twitter:description" content="${esc(p.ogDescription || p.description)}">`,
    ...(card ? [`<meta name="twitter:image" content="${esc(abs(card))}">`] : [])
  ].map(l => (l.startsWith('    ') || l === '' ? l : '    ' + l)).join('\n');

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
${head}

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="">
    <link href="https://fonts.googleapis.com/css2?family=Jost:ital,wght@0,100..900;1,100..900&amp;display=swap"
        rel="stylesheet">
    <link rel="icon" href="../images/favicon.webp">
    <link rel="stylesheet" href="../project-page.css?v=${p._v}">
</head>

<body class="${portrait ? 'hero-portrait' : 'hero-wide'}"${p.accent
    ? ` style="--btn-accent:${esc(p.accent)};--btn-accent-hover:${esc(p.accentHover || p.accent)}"`
    : ''}>
    <header class="bar">
        <a class="bar-home" href="../">${esc(OWNER)}</a>
        <a class="bar-back" href="${esc(backHref)}">${esc(backLabel)}</a>
    </header>

    <main class="wrap">
        ${hero ? `<div class="player" style="aspect-ratio:${ratio}">
            ${heroHTML}
        </div>` : ''}

        <div class="copy">
            ${p.eyebrow ? `<p class="eyebrow">${esc(p.eyebrow)}</p>` : ''}
            <h1>${esc(p.title)}</h1>
${p.lede ? `
            <p class="lede">${raw(p.lede)}</p>` : ''}${specsHTML}${actionsHTML}
        </div>
    </main>
${galleryHTML}
    <footer>
        <a href="../">${esc(OWNER)}</a>
        <a href="${esc(backHref)}">${esc(backLabel)}</a>
        <a href="mailto:${esc(EMAIL)}">${esc(EMAIL)}</a>
    </footer>
${rest.some(isVideo) ? `
    <script>
        /* Gallery clips are preload="none" and only start once they're on
           screen, so a long page costs nothing until you scroll to it. */
        (function () {
            var vids = document.querySelectorAll('video[data-inview]');
            if (!vids.length) return;
            if (!('IntersectionObserver' in window)) {
                vids.forEach(function (v) { v.play().catch(function () { }); });
                return;
            }
            var io = new IntersectionObserver(function (es) {
                es.forEach(function (e) {
                    if (e.isIntersecting) { e.target.play().catch(function () { }); }
                    else { e.target.pause(); }
                });
            }, { threshold: 0.25 });
            vids.forEach(function (v) { io.observe(v); });
        })();
    </script>` : ''}
</body>

</html>
`;
}

/* ───────────────────────────── build ───────────────────────────── */

function main() {
  if (!fs.existsSync(PAGES_DIR)) {
    console.error(`No pages/ directory at ${PAGES_DIR}`);
    process.exit(1);
  }

  const specs = fs.readdirSync(PAGES_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => {
      const spec = JSON.parse(fs.readFileSync(path.join(PAGES_DIR, f), 'utf8'));
      spec.slug = spec.slug || path.basename(f, '.json');
      return spec;
    })
    .sort((a, b) => (a.order || 0) - (b.order || 0) || a.slug.localeCompare(b.slug));

  if (!specs.length) {
    console.error('pages/ has no .json specs');
    process.exit(1);
  }

  /* The stylesheet's own fingerprint, not a timestamp — a rebuild that
     changes nothing leaves every page byte-identical, so the diff only ever
     shows what actually moved. */
  const v = crypto.createHash('sha1')
    .update(fs.readFileSync(path.join(ROOT, 'project-page.css')))
    .digest('hex').slice(0, 10);

  specs.forEach(spec => {
    spec._v = v;
    const dir = path.join(ROOT, spec.slug);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), render(spec));
    console.log(`  ✓ ${spec.slug}/index.html`);
  });

  /* The main site reads this to turn a project card into a link to its page.
     Keyed by the project's id in data.js — projectId when the ids differ. */
  const map = {};
  specs.forEach(s => {
    map[s.projectId || s.slug] = { url: `${s.slug}/`, title: s.title };
  });
  fs.writeFileSync(
    path.join(ROOT, 'pages.js'),
    '/* Generated by tools/build-pages.js — do not edit by hand. */\n' +
    `window.PROJECT_PAGES = ${JSON.stringify(map, null, 2)};\n`
  );
  console.log(`  ✓ pages.js (${Object.keys(map).length} ${Object.keys(map).length === 1 ? 'page' : 'pages'})`);

  const urls = [`  <url>\n    <loc>${SITE}/</loc>\n    <priority>1.0</priority>\n  </url>`]
    .concat(specs.map(s =>
      `  <url>\n    <loc>${SITE}/${s.slug}/</loc>\n    <priority>${s.priority || 0.6}</priority>\n  </url>`));
  fs.writeFileSync(
    path.join(ROOT, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
  );
  console.log('  ✓ sitemap.xml');
  console.log(`\n  project-page.css?v=${v}`);
}

main();
