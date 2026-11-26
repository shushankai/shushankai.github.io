---
version: 1
slug: "site-editorial"
primary_target: "index.html"
related_targets: ["about/index.html", "tutorials/index.html", "tutorials/view.html", "projects/index.html"]
---

# Surface: the rest of the site in the blog's editorial world

Home (index.html; the Wanderer collage hero was removed 2026-11-27, so the whole page is
editorial), About, Tutorials listing, notebook viewer, Projects listing. The blog pages'
brief (`blog-post-html.md`) is the parent; this one records what changed when the user
extended that world site-wide on 2026-09-12.

Modes: Home is Read-leaning Persuade (it exists to route a visitor to a post,
a notebook, a project). About is Experience (a portrait). Listings and the viewer are Read.

Audience and job: an engineer evaluating the author (recruiter, peer) who lands on the home
or about page and wants to see what has been written and built, quickly; a reader who wants
a notebook to read like an article.

Direction (user-pinned, 2026-09-12): the same world as the blog, fonts included, on every
surface. Inter Tight display, Inter body, JetBrains Mono for labels, dates, code, header nav
and footer. Space Grotesk / Space Mono are retired site-wide. Light theme default
(blue since 2026-11-27: a `#0000FF` ground, white ink, code and diagrams on white paper),
true-black dark theme by toggle. One accent: white on the blue page, Lab Blue on paper and
on black.

- **Shared parts:** `.editorial > .editorial-frame` wraps every page body under the header,
  the home page's included. Full-frame elements carry `.editorial-rule`, the bleeding
  dashed rule with hollow corner squares. Cards are `.feed-card` in `.feed-row`
  (two-up) or `.feed-row-3` (three-up) with a dashed vertical between siblings.
- **Listings:** one template and one controller (`src/js/feed.js`). Masthead → search +
  pill filters → optional full-width lead → two-up rows → "Load more" → empty state.
  Tutorials filter by difficulty; projects by category with no lead and no detail page (the
  title is plain, "View code" / "Live demo" pills are the links). Projects live in
  `public/projects.json`.
- **Notebook viewer:** the post shell. Crumbs (Tutorials › tags), two columns, hero with
  mono date, 42px title, description, author, mono difficulty / duration / cells, sticky
  outline from h2 + h3, related tags, follow, three-up "More tutorials". Code cells are the
  blog's light framed block with the execution number `[n]` in the top band and an
  icon-only copy button; outputs hang beneath in the same frame on the paper zebra tint.
- **Home:** a centred greeting masthead (h1 "Yo I'm Shushank" + a 16px "Welcome to my digital playground"); pull quote in italic Inter Tight → "Latest articles" /
  "Tutorials" / "Recent work", each a section head (h2 + mono "View all" link) over one
  two-up row filled from the same JSON as the listings → closing CTA with three pills. No
  hand-authored cards.
- **About:** masthead with the name and role → career arc (helix left, prose right) → tech
  stack marquee (white icon set, shown as served in both themes) → Art inspirations and
  Current interests as three-up rows of static cards (mono label, title, byline,
  description) → Learning philosophy: quote + prose beside a numbered list of three
  principles on dashed rules. The shader hero, rainbow divider, gradient art tiles and
  coloured interest icons are gone.

Non-goals: no new sidebars, share rails, hero canvases or card grids of a different grammar.
Anything added to these pages should be expressible as a section head, a feed row, a quote,
or an article body.

Verified 2026-09-12 in Chrome at 1200px and 406px, light and dark: no horizontal overflow,
hash jump into the viewer lands on the heading and highlights it in the outline, no console
errors. Deferred: post cover illustrations (assets from the user), real project links (the
JSON still carries `#` placeholders).
