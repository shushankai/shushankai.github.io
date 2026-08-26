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
| `src/js/build-blog.js` | Substack RSS (`shushankrecentendeavors.substack.com/feed`) | `public/blog/_posts.json`, `public/blog/_rendered/<slug>.json` |
| `src/js/build-sitemap.js` | the two index JSONs above | `public/sitemap.xml` |

Client code fetches these by absolute path (`/blog/_posts.json`, `/tutorials/_rendered/<slug>.json`),
which is why the outputs must land in `public/` and not next to the HTML.

**Generated output is only partly gitignored, and that is deliberate:**

- `public/blog/_posts.json` and `public/blog/_rendered/` are **committed**. `build-blog.js`
  falls back to the existing files when the RSS fetch fails, so committing them keeps
  offline and rate-limited builds from silently publishing an empty blog. When a build
  legitimately pulls new posts, commit the regenerated files.
- `public/tutorials/*` and `public/sitemap.xml` are gitignored and must be rebuilt.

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
| `blog/index.html` | Blog listing (split layout) |
| `blog/post.html` | Blog post — dark editorial theme |
| `projects/index.html` | Projects listing (split layout) |
| `tutorials/index.html` | Tutorials listing (split layout) |
| `tutorials/view.html` | Jupyter notebook viewer |

Every page loads the same five stylesheets in fixed order plus one page stylesheet, and
every page loads `/src/js/main.js`. `tutorials/view.html` additionally loads `blog.css`
(it reuses the dark article body) and `/src/js/notebook-renderer.js`.

### Duplicated Markup — the main maintenance hazard

The `<head>` block and the footer are **copy-pasted into all seven HTML files**. There is
no templating step, so any change to the logo, footer columns, CSP, or shared meta tags
must be applied seven times; a partial application is the most common way this site breaks.

**There is no header on any page.** It was removed site-wide, so every page starts at the
top of the viewport and `base.css` reserves no space for one. The footer's Navigate column
is the only navigation — keep it complete. Everything that existed purely to clear a fixed
header is gone: `body { padding-top }`, and the `calc(var(--header-height) + …)` hero
paddings and sticky offsets in `about.css`, `blog.css`, `tutorials.css`, `components.css`
and `home.css`.

### CSS Cascade Order

1. **`variables.css`** — every design token. Also **redefines the spacing scale inside
   `@media` blocks** at 1200/768/480px, so responsive rhythm is token-driven; do not add
   per-page spacing media queries when shrinking a token would do. `DESIGN_RULES.md` is
   the full token reference.
2. **`reset.css`** — box-sizing, margin resets, `html { overflow-x: hidden }`
3. **`base.css`** — global type, `.container`, `.section`, utilities, `body { overflow-x: hidden }`
4. **`components.css`** (the largest file) — footer, buttons, cards, tags, blobs, search,
   sidebar cards, custom cursor, `:focus-visible`. Its `.header*` and mobile-nav sections
   are **dead** — see below
5. **`animations.css`** — `[data-animate]` reveals, stagger delays, `prefers-reduced-motion`
6. **Page CSS** — responsive overrides live at the bottom of each page file

### JS Module Wiring

`src/js/main.js` statically imports Lucide, `scroll-effects.js`, `footer-watermark.js`,
and `wanderer-parallax.js`. It owns icon init, sidebar-card selection, blob float class, and
delegated code-copy, and registers global `error`/`unhandledrejection` handlers.
It lazy-imports two Three.js modules based on DOM presence:

- `.three-canvas-container` exists → `three-setup.js` (all heroes **except** home)
- `#dna-canvas` exists → `dna-helix.js`

Both lazy imports fail soft: on WebGL absence or import failure the canvas is hidden and
the CSS gradient behind it shows through.

| Module | Exports | Notes |
|--------|---------|-------|
| `scroll-effects.js` | `initScrollAnimations()`, `initParallaxBlobs()`, `initReadingProgress()`, `initTocHighlight()`, `initSmoothScroll()` (plus dead `initHeaderScroll()`) | IntersectionObserver with fallback. Constants: `HEADER_HIDE_THRESHOLD`, `SCROLL_OFFSET`, `TOC_ACTIVE_OFFSET` |
| `three-setup.js` | `initThreeScene()` | Shader fluid gradient (simplex noise + domain warping + mouse lerp). WebGL feature-detected. Constants: `TIME_INCREMENT`, `MOUSE_LERP_SPEED` |
| `dna-helix.js` | `initDnaHelix()` | About-page Career Arc helix. Transparent renderer so the page surface shows through. Pauses on tab hide; respects reduced motion. Constants: `HELIX_RADIUS`, `TWIST_PER_STEP`, `ROTATION_SPEED` |
| `wanderer-parallax.js` | `initWandererParallax()` | Landing-hero collage. Reads `data-depth` (pointer parallax) and `data-rise` (scroll separation) off each layer, so layers are added or reordered in HTML alone. Writes offset **and** overscale into one `transform` — a standalone CSS `scale` plus a JS `transform` are two sources of truth for one box and the layers silently stop painting. Constants: `POINTER_RANGE`, `POINTER_LERP`, `OVERSCALE` |
| `footer-watermark.js` | `initFooterWatermark()` | Footer statement as a halftone dot field that scatters from the pointer and springs back. Samples the element's own computed font/align/wrap so dots land where the CSS text sat. Gated on the glyph ink box, not the element box |
| `notebook-renderer.js` | — (self-executing) | Loaded only by `tutorials/view.html`. Markdown→HTML for notebook cells, DOMPurify sanitization, TOC build, delegated code copy |

