# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Three confirmed audiences, in priority order:

1. **Engineers wanting deep dives.** ML and backend engineers who arrive from search or a
   shared link for one specific technical write-up (running PostgreSQL on AKS, event-driven
   architecture). They read on a desktop at work, skim headings first, and copy code.
2. **Recruiters and hiring managers.** People evaluating Shushank's work; they scan the
   blog and projects to judge depth and clarity rather than to read end to end.
3. **Learning-in-public peers.** Students and peers following along as Shushank learns;
   for them the blog is part journal.

## Product Purpose

sushi.lab is Shushank Singh's personal site and digital lab: "a living archive of
explorations, experiments, and everything in between" in AI, machine learning, and creative
coding. It holds long-form blog posts, tutorials rendered from Jupyter notebooks, project
write-ups, and an about page. Success is a reader finishing a technical post having learned
the thing, and an evaluator leaving convinced the author can build and explain real systems.

## Positioning

First-person engineering write-ups from someone who built the system being described
(RAG pipelines, high-availability PostgreSQL, CI/CD, Kubernetes deployments), with the
diagrams and 2 AM lessons that vendor documentation omits. The voice is direct, practical,
and unafraid of ASCII diagrams and long code listings.

## Operating Context

- Author: Shushank Singh, AIML Engineer at HTC Global Services, Bengaluru; M.Tech AI/ML
  (BITS Pilani); Google TensorFlow Developer Certificate.
- Posts are authored in the repo and published through GitHub Pages on push to `main`.
  As of September 2026 posts are no longer syndicated from Substack; the site is the only
  home for them.
- Posts are long (15+ minute reads) and code-heavy: many `<pre>` blocks, ASCII diagrams,
  H2/H3 section structure, occasional tables. Cover images are optional and often absent.

## Capabilities and Constraints

- Static site: hand-written HTML, vanilla CSS and JS, bundled by Vite. No framework.
- Blog listing at `/blog/`, posts at `/blog/post.html?slug=<slug>` rendered client-side
  from build-generated JSON. The home page's article / tutorial / project rows are filled
  from the same JSON at load time.
- Content Security Policy is per page; fonts load only from Google Fonts.
- Post source format (decided 2026-09-11): HTML fragments with a frontmatter block under
  `blog/posts/`, rendered and sanitized at build time. Markdown was offered and declined.
- Single author; no comments system; no newsletter (the footer's RSS and Newsletter links
  are placeholders and must not be presented as working).
- Tutorials share the article typography and TOC components with the blog and must keep
  working when the blog changes.

## Brand Commitments

- Name: **sushi.lab**. Author byline: Shushank Singh. Social: GitHub `shushankai`,
  X `@thisisshushank`, LinkedIn.
- Light theme by default with a user-toggled dark theme (decided 2026-09-12); since
  2026-11-27 the light theme is blue (a `#0000FF` ground, white ink, a white accent) with
  code, notebook outputs and diagrams kept as ink on white paper, and the dark theme is
  true black. Lucide icons. The home page has no hero: the Wanderer collage was removed at
  the user's request on 2026-11-27, and the page opens on the editorial frame with the
  greeting "Yo I'm Shushank / Welcome to my digital playground" as its masthead, then the
  pull quote.
- **Editorial reference (binding, decided 2026-09-11, extended site-wide 2026-09-12):**
  the blog listing and post pages are modeled on blog.cloudflare.com as closely as
  possible, fonts included (Inter Tight display, Inter body, JetBrains Mono for code and
  metadata). On 2026-09-12 the user extended the same world — frame, dashed rules, cards,
  fonts — to the tutorials listing and notebook viewer, the projects listing, the about
  page and the home page (all of it since the hero's removal on 2026-11-27). Inter /
  Inter Tight / JetBrains Mono are now the
  site's only typefaces, header and footer included; Space Grotesk and Space Mono are gone.

## Evidence on Hand

- Two published posts, currently in `public/blog/_rendered/*.json`: "Deploying
  High-Availability PostgreSQL on AKS with Streaming Replicas" (15 min) and "Everything I
  Learned About Event-Driven Architecture" (16 min). Neither has a cover image.
- Three tutorial notebooks under `tutorials/notebooks/`.
- No testimonials, metrics, or press. Do not fabricate any.
- No author photograph in the repo; the byline avatar is initials until one is supplied.

## Product Principles

1. **The article is the product.** Everything on a post page serves reading and wayfinding
   through long, code-heavy text; decoration that competes with the text loses.
2. **Show the work.** Real code, real diagrams, real dates. Nothing is claimed that a post
   does not demonstrate.
3. **Scannable for the evaluator, deep for the engineer.** Dates, titles, and section
   headings must carry the story on their own before a single paragraph is read.
4. **One source of truth per fact.** Post metadata lives in the post's frontmatter and
   flows to the listing, sitemap, and SEO tags from there.

## Accessibility & Inclusion

No product-specific requirement established beyond baseline: keyboard-reachable controls,
visible focus, `prefers-reduced-motion` respected, and body text contrast of at least 4.5:1.
