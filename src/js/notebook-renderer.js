/**
 * @file Notebook Renderer — client-side Jupyter notebook cell renderer.
 * @description Fetches pre-processed notebook JSON from tutorials/_rendered/,
 * renders markdown and code cells with syntax highlighting into the editorial
 * post shell (tutorials/view.html), builds the "On this page" outline and the
 * "More tutorials" row. Code copy is main.js's delegated handler.
 * HTML outputs are sanitized with DOMPurify before insertion.
 * @module notebook-renderer
 */

import DOMPurify from 'dompurify';
import { esc, formatDate, tutorialCard } from './feed.js';
import { initTocHighlight, initSmoothScroll, markScriptedScroll } from './scroll-effects.js';

// ---- Lightweight Markdown Parser ----

/**
 * Escape HTML special characters for safe insertion.
 * @param {string} str - Raw string.
 * @returns {string} Escaped string.
 */
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Parse a Markdown string into HTML. Handles headings, lists, code fences,
 * images, and paragraphs with inline formatting.
 * @param {string} md - Markdown source.
 * @returns {string} Rendered HTML string.
 */
function parseMarkdown(md) {
  // Collect code fences first to protect them from inline processing
  const fences = [];
  md = md.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = fences.length;
    fences.push({ lang: lang || 'text', code: code.replace(/\n$/, '') });
    return `\x00FENCE${idx}\x00`;
  });

  // Split into blocks by blank lines
  const blocks = md.split(/\n{2,}/);
  const html = blocks.map(block => {
    block = block.trim();
    if (!block) return '';

    // Code fence placeholder
    const fenceMatch = block.match(/^\0FENCE(\d+)\0$/);
    if (fenceMatch) {
      const f = fences[parseInt(fenceMatch[1])];
      return `<div class="code-block"><div class="code-block-header"><span class="code-block-lang">${escapeHtml(f.lang)}</span></div><pre><code>${escapeHtml(f.code)}</code></pre></div>`;
    }

    // Headings (# to ######)
    const headingMatch = block.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = parseInline(headingMatch[2]);
      const id = headingMatch[2].toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-');
      return `<h${level} id="${id}">${text}</h${level}>`;
    }

    // Unordered list
    if (/^[-*]\s/.test(block)) {
      const items = block.split(/\n/).filter(l => l.trim());
      const lis = items.map(item => {
        const text = item.replace(/^[-*]\s+/, '');
        return `<li>${parseInline(text)}</li>`;
      }).join('');
      return `<ul>${lis}</ul>`;
    }

    // Ordered list
    if (/^\d+\.\s/.test(block)) {
      const items = block.split(/\n/).filter(l => l.trim());
      const lis = items.map(item => {
        const text = item.replace(/^\d+\.\s+/, '');
        return `<li>${parseInline(text)}</li>`;
      }).join('');
      return `<ol>${lis}</ol>`;
    }

    // Image (standalone)
    const imgMatch = block.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      return `<img src="${escapeHtml(imgMatch[2])}" alt="${escapeHtml(imgMatch[1])}">`;
    }

    // Paragraph
    return `<p>${parseInline(block)}</p>`;
  }).join('\n');

  return html;
}

/**
 * Parse inline Markdown: images, links, bold, italic, code, line breaks.
 * @param {string} text - Inline text to process.
 * @returns {string} HTML with inline formatting.
 */
function parseInline(text) {
  text = text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1">');
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*(.+?)\*/g, '<em>$1</em>');
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
  text = text.replace(/\n/g, '<br>');
  return text;
}

// ---- Notebook Renderer ----

/**
 * Render Python code source with basic syntax highlighting.
 * @param {string} source - Python code string.
 * @returns {string} HTML with syntax-highlighted spans.
 */
