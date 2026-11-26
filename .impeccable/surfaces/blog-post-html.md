---
version: 1
slug: "blog-post-html"
primary_target: "blog/post.html"
related_targets: ["blog/index.html"]
---

# Surface: blog post (blog/post.html) and blog listing (blog/index.html)

Mode: Read.

Audience and job: an engineer who arrived for one long, code-heavy write-up and wants to
orient (how long, what sections), read, and copy code; secondarily an evaluator skimming
dates, titles, and headings.

Direction (user-pinned, 2026-09-11): the canon of blog.cloudflare.com, executed at its
craft level, fonts included. Inter Tight display, Inter body, JetBrains Mono for dates,
labels, and code. Light framed code blocks. Content frame with dashed hairline rules
(10px dash / 6px gap, drawn as gradients) that bleed past the frame into a dotted-grid
margin, with a small hollow square where a rule crosses a frame edge. The site's own accent
(blue) replaces Cloudflare orange; that is the one deliberate departure so the section
stays sushi.lab's.

Site header: a full-width solid strip on the page surface above the frame (user asked for
no dotted grid beside it), content aligned to the frame's gutter.

Post page: two columns inside the frame (the reference's share rail and empty left margin
were both built, then removed at the user's request; do not reinstate). Article column
(800px prose measure, code/tables/figures break out to 1000px, 64px gutter): mono uppercase date, 42px title, author row, mono meta (read time,
copy URL), optional framed cover, article body with anchored H2/H3, tables, and copy-button
code blocks visible at rest; then "Related tags" and "Follow", and a three-up "More posts"
row. Right: sticky "On this page" TOC with a rail, accent-colored active item, H3s indented,
leading emoji stripped from labels. Back-to-top button. Below 768px the outline collapses
behind its label above the title.

Listing: masthead (title + one-line description) over a bleeding rule; search and tag pills;
a full-width featured lead (date, title, description, author, optional cover) then rows of
two cards split by a dashed divider; "Load more" after six grid cards.

Content: posts are HTML fragments with frontmatter in blog/posts/, rendered and sanitized at
build time to the JSON the pages fetch. Substack is gone; no external links to it.

Must stay untouched: the site footer, the tutorial notebook viewer (shares .article-body,
.toc-*, .code-block, .reading-progress), the home page cards and their post URLs.

Unresolved: cover illustrations per post (pipeline and cards support `coverImage`; no
assets exist yet); real author photograph (initials until supplied); static per-post URLs
(/blog/<slug>/) deferred; RSS feed generation deferred.
