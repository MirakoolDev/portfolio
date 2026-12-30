# Project pages

Each `.json` file here becomes a standalone page at `miracleotugo.art/<slug>/` —
its own URL, its own link preview, as many videos and stills as you want.

The main site can't do this on its own: it's one HTML file with hash routing, so
every project would share the same `<title>` and the same preview image. Link
unfurlers (iMessage, Discord, Slack, X, WhatsApp) read the raw HTML of one
request and never run the JavaScript, which is why these pages are real files.

## Adding one

1. Copy `sleighray.json` to `<slug>.json` and edit it.
2. `npm run pages`
3. Commit. Netlify serves `/<slug>/` from `<slug>/index.html`.

That one command writes:

| file | what it's for |
| --- | --- |
| `<slug>/index.html` | the page |
| `pages.js` | tells the main site which projects have a page, so the card links to it |
| `sitemap.xml` | the homepage plus every page here |

Never hand-edit those three — they get overwritten. Edit the JSON and run it
again.

## Fields

Only `slug`, `title` and `description` are required. The slug defaults to the
filename.

| field | notes |
| --- | --- |
| `slug` | the URL: `/<slug>/` |
| `projectId` | the project's `id` in `data.js`. Set it so the card in Builds/Art/… links here. Leave it out if the project isn't listed on the main site. |
| `category` | `builds`, `art`, `design`… — drives the "More builds" link back |
| `title` | the `<h1>` |
| `eyebrow` | small line above the title |
| `headline` | browser tab title. Defaults to `<title> \| Miracle Otugo` |
| `ogTitle` / `ogDescription` | what shows in a shared link, if different from the page's own |
| `description` | meta description, and the fallback for `ogDescription` |
| `lede` | the opening paragraph. Inline `<strong>` / `<em>` / `<a>` are allowed |
| `specs` | `[{ label, value }]` — the small two-column table. `value` allows inline HTML |
| `actions` | `[{ label, href, style }]`. `style` is `primary` (filled, the accent colour), `web` (bright outline) or left out (plain outline) |
| `accent` / `accentHover` | the primary button's colour, when the project has one of its own |
| `card` | the 1200×630 still for link previews. Falls back to the hero's poster, then the hero, then the first gallery image |
| `cardAlt` | alt text on the preview image. Defaults to `ogDescription` |
| `ogType` | defaults to `video.other` when the page has a video, else `article`. Set it to `website` if a client is showing the video instead of the card image — see below |
| `media` | see below. The first entry is the hero |
| `order` | sort order in the sitemap |
| `priority` | sitemap priority, default 0.6 |

### media

```json
{ "type": "video", "url": "images/clip.mp4", "poster": "images/still.jpg",
  "w": 720, "h": 1280, "caption": "gameplay" }
```

- The **first** entry is the hero. Everything after it becomes a gallery below.
- A **portrait** hero gets a narrow column with the writing beside it; anything
  wider leads and the writing becomes the sidebar. That's decided from `w`/`h`.
- Videos need `w` and `h` in the JSON — there's no ffprobe in this project.
  Images are measured from `images/manifest.json`.
- Gallery images get responsive `srcset` baked in at build time (run
  `npm run images` first if you've added new ones).
- Gallery videos don't download until you scroll to them.
- The first video on the page is used for `og:video`, so it plays inline in
  iMessage, Discord, Telegram and Facebook. X and LinkedIn show the `card`
  image instead — a player card there needs a domain whitelist Twitter stopped
  granting.

### When the preview image doesn't show

The trade-off lives in `og:type`. A page with a video gets `video.other`, which
is what makes the clip play inline — but some clients read that as "this is a
video, not a picture" and skip the card image. Setting `"ogType": "website"`
gives up Facebook's inline player and makes the image show everywhere.

Before changing anything, check it isn't just a cache. Every platform stores a
scrape for days and won't re-read the page on its own:

- Facebook / WhatsApp — Sharing Debugger, "Scrape Again"
- LinkedIn — Post Inspector
- X — no public tool any more; it clears itself after about a week
- Slack, Discord — re-posting the link usually re-fetches

Appending `?v=2` to the URL forces a fresh scrape anywhere, which is the
quickest way to tell a caching problem from a markup one.

## The look

All of these pages share `../project-page.css`. Change that file and every page
changes; `npm run pages` bumps the cache-busting stamp. The styles are
deliberately separate from `styles.css`, which is built around the single-page
router and would drag the whole site onto a page that has to stand alone.
