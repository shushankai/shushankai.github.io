# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
npm install          # Install dependencies
npm run dev          # Pre-build scripts, then Vite dev server
npm run build        # Production build → dist/
npm run preview      # Serve the production build locally
npm run lint         # ESLint — src/ only (see caveat below)
npm run format       # Prettier — src/ only
```

There is **no test suite** and no test runner configured. CI quality gates are `npm audit`
(non-blocking), `npm run lint`, a successful build, and a `dist/index.html` existence check.

`npm run lint` only covers `src/`. The inline `<script type="module">` blocks in
`blog/index.html`, `blog/post.html`, `projects/index.html`, and `tutorials/index.html`
hold real application logic and are **never linted or formatted** — review those by hand.

## Content Build Pipeline

`predev`/`prebuild` run three generators before Vite starts. All three write into `public/`,
so Vite serves them at the site root and copies them into `dist/` verbatim.

| Script | Reads | Writes |
|---|---|---|
| `src/js/build-notebooks.js` | `tutorials/notebooks/*.ipynb` | `public/tutorials/_notebooks.json`, `public/tutorials/_rendered/<slug>.json` |
| `src/js/build-blog.js` | `blog/posts/*.html` (frontmatter + HTML fragment) | `public/blog/_posts.json`, `public/blog/_rendered/<slug>.json` |
| `src/js/build-sitemap.js` | the two index JSONs above | `public/sitemap.xml` |

Client code fetches these by absolute path (`/blog/_posts.json`, `/tutorials/_rendered/<slug>.json`),
which is why the outputs must land in `public/` and not next to the HTML.

All three outputs (`public/blog/*`, `public/tutorials/*`, `public/sitemap.xml`) are
gitignored and rebuilt on every `dev`/`build`. The blog used to be pulled from Substack
RSS with committed fallback JSON; since September 2026 posts live in the repo and the
build is fully offline.

### Writing a blog post

Create `blog/posts/<slug>.html` (the file name is the slug, `[a-z0-9-]` only):

```html
---
title: Post title
description: One-line summary, plain text
date: 2026-01-31
tags: DevOps, Kubernetes
coverImage: /blog/covers/optional.png
draft: true          # optional; omit to publish
---
<p>The post body is an HTML fragment…</p>
<pre><code class="language-bash">kubectl get pods</code></pre>
```

The build gives every h2/h3 a stable id plus a hidden anchor link (the TOC reads those
ids), wraps each `<pre>` in a `.code-block` with a copy button, syntax-highlights any
`<code class="language-…">` that highlight.js knows, computes `readTime`, and sanitizes
the result with DOMPurify (inline `<svg>` survives sanitizing). The home page's "Latest
Articles" cards are still hand-authored and do not update.

### Diagrams in posts

Posts carry real diagrams, not ASCII art. Two kinds:

- **Inline SVG figures** — `<figure class="diagram">` + `<svg>` + `<figcaption>`, drawn to
  the blog skin (Inter / JetBrains Mono, #111 ink, one blue accent, hairline rules) by
  the generator in `tools/blog-diagrams/` (`svgkit.py` enforces the diagram-design
  rules: 4px grid, rounded orthogonal connectors, masked arrow labels, per-diagram id
  prefixes, `<title>`/`<desc>`). `python3 tools/blog-diagrams/eda_diagrams.py out/` and
  `pg_diagrams.py` write one HTML per diagram; the `<svg>` is then pasted into the post
  source by hand (or with a small script). Inline, because an `<img src="…svg">` cannot
  use the page's web fonts. Presentation attributes only, no `<style>`.
- **Interactive Archify viewers** — `public/blog/diagrams/<name>.html`, generated with the
  Archify skill from JSON specs, linked from the figcaption of the matching static figure
  ("Open the interactive version"). Two exist: `pg-cluster` and `eda-topologies`. They
  are standalone pages with their own inline scripts; they do not load site CSS.
- Comparisons, checklists and outlines that used to be ASCII boxes are HTML: `.compare`
  (two `.compare-col`, `data-verdict="yes|no"`), `.checklist`, `.tree`, plain `<table>`.
  Styles live at the end of `blog.css`.
- The diagram-design skin for this project is the `sushi-lab-editorial` profile
  (`.diagram-design` marker at the repo root → `~/.diagram-design/profiles/`).

The ignore globs in `eslint.config.js` (`blog/_rendered/`, `tutorials/_rendered/`) point at
the pre-`public/` layout and no longer match anything; they are harmless because lint is
scoped to `src/`.

Deploys run on push to `main` via `.github/workflows/deploy.yml` → GitHub Pages.

## Architecture

**No frameworks.** Hand-written HTML + vanilla CSS + vanilla JS, bundled by Vite.

### Multi-Page Setup

Seven HTML entry points are declared in `vite.config.js`; Vite code-splits per entry and
isolates Three.js into its own chunk via `manualChunks`.

| Entry | Page |
|-------|------|
| `index.html` | Home |
| `about/index.html` | About |
| `blog/index.html` | Blog listing — editorial feed (Cloudflare-style) |
| `blog/post.html` | Blog post — editorial two-column article |
| `projects/index.html` | Projects listing — the same feed, fed by `public/projects.json` |
| `tutorials/index.html` | Tutorials listing — the same feed, filtered by difficulty |
| `tutorials/view.html` | Jupyter notebook viewer — the post shell, filled by `notebook-renderer.js` |

Every page loads the same six stylesheets in fixed order (`variables`, `reset`, `base`,
`components`, `animations`, `editorial`); the home and about pages add `home.css` /
`about.css`. Every page loads `/src/js/main.js`; the home page adds `home-feed.js`,
the notebook viewer `notebook-renderer.js`, and the three listings plus the blog post carry
an inline module. Since September 2026 **every page is an editorial surface**: the body
below the header (below the Wanderer collage on the home page) is wrapped in
`.editorial > .editorial-frame`.

### Duplicated Markup — the main maintenance hazard

The `<head>` block, the `.site-header`, and the footer are **copy-pasted into all seven
HTML files**. There is no templating step, so any change to the header links, footer
columns, CSP, or shared meta tags must be applied seven times; a partial application is
the most common way this site breaks.

### Site header

`components.css` → `SITE HEADER`. One 60px bar (`--header-height`, 52px below 768px):
`sushi.lab` wordmark left, Blog / Tutorials / Projects / About plus the theme toggle
(`.site-header-theme`, moon in light / sun in dark) right, in the footer's
Space Mono uppercase label grammar, a hairline underline that grows in on hover and stays
on the current page (`aria-current="page"`, set statically per file). It is
`position: sticky`, so it takes its own space and nothing needs `padding-top`; the only
offsets that reference `--header-height` are the sticky outline top and the heading
`scroll-margin-top` in `editorial.css`.

- **Home** carries `data-overlay`: the bar is `position: fixed` and transparent over the
  Wanderer collage (ink type, the sky is pale), and `initHeaderScroll()` adds `.is-solid`
  once the `.hero` has scrolled out from under it.
- **Every other page** places the header above the frame as a full-width solid strip
  with the standard hairline (no dotted grid beside it), its inner row aligned to the
  frame's 1440px width and 64px gutter; inactive labels use `--editorial-muted`.
- `initHeaderScroll()` (`scroll-effects.js`) toggles `.is-hidden` while scrolling down past
  `HEADER_HIDE_THRESHOLD` and removes it on any upward scroll; `:focus-within` overrides
  the hidden state for keyboard users. No hamburger: at 480px the four labels drop to 10px
  and still fit beside the wordmark.
- The previous header (logo image, GitHub link, hamburger overlay, `navigation.js`) was
  removed in August 2026 and its CSS deleted when this one was built; the footer's Navigate
  column stays complete as the secondary route.

### CSS Cascade Order

1. **`variables.css`** — every design token. Also **redefines the spacing scale inside
   `@media` blocks** at 1200/768/480px, so responsive rhythm is token-driven; do not add
   per-page spacing media queries when shrinking a token would do. `DESIGN_RULES.md` is
   the full token reference.
2. **`reset.css`** — box-sizing, margin resets, `html { overflow-x: hidden }`
3. **`base.css`** — global type, `.container`, `.section`, utilities, `body { overflow-x: clip }`
4. **`components.css`** — site header, footer, custom cursor, `:focus-visible`. Nothing else:
   the old buttons, cards, tags, blobs, search box, sidebar cards and listing chrome were
   deleted with the surfaces that used them.
5. **`animations.css`** — `[data-animate]` reveals, stagger delays, `prefers-reduced-motion`
6. **`editorial.css`** (the largest file) — the whole visual world: frame and rules,
   masthead + controls, feed cards/rows, crumbs, post grid, hero, article body, light code
   blocks with the light/dark syntax palettes, tables, post end, section rows, quote, CTA,
   notebook cells, diagrams/comparisons/checklists, and one `RESPONSIVE: EDITORIAL` block.
   Add new components here, scoped to their own class, not to a page.
7. **Page CSS** — `home.css` (collage hero only) and `about.css` (career arc, stack marquee,
   philosophy grid). Responsive overrides live at the bottom of each file.

### JS Module Wiring

`src/js/main.js` statically imports Lucide, `scroll-effects.js`, `footer-watermark.js`,
and `wanderer-parallax.js`. It owns icon init, the theme toggle, the header scroll states,
and the delegated code-copy handler (`[data-action="copy-code"]`; the button's
`data-copied-html` is what it shows for two seconds), and registers global
`error`/`unhandledrejection` handlers. It lazy-imports `dna-helix.js` when `#dna-canvas`
exists (about page); the import fails soft and hides the canvas without WebGL.

| Module | Exports | Notes |
|--------|---------|-------|
| `scroll-effects.js` | `initScrollAnimations()`, `initReadingProgress()`, `initTocHighlight()`, `initSmoothScroll()`, `initHeaderScroll()`, `markScriptedScroll()` | IntersectionObserver with fallback. Constants: `HEADER_HIDE_THRESHOLD`, `SCROLL_OFFSET`, `TOC_ACTIVE_OFFSET`, `SCRIPTED_SCROLL_GRACE` |
| `feed.js` | `initFeed()`, `postCard()`, `tutorialCard()`, `projectCard()`, `rows()`, `esc()`, `formatDate()` | The one listing controller and the three card builders. `initFeed({ source, card, filter, searchFields, lead })` renders into the fixed ids the listing pages share (`#feed`, `#feed-lead`, `#feed-grid`, `#feed-more`, `#feed-tags`, `#blog-search`, `#blog-empty`); `filter.field` is the item field the pills filter on and `?<param>=` preselects one. `PAGE_SIZE = 6` |
| `home-feed.js` | — (self-executing) | Fills `#home-posts`, `#home-tutorials`, `#home-projects` with the two newest items of each JSON source via `rows()`; hides the section when a source is empty or fails |
| `dna-helix.js` | `initDnaHelix()` | About-page Career Arc helix. Transparent renderer so the page surface shows through. Pauses on tab hide; respects reduced motion. Constants: `HELIX_RADIUS`, `TWIST_PER_STEP`, `ROTATION_SPEED` |
| `wanderer-parallax.js` | `initWandererParallax()` | Landing-hero collage. Reads `data-depth` (pointer parallax) and `data-rise` (scroll separation) off each layer, so layers are added or reordered in HTML alone. Writes offset **and** overscale into one `transform` — a standalone CSS `scale` plus a JS `transform` are two sources of truth for one box and the layers silently stop painting. Constants: `POINTER_RANGE`, `POINTER_LERP`, `OVERSCALE` |
| `footer-watermark.js` | `initFooterWatermark()` | Footer statement as a halftone dot field that scatters from the pointer and springs back. Samples the element's own computed font/align/wrap so dots land where the CSS text sat. Gated on the glyph ink box, not the element box |
| `notebook-renderer.js` | — (self-executing) | Loaded only by `tutorials/view.html`. Markdown→HTML for notebook cells (its own regex highlighter emits `.keyword/.function/.string/.number/.comment`, which `editorial.css` maps onto the same GitHub-light/dark values as the `hljs-*` classes), DOMPurify sanitization, hero/crumbs/tags, h2+h3 outline (leading emoji stripped), hash jump via `markScriptedScroll()`, "More tutorials" row via `tutorialCard()`. Its old copy handler is gone; `main.js` delegates |

The former `three-setup.js`, `quote-system.js`, `cyberpunk-backdrop.js`, `utils.js` and
`navigation.js` were deleted in September 2026 along with the shader heroes, sidebar/preview
listings and dark card grids they served. Do not reintroduce a second escaping helper:
`feed.js#esc` (DOM round-trip) is the one for markup; `notebook-renderer.js#escapeHtml`
stays regex-based only because its highlighter matches the `&quot;`/`&#39;` entities it emits.

### Listings (blog / tutorials / projects)

All three listing pages are the same template driven by `feed.js#initFeed`: masthead →
`.feed-controls` (search + `.editorial-pill` filter buttons) → `#feed` with an optional
full-width lead card, two-up `.feed-row`s and a "Load more" button after six → a hidden
`#blog-empty` section (ids are shared verbatim across the three pages; do not rename one).
They differ only in what they pass in:

| Page | `card` | `filter` | `source` |
|---|---|---|---|
| Blog | `postCard` | `{ field: 'tags', param: 'tag' }` | `/blog/_posts.json` |
| Tutorials | `tutorialCard` | `{ field: 'difficulty', options: Beginner/Intermediate/Advanced }` | `/tutorials/_notebooks.json` |
| Projects (`lead: false`) | `projectCard` | `{ field: 'category' }` | `/projects.json` |

`public/projects.json` is the single source of project data (slug, title, description,
category, tags, github, demo); the home page reads the same file. Project cards have no
detail page, so their title is not a link and the "View code" / "Live demo" pills are.

### Home Page

The Wanderer collage hero (`home.css`, unchanged) hands off to the editorial frame:
pull quote → "Latest articles" → "Tutorials" → "Recent work" → CTA. Each content section
is a `.feed-section` (`.feed-section-head.editorial-rule` with an h2 and a "View all"
mono link, then an empty container) that `home-feed.js` fills from the same JSON the
listing pages use, so publishing a post or notebook updates the home page with no HTML
edit. The page's CSP is strict (`script-src 'self'`), which is why the feed is an
external module rather than an inline script.

### The editorial world (every page)

The blog pages were modelled on blog.cloudflare.com, **fonts included** (Inter Tight
display, Inter body, JetBrains Mono for dates, labels, code), and in September 2026 the
user extended that world to the whole site, fonts included; see `PRODUCT.md` → Brand
Commitments and the surface brief in `.impeccable/surfaces/`. Everything is scoped under
a `.editorial` wrapper and reads the `--editorial-*` tokens in `variables.css` (grey ramp,
rules, chip, 4/6px radii, 800px measure, 1000px wide column, 1440px frame). The site
footer sits outside the wrapper. The accent is the site's own blue, not Cloudflare orange.

- **Frame:** `.editorial` paints a dotted grid; `.editorial-frame` is a white 1440px column
  with dashed side rules. `.editorial-rule` is the dashed horizontal divider.
- **Listing (`blog/index.html`):** masthead → search + tag pills (derived from post tags;
  `?tag=` pre-selects one) → newest post full-width as `.feed-lead` → two-column
  `.feed-grid` → "Load more" after six grid cards. Cards are `.feed-card` with the title
  link stretched over the card. No hero canvas, no sidebar/preview split.
- **Post (`blog/post.html`):** crumbs bar (Blog › tag pills) → `.post-grid` of
  `1fr | 300px`: `.post-main` (mono date, 42px title, author, read time + Copy URL,
  optional cover, `.article-body`, then Related tags / Follow) | `.post-toc` (sticky
  "On this page", h3s indented, leading emoji stripped, active link in accent). Prose
  sits on `--editorial-measure` (800px); code blocks, tables and figures break out to
  `--editorial-wide` (1000px). A three-up "more posts" row and a back-to-top button
  follow; below 768px the outline collapses behind its label above the title. The
  reference's left share rail and empty margin column were both built and then removed
  at the user's request (2026-09-11/12); do not bring them back.
- **Rules:** every dashed hairline is a `repeating-linear-gradient` (`--dash-h` /
  `--dash-v` on `.editorial`, dash and gap from `--editorial-dash*` tokens), not a
  `dashed` border, so the dash length is adjustable. `.editorial-rule` draws a rule that
  bleeds the full viewport width with a small hollow square where it crosses each frame
  edge; put it on any element that spans the full frame (`.feed-row`, masthead, crumbs,
  `.post-grid`). `--editorial-gutter` is the white between a rule and the content beside it.
- **Notebook viewer (`tutorials/view.html`):** the post shell again (crumbs Tutorials ›
  tags, `.post-grid`, hero with date / difficulty / duration / cell count, `.post-end`,
  sticky outline, "More tutorials" row). Code cells are the same light framed
  `.code-block` with the execution number `[n]` in the top band and an icon-only copy
  button; outputs (`.nb-output*`) hang beneath in the same frame on the zebra tint.
- **Article body overrides** live in `editorial.css` under `.editorial .article-body`: light
  framed code blocks (white, 1px rule, copy button revealed on hover, GitHub-light
  `hljs-*` palette), grey inline-code chips, hairline zebra tables, accent-underlined
  links, and a `.heading-anchor` link icon in the left gutter of every h2/h3.
- The inline module imports `initTocHighlight`/`initSmoothScroll`/`markScriptedScroll`
  from `scroll-effects.js` and calls the inits **after** the TOC renders; `main.js` runs
  the same inits on DOMContentLoaded, when there are no links yet. `markScriptedScroll()`
  tells the header a jump is the page's doing (load-time `#hash`, outline click) so it
  does not hide; `initSmoothScroll` calls it itself.
- `body { overflow-x: clip }` in `base.css` is what makes `position: sticky` work at all:
  a second `overflow-x: hidden` on body (html already has one) turns body into a scroll
  container and silently disables every sticky element on the site.

### About Page

Masthead (`.feed-masthead.about-masthead`: label, name, role, one paragraph) → Career arc
(`.career-arc-layout`: `#dna-canvas` helix left, title + prose right) → tech stack marquee
(`about.css`; the Simple Icons set is served white, so `.stack-icon` inverts in the light
theme and not in the dark one) → Art inspirations and Current interests as three-up
`.feed-row-3` rows of static `.feed-card`s (h3, no stretched link) → Learning philosophy
(`.philosophy-grid`: quote + prose | numbered `.principles`). The shader hero, rainbow
divider, gradient art tiles and coloured interest icons are gone.

## Landing Hero Collage

`index.html` alone carries `.hero-wanderer`: six cut-out layers of Friedrich's
*Wanderer above the Sea of Fog* (1818, public domain) stacked back-to-front, driven
by `wanderer-parallax.js`, over a `.wanderer-scrim` that keeps light type legible on
the near-white fog band, closed by a `.wanderer-tear` ragged edge that hands off to
the light page below.

- Layers live in `public/hero/wanderer/` at **2560×1440**, matching the 16:9 source, so
  the hero crops almost nothing. Reframing is `object-position` alone, never a regenerate.
- Hero content is bottom-aligned and the scroll indicator hidden: the wanderer stands dead
  centre of the painting, which is where a centred headline would otherwise sit on top of
  him. The `.hero-wanderer` block must stay **after** the `.hero` rules in `home.css` —
  same specificity, so source order decides whether those overrides apply at all.
- `01-sky` is the whole painting (opaque) so parallax can never open a hole; only
  the figure is inpainted out of it, softened to read as fog.
- `tools/hero-layers/` regenerates the layers from the source via depth-map
  slicing. The source painting is gitignored (`art-source/`); the layers are
  committed, so a normal build never runs the pipeline.

## Security

- **CSP** is a per-page `<meta http-equiv>` tag. `index.html`, `about/index.html`, and
  `tutorials/view.html` use `script-src 'self'`; the four pages carrying inline module
  scripts relax it to `script-src 'self' 'unsafe-inline'`. Adding an inline script to a
  strict page requires updating that page's CSP too.
- **DOMPurify** sanitizes all authored/external HTML: blog post fragments and notebook
  outputs at build time (via jsdom in `build-blog.js` / `build-notebooks.js`), and
  notebook HTML again at render time in `notebook-renderer.js`.
- **Escaping is duplicated three ways** — `utils.js#escapeHtml` (unused),
  `notebook-renderer.js#escapeHtml` (regex-based), and a per-page inline `esc()` (DOM-based).
  Match whichever one the file already uses rather than introducing a fourth; consolidating
  onto `utils.js` is the correct cleanup if you touch this area broadly.
- **Slug validation** against `/^[a-zA-Z0-9_-]+$/` guards the two URL-parameter fetches
  (`blog/post.html`, `notebook-renderer.js`) before they build a path.
- **No inline `onclick`** anywhere; code copy runs through delegated listeners.

## SEO

All seven pages carry description/author/OG/Twitter/theme-color meta. `index.html` has
static `Person` JSON-LD. `blog/post.html` rewrites its meta description and OG tags after
the post loads and injects `BlogPosting` JSON-LD. `public/robots.txt` is committed;
`public/sitemap.xml` is generated.

## Key Conventions

- **Two themes, one token block each.** `variables.css` defines the light values on
  `:root` and the dark ones on `:root[data-theme="dark"]` (surface palette, legacy
  `--color-text-*`, code surfaces, `--editorial-*`, shadows). `public/theme-init.js` runs
  first in every `<head>` (classic script from `public/`, so the strict-CSP pages can load
  it) and sets `data-theme` from `localStorage['sushi-theme']` or the system scheme;
  `initThemeToggle()` in `main.js` wires the header's moon/sun button, persists the choice,
  and updates `<meta name="theme-color">`. Things that intentionally do not flip: the
  Wanderer collage and the header type over it (ink on a pale sky), the inline SVG
  diagrams (white "printed" figures in both themes), and the Archify viewers. Dark-only
  rules are grouped under `:root[data-theme="dark"]` in `components.css` (theme icon),
  `editorial.css` (GitHub-dark syntax palette, corner markers) and `about.css` (stack icons).
- **Tokens only, including surfaces.** Pull colors, spacing, type, radii, shadows, and
  transitions from `variables.css`; `DESIGN_RULES.md` documents each one. The site's
  default look is the **light theme** driven entirely by the surface palette in `variables.css`
  (`--surface`, `--surface-raised`, `--surface-border`, `--surface-inverse`,
  `--text-on-surface{,-secondary,-muted,-faint,-inverse}`, `--surface-ink-rgb`). These
  replaced ~190 hardcoded hexes, so **never hardcode a surface or text color** — the theme
  flips from that one block. Inside `.editorial` (which is now every page body) prefer the
  `--editorial-*` tokens (ink / text / body / muted / rule / zebra / accent, gutter,
  measure, radii); the surface tokens remain underneath for the header and footer.
- **Code is light and framed everywhere** (`.editorial .code-block`: white, 1px rule,
  GitHub-light `hljs-*` palette, GitHub-dark under `[data-theme="dark"]`). The old dark
  `--code-surface*` tokens and One Dark palette were removed; do not paint a code surface
  with a literal colour.
- **Fonts**: Inter Tight (display: headings, titles, quotes), Inter (body), JetBrains Mono
  (labels, dates, code, header nav, footer). Loaded from Google Fonts on every page as
  Inter Tight 500/600 + italic 500, Inter 400–600, JetBrains Mono 400/500/700.
  `--font-display` / `--font-body` / `--font-mono` in `variables.css` are the only
  font-family sources; the `--editorial-font-*` tokens alias them.
- **Breakpoints**: 1200 / 768 / 480px.
- **Animations**: declare intent with `data-animate="fade-up|fade-in|slide-left|slide-right|scale-in|text-reveal"`,
  never inline JS. Reveals fire once. Easing is `cubic-bezier(0.16, 1, 0.3, 1)` throughout.
  A `[data-stagger]` parent reveals all children in one shot from JS; the visual stagger
  comes from CSS `nth-child` rules that **only cover children 1–6** (0/60/120/180/240/300ms) —
  a seventh child animates with no delay. Manual `data-delay` only has rules for
  100/200/300/400/500/600; any other value (e.g. `data-delay="50"`) is a silent no-op.
  `initScrollAnimations()` adds `.animations-ready` to `<html>` to unblock the pre-hydration
  hidden state, so elements stay visible if JS fails.
- **Overflow prevention**: `overflow-x: hidden` on both `html` and `body` (100vw elements
  include scrollbar width). Preview panels and article bodies need `overflow-wrap: break-word`,
  `word-break: break-word`, and `min-width: 0` on grid children.
- **CSS section markers**: `/* ========== SECTION NAME ========== */`.
- **Accessibility**: `:focus-visible` outlines in `components.css`, `aria-hidden="true"` on
  decorative blobs and SVGs, `aria-label` on icon-only links and search inputs,
  `aria-current="page"` on the header link for the current section; `aria-labelledby`
  on every home/about section pointing at its h2.
- **Error handling**: global `error`/`unhandledrejection` handlers in `main.js`; every async
  loader has a `.catch()` that falls back to the page's empty state; WebGL, IntersectionObserver,
  and the Clipboard API are all feature-detected with fallbacks.