**Dead code — do not extend, and prefer deleting over reviving:**

- With the header gone site-wide, `src/js/navigation.js` (`initMobileNav`) is imported by
  nothing, `initHeaderScroll()` in `scroll-effects.js` is exported but never called, the
  `.header*` and mobile-nav sections of `components.css` match no markup, and
  `--header-height` in `variables.css` is unreferenced. All of it was left in place rather
  than purged, in case a nav returns in some form; delete it if one does not.

- `src/js/quote-system.js` and `src/js/cyberpunk-backdrop.js` are imported by nothing
  (`quote-system.js` is the only consumer of `cyberpunk-backdrop.js`). No HTML file
  contains `.literary-quote` or `data-quotes` any more, so the CSS that dressed them is
  unreferenced too: the `LITERARY QUOTES` and `CYBERPUNK BACKDROP` sections of
  `components.css` (lines ~644-911), its `RESPONSIVE: LITERARY QUOTES` section
  (~1514-1529), and two `.post-sidebar .literary-quote` rules in `blog.css`. The visible
  quotes on the home and about pages are plain static `<blockquote class="hero-quote">`
  and `.about-quote` markup with no JS behind them.
- `src/js/utils.js` (`escapeHtml`, `sanitizeUrl`, `validateSlug`) is imported by nothing.
  Every call site rolled its own copy instead — see the escaping note under Security.
- `data-particles="…"` appears on the canvas div of six pages but `three-setup.js` takes
  its options parameter as `_options` and ignores it. Changing the number does nothing.

### Split Layout Pattern (blog / tutorials / projects listings)

All three listing pages share one shape: centered hero over a Three.js canvas → controls →
a 320px left sidebar of clickable `.sidebar-card`s → a right preview panel with parallax
blobs → a hidden `#<page>-empty` section shown when the data set is empty.

They differ in their controls and data source, which is easy to get wrong:

| Page | Controls | Data |
|---|---|---|
| Blog | search box only, **no filter pills** | `fetch('/blog/_posts.json')` |
| Tutorials | `.filter-pill` by difficulty | `fetch('/tutorials/_notebooks.json')` |
| Projects | `.filter-pill` by ML/Tools/Viz | inline array in the page script |

Each page's inline script defines its own `esc()` helper (a `document.createElement('span')`
+ `textContent` round-trip) and applies it to every interpolated string. Filtering resets
the selection to the first visible card. Preview swaps fade via a `.preview-fading` class
with a 200ms timeout, skipped on first render. At 768px the grid collapses to preview-on-top,
sidebar-below-as-2-col.

### Home Page

Six stacked sections: split-name hero (`.hero-name-row` pairing `Shushank`/`Singh` with
`ML Engineer`/`Creative Coder`, over the Wanderer collage — the home hero has **no**
Three.js canvas, unlike the other heroes — with a scroll indicator) → static
quote → Latest Articles → Tutorials → Recent Work → CTA. The three content grids use
`.dark-card-grid.cols-featured` and their cards are **hand-authored HTML with hardcoded
titles, gradients, and slugs** — they are not generated from `_posts.json` or
`_notebooks.json`, so adding a post does not update the home page. Adjacent
`.dark-section + .dark-section` collapses its top padding.

### Blog Post Page

`blog.css` drives the article page through `body:has(.post-hero)` overrides — surface-token
headings and body text, dark code blocks (`--code-surface`), blockquotes, and tables. The
hero has an L-shaped `.post-connector`
joining the title to the author row. The sticky `.post-sidebar` holds the TOC, share icons
(Twitter / LinkedIn / copy-link / email), and a conditionally shown Substack card. The
subtitle is decoded through a temporary DOM element to resolve HTML entities from RSS.

### About Page

Hero → Career Arc (two-column: `#dna-canvas` helix left, title + L-connector + mono prose
right) → tech stack marquee → Art Inspirations → Current Interests → Learning Philosophy.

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
- **DOMPurify** sanitizes all external HTML: Substack RSS and notebook outputs at build
  time (via jsdom in `build-blog.js` / `build-notebooks.js`), and notebook HTML again at
  render time in `notebook-renderer.js`.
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

- **Tokens only, including surfaces.** Pull colors, spacing, type, radii, shadows, and
  transitions from `variables.css`; `DESIGN_RULES.md` documents each one. The site runs a
  **light theme** driven entirely by the surface palette in `variables.css`
  (`--surface`, `--surface-raised`, `--surface-border`, `--surface-inverse`,
  `--text-on-surface{,-secondary,-muted,-faint,-inverse}`, `--surface-ink-rgb`). These
  replaced ~190 hardcoded hexes, so **never hardcode a surface or text color** — the theme
  flips from that one block.
- **Code surfaces stay dark** on the light page and have their own tokens
  (`--code-surface`, `--code-surface-header`, `--code-surface-border`, `--code-surface-output`,
  `--code-surface-error`, `--code-ink`, `--code-ink-muted`, `--code-ink-error`). Anything
  drawn *inside* a code block or notebook cell must use these, not `--text-on-*` — that
  mistake produces dark-on-dark text. The One Dark syntax palette is tuned for them.
- **Fonts**: Space Grotesk (body), Space Mono (code, labels, nav). Weights 400–700 only.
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
  decorative blobs and SVGs, `aria-label` on icon-only links and search inputs, Escape
  the only nav is the footer.
- **Error handling**: global `error`/`unhandledrejection` handlers in `main.js`; every async
  loader has a `.catch()` that falls back to the page's empty state; WebGL, IntersectionObserver,
  and the Clipboard API are all feature-detected with fallbacks.