function renderCodeSource(source) {
  let html = escapeHtml(source);

  // Keywords
  html = html.replace(/\b(import|from|as|def|class|return|if|elif|else|for|while|in|not|and|or|with|try|except|finally|raise|yield|lambda|pass|break|continue|True|False|None|print|self)\b/g,
    '<span class="keyword">$1</span>');

  // Function calls
  html = html.replace(/\b(\w+)(\s*\()/g, '<span class="function">$1</span>$2');

  // Strings (double-quoted)
  html = html.replace(/(f?&quot;.*?&quot;)/g, '<span class="string">$1</span>');
  // Strings (single-quoted, HTML-escaped)
  html = html.replace(/(f?&#39;.*?&#39;)/g, '<span class="string">$1</span>');
  // Strings (single-quoted, unescaped fallback)
  html = html.replace(/(f?'[^']*')/g, '<span class="string">$1</span>');

  // Comments
  html = html.replace(/(#.*?)(<br>|$)/g, '<span class="comment">$1</span>$2');

  // Numbers
  html = html.replace(/\b(\d+\.?\d*)\b/g, '<span class="number">$1</span>');

  return html;
}

/**
 * Render a single notebook cell (markdown or code) to HTML.
 * HTML outputs are sanitized with DOMPurify. Code cells use a copy button
 * with a data attribute instead of an inline onclick handler.
 * @param {object} cell - Processed cell object { type, source, outputs, executionCount }.
 * @param {number} index - Cell index (used for execution count fallback).
 * @returns {string} Rendered HTML string.
 */
function renderCell(cell, index) {
  if (cell.type === 'markdown') {
    return `<div class="nb-cell nb-cell-markdown">${parseMarkdown(cell.source)}</div>`;
  }

  if (cell.type === 'code') {
    const hasOutput = cell.outputs && cell.outputs.length > 0;
    const execNum = cell.executionCount != null ? cell.executionCount : index + 1;
    const noOutputClass = hasOutput ? '' : ' no-output';

    let outputHtml = '';
    if (hasOutput) {
      outputHtml = cell.outputs.map(output => {
        if (output.type === 'text') {
          return `<div class="nb-output">${escapeHtml(output.text)}</div>`;
        }
        if (output.type === 'image') {
          return `<div class="nb-output nb-output-image"><img src="${output.data}" alt="Output"></div>`;
        }
        if (output.type === 'html') {
          // Sanitize HTML output before rendering
          return `<div class="nb-output nb-output-html">${DOMPurify.sanitize(output.html)}</div>`;
        }
        if (output.type === 'error') {
          // Strip ANSI escape codes from traceback
          const tb = (output.traceback || '').replace(/\x1b\[[0-9;]*m/g, ''); // eslint-disable-line no-control-regex
          return `<div class="nb-output nb-output-error">${escapeHtml(output.ename)}: ${escapeHtml(output.evalue)}\n${escapeHtml(tb)}</div>`;
        }
        return '';
      }).join('');
    }

    // Copy runs through main.js's delegated [data-action="copy-code"] handler.
    return `
      <div class="nb-cell nb-cell-code">
        <div class="code-block${noOutputClass}">
          <span class="nb-cell-number" aria-label="Execution ${execNum}">[${execNum}]</span>
          <button type="button" class="code-copy-btn" data-action="copy-code" aria-label="Copy code" data-copied-html='<i data-lucide="check"></i>'>
            <i data-lucide="copy"></i>
          </button>
          <pre><code>${renderCodeSource(cell.source)}</code></pre>
        </div>
        ${outputHtml}
      </div>`;
  }

  return '';
}

// ---- Main ----

/**
 * Initialize the notebook viewer: fetch rendered JSON, populate page, build TOC.
 */
async function init() {
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('nb');

  // Validate slug to prevent path traversal
  if (!slug || !/^[a-zA-Z0-9_-]+$/.test(slug)) {
    window.location.href = '/tutorials/';
    return;
  }

  try {
    const res = await fetch(`/tutorials/_rendered/${encodeURIComponent(slug)}.json`);
    if (!res.ok) throw new Error('Notebook not found');
    const data = await res.json();
    const { meta, cells } = data;

    document.title = `${meta.title} - sushi.lab`;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', meta.description || `${meta.title} - sushi.lab tutorial`);

    // Hero + crumbs
    const tagPills = (tags) => (tags || []).map(t =>
      `<a class="editorial-pill" href="/tutorials/?tag=${encodeURIComponent(t)}">${esc(t)}</a>`).join('');
    document.getElementById('tutorial-date').textContent = formatDate(meta.date);
    document.getElementById('tutorial-title').textContent = meta.title;
    document.getElementById('tutorial-desc').textContent = meta.description || '';
    document.getElementById('tutorial-crumb-tags').innerHTML = tagPills(meta.tags);
    document.getElementById('tutorial-tags').innerHTML = tagPills(meta.tags);
    document.getElementById('tutorial-tags-group').hidden = !(meta.tags || []).length;
    document.getElementById('tutorial-meta').innerHTML = [
      meta.difficulty ? `<span class="editorial-label"><i data-lucide="signal"></i> ${esc(meta.difficulty)}</span>` : '',
      meta.duration ? `<span class="editorial-label"><i data-lucide="clock"></i> ${esc(meta.duration)}</span>` : '',
      `<span class="editorial-label"><i data-lucide="code"></i> ${cells.length} cells</span>`,
    ].filter(Boolean).join('');

    // Cells (DOMPurify sanitizes HTML outputs inside renderCell)
    const body = document.getElementById('tutorial-body');
    body.innerHTML = DOMPurify.sanitize(
      cells.map((cell, i) => renderCell(cell, i)).join(''),
      { ADD_TAGS: ['span'], ADD_ATTR: ['data-action', 'data-lucide', 'data-copied-html', 'aria-label', 'class'] }
    );
    document.getElementById('tutorial-end').hidden = false;

    // Outline from h2/h3, leading emoji stripped so the mono column stays quiet
    const headings = body.querySelectorAll('.nb-cell-markdown h2, .nb-cell-markdown h3');
    if (headings.length) {
      document.getElementById('tutorial-toc-list').innerHTML = Array.from(headings).map((h, i) => {
        h.id = h.id || `section-${i}`;
        const label = h.textContent.trim().replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u, '');
        const level = h.tagName === 'H3' ? ' toc-link-h3' : '';
        return `<a href="#${esc(h.id)}" class="toc-link${level}${i === 0 ? ' active' : ''}">${esc(label)}</a>`;
      }).join('');
      const toggle = document.getElementById('post-toc-toggle');
      toggle.addEventListener('click', () => {
        const open = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(open));
        toggle.closest('.post-toc').classList.toggle('is-open', open);
      });
      initTocHighlight();
      initSmoothScroll();
    } else {
      document.getElementById('tutorial-toc').hidden = true;
    }

    // A hash in the URL is a jump, not an animation
    if (window.location.hash) {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (target) {
        markScriptedScroll();
        target.scrollIntoView({ behavior: 'instant', block: 'start' });
        window.dispatchEvent(new window.Event('scroll'));
      }
    }

    // More tutorials: the three most recent others
    try {
      const all = await (await fetch('/tutorials/_notebooks.json')).json();
      const others = all.filter(nb => nb.slug !== slug).slice(0, 3);
      if (others.length) {
        document.getElementById('tutorial-more-list').innerHTML = others.map(nb => tutorialCard(nb)).join('');
        document.getElementById('tutorial-more').hidden = false;
      }
    } catch { /* the row stays hidden */ }

    if (window.__lucideInit) window.__lucideInit();

  } catch {
    document.getElementById('tutorial-title').textContent = 'Tutorial not found';
    document.getElementById('tutorial-desc').textContent = '';
    document.getElementById('tutorial-toc').hidden = true;
    document.getElementById('tutorial-body').innerHTML = '<p class="post-status">This notebook could not be loaded. <a href="/tutorials/">Back to all tutorials</a>.</p>';
  }
}

init();
