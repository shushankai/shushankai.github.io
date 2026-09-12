/**
 * @file Blog Build Script — renders the posts in blog/posts/ into the JSON the blog pages fetch.
 * @description Every `blog/posts/<slug>.html` is a frontmatter block followed by an HTML
 * fragment. The build gives each post stable heading ids with anchor links, wraps every
 * code block with a copy button and highlights it when it declares a `language-*` class,
 * sanitizes the result with DOMPurify, and writes it to `public/`.
 *
 * Inputs:  blog/posts/<slug>.html
 *          ---
 *          title: Post title                (required)
 *          description: One-line summary    (plain text)
 *          date: 2026-01-31                 (YYYY-MM-DD; newest sorts first)
 *          tags: DevOps, Kubernetes         (comma-separated)
 *          coverImage: /blog/covers/x.png   (optional; defaults to the first <img>)
 *          draft: true                      (optional; skips the post)
 *          ---
 *          <p>…fragment…</p>
 * Outputs: public/blog/_posts.json            index, newest first, no content
 *          public/blog/_rendered/<slug>.json  { meta, content }
 */

import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'fs';
import { join, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';
import createDOMPurify from 'dompurify';
import hljs from 'highlight.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSTS_DIR = join(ROOT, 'blog', 'posts');
const OUTPUT_INDEX = join(ROOT, 'public', 'blog', '_posts.json');
const OUTPUT_RENDERED = join(ROOT, 'public', 'blog', '_rendered');

const WORDS_PER_MINUTE = 230;
const SLUG_PATTERN = /^[a-z0-9-]+$/;

const DOMPurify = createDOMPurify(new JSDOM('').window);

// Lucide "copy", "check" and "link" glyphs, inlined so posts render with no icon pass.
const ICON_COPY = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
const ICON_CHECK = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const ICON_LINK = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';

/**
 * Split a post file into its frontmatter fields and HTML body.
 * @param {string} source - Full file contents.
 * @returns {{ fields: Record<string, string>, body: string }}
 */
function splitFrontmatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) throw new Error('missing frontmatter block');
  const fields = {};
  for (const line of match[1].split(/\r?\n/)) {
    const separator = line.indexOf(':');
    if (separator === -1) continue;
    fields[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  }
  return { fields, body: match[2] };
}

/**
 * Turn heading text into a URL-safe id fragment.
 * @param {string} text
 * @returns {string}
 */
function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

/**
 * Give every h2/h3 a unique id and a leading anchor link so the TOC and
 * "copy link to section" both work off the same fragment.
 * @param {Document} doc
 */
function anchorHeadings(doc) {
  const used = new Set();
  doc.querySelectorAll('h2, h3').forEach(heading => {
    const base = slugify(heading.textContent) || 'section';
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    heading.id = id;

    const anchor = doc.createElement('a');
    anchor.className = 'heading-anchor';
    anchor.href = `#${id}`;
    anchor.setAttribute('aria-label', 'Link to this section');
    anchor.innerHTML = ICON_LINK;
    heading.prepend(anchor);
  });
}

/**
 * Wrap each <pre> in a .code-block with a copy button, and highlight it when the
 * <code> declares a `language-*` class highlight.js knows.
 * @param {Document} doc
 */
function decorateCodeBlocks(doc) {
  doc.querySelectorAll('pre').forEach(pre => {
    let code = pre.querySelector('code');
    if (!code) {
      code = doc.createElement('code');
      code.textContent = pre.textContent;
      pre.textContent = '';
      pre.appendChild(code);
    }
    // Some editors export <code><code>…</code></code>; keep the innermost.
    while (code.children.length === 1 && code.firstElementChild.tagName === 'CODE') {
      code.innerHTML = code.firstElementChild.innerHTML;
    }

    const language = (code.className.match(/language-([\w+#-]+)/) || [])[1];
    if (language && hljs.getLanguage(language)) {
      code.innerHTML = hljs.highlight(code.textContent, { language }).value;
      code.classList.add('hljs');
    }

    const block = doc.createElement('div');
    block.className = 'code-block';
    if (language) block.dataset.lang = language;
    block.innerHTML =
      `<button type="button" class="code-copy-btn" aria-label="Copy code" data-copied-html="${ICON_CHECK.replace(/"/g, '&quot;')}">${ICON_COPY}</button>`;
    pre.replaceWith(block);
    block.appendChild(pre);
  });
}

/**
 * Estimate reading time from the visible text.
 * @param {string} text
 * @returns {string} e.g. "12 min read"
 */
function estimateReadTime(text) {
  const words = text.split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / WORDS_PER_MINUTE))} min read`;
}

/**
 * Render one post file into its index entry and full content.
 * @param {string} filePath
 * @returns {{ meta: object, content: string } | null} null for drafts.
 */
function renderPost(filePath) {
  const slug = basename(filePath, '.html');
  if (!SLUG_PATTERN.test(slug)) throw new Error(`file name must match ${SLUG_PATTERN}`);

  const { fields, body } = splitFrontmatter(readFileSync(filePath, 'utf-8'));
  if (fields.draft === 'true') return null;
  if (!fields.title) throw new Error('frontmatter needs a title');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date || '')) throw new Error('frontmatter needs date: YYYY-MM-DD');

  const doc = new JSDOM(`<body>${body}</body>`).window.document;
  anchorHeadings(doc);
  decorateCodeBlocks(doc);

  const content = DOMPurify.sanitize(doc.body.innerHTML, {
    ADD_TAGS: ['iframe'],
    ADD_ATTR: ['target', 'allow', 'allowfullscreen', 'frameborder'],
  });

  const firstImage = doc.querySelector('img');
  const meta = {
    slug,
    title: fields.title,
    description: fields.description || '',
    date: fields.date,
    tags: (fields.tags || '').split(',').map(t => t.trim()).filter(Boolean),
    readTime: estimateReadTime(doc.body.textContent),
    coverImage: fields.coverImage || (firstImage ? firstImage.getAttribute('src') : ''),
  };
  return { meta, content };
}

function build() {
  rmSync(OUTPUT_RENDERED, { recursive: true, force: true });
  mkdirSync(OUTPUT_RENDERED, { recursive: true });

  const files = readdirSync(POSTS_DIR).filter(f => f.endsWith('.html')).sort();
  console.log(`Rendering ${files.length} post file(s) from blog/posts/`);

  const index = [];
  for (const file of files) {
    try {
      const post = renderPost(join(POSTS_DIR, file));
      if (!post) {
        console.log(`  Skipped draft: ${file}`);
        continue;
      }
      writeFileSync(join(OUTPUT_RENDERED, `${post.meta.slug}.json`), JSON.stringify(post, null, 2));
      index.push(post.meta);
      console.log(`  Rendered: ${post.meta.title} (${post.meta.readTime})`);
    } catch (err) {
      console.error(`  Error in ${file}: ${err.message}`);
    }
  }

  index.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  writeFileSync(OUTPUT_INDEX, JSON.stringify(index, null, 2));
  console.log(`\nBlog build complete: ${index.length} post(s).`);
}

build();
