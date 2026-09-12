/**
 * @file Editorial feed — the date-led card listings shared by the blog,
 * tutorials and projects pages, and the "latest" rows on the home page.
 * @description One data source, one card builder per content type, one listing
 * controller. Every interpolated string passes through `esc()`.
 *
 *   initFeed({ source, card, filter, searchFields, hrefBase, empty, lead })
 *
 * renders a masthead-less feed into the fixed element ids the listing pages
 * share (#feed, #feed-lead, #feed-grid, #feed-more, #feed-more-btn, #feed-tags,
 * #blog-search, #blog-empty). `source` is a JSON URL. `filter.field` names the
 * item field the pills filter on (`tags` for arrays, `difficulty`/`category`
 * for scalars); `?tag=`/`?<field>=` in the URL preselects one.
 * @module feed
 */

const AUTHOR = 'Shushank Singh';
const PAGE_SIZE = 6; // grid cards shown per "Load more", after the lead

/** Escape HTML entities to prevent XSS in dynamic content */
export function esc(str) {
  const el = document.createElement('span');
  el.textContent = str == null ? '' : String(str);
  return el.innerHTML;
}

export function formatDate(iso) {
  return iso
    ? new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
    : '';
}

function pills(items, hrefFor) {
  return (items || []).map(t => hrefFor
    ? `<a class="editorial-pill" href="${hrefFor(t)}">${esc(t)}</a>`
    : `<span class="editorial-pill">${esc(t)}</span>`).join('');
}

const authorRow = () =>
  `<span class="editorial-author"><span class="editorial-avatar" aria-hidden="true">SS</span><span>${esc(AUTHOR)}</span></span>`;

/** Wraps card innards in the shared shell; `lead` gets the cover slot on the right. */
function shell(inner, { lead = false, cover = '', extraClass = '' } = {}) {
  return `
    <article class="feed-card${lead ? ' feed-lead editorial-rule' : ''}${lead && !cover ? ' no-cover' : ''}${extraClass ? ' ' + extraClass : ''}">
      ${!lead && cover ? cover : ''}
      <div class="feed-card-text">${inner}</div>
      ${lead ? cover : ''}
    </article>`;
}

// ---------- card builders ----------

/** A link is real only when it points somewhere; `#` and empty are placeholders. */
const isRealUrl = (url) => typeof url === 'string' && url.length > 1 && url !== '#';

export function postCard(post, { lead = false, heading = 'h2' } = {}) {
  const href = `/blog/post.html?slug=${encodeURIComponent(post.slug)}`;
  const cover = post.coverImage
    ? `<img class="${lead ? 'feed-lead-cover' : 'feed-card-cover'}" src="${encodeURI(post.coverImage)}" alt="" loading="lazy" decoding="async">`
    : '';
  return shell(`
    <p class="editorial-label">${esc(formatDate(post.date))}</p>
    <${heading}><a href="${href}">${esc(post.title)}</a></${heading}>
    ${post.description ? `<p class="feed-card-desc">${esc(post.description)}</p>` : ''}
    ${authorRow()}`, { lead, cover });
}

export function tutorialCard(nb, { lead = false, heading = 'h2' } = {}) {
  const href = `/tutorials/view.html?nb=${encodeURIComponent(nb.slug)}`;
  const meta = [
    nb.difficulty ? esc(nb.difficulty) : '',
    nb.duration ? esc(nb.duration) : '',
    nb.cellCount ? `${esc(nb.cellCount)} cells` : '',
  ].filter(Boolean).join(' · ');
  return shell(`
    <p class="editorial-label">${esc(formatDate(nb.date))}${meta ? ` · ${meta}` : ''}</p>
    <${heading}><a href="${href}">${esc(nb.title)}</a></${heading}>
    ${nb.description ? `<p class="feed-card-desc">${esc(nb.description)}</p>` : ''}
    ${nb.tags?.length ? `<div class="editorial-pills">${pills(nb.tags)}</div>` : ''}`, { lead });
}

export function projectCard(project, { lead = false, heading = 'h2' } = {}) {
  const links = [
    isRealUrl(project.github) ? `<a class="editorial-pill" href="${encodeURI(project.github)}" target="_blank" rel="noopener">View code</a>` : '',
    isRealUrl(project.demo) ? `<a class="editorial-pill" href="${encodeURI(project.demo)}" target="_blank" rel="noopener">Live demo</a>` : '',
  ].filter(Boolean).join('');
  return shell(`
    <p class="editorial-label">${esc(project.category || 'Project')}</p>
    <${heading}>${esc(project.title)}</${heading}>
    ${project.description ? `<p class="feed-card-desc">${esc(project.description)}</p>` : ''}
    <p class="feed-card-stack">${(project.tags || []).map(esc).join(' · ')}</p>
    ${links
      ? `<div class="editorial-pills feed-card-links">${links}</div>`
      : '<p class="feed-card-byline">Code not yet public</p>'}`, { lead, extraClass: 'feed-card-project' });
}

/** Chunk cards into `.feed-row`s of `cols` (each row carries the bleeding rule). */
export function rows(items, card, cols = 2) {
  const out = [];
  for (let i = 0; i < items.length; i += cols) {
    out.push(`<div class="feed-row${cols === 3 ? ' feed-row-3' : ''} editorial-rule">${items.slice(i, i + cols).map(item => card(item)).join('')}</div>`);
  }
  return out.join('');
}

// ---------- listing controller ----------

export async function initFeed({ source, card, filter, searchFields = ['title', 'description'], lead = true, empty }) {
  const feed = document.getElementById('feed');
  const controls = document.getElementById('feed-controls');
  const leadEl = document.getElementById('feed-lead');
  const grid = document.getElementById('feed-grid');
  const more = document.getElementById('feed-more');
  const emptyEl = document.getElementById('blog-empty');
  const emptyTitle = document.getElementById('blog-empty-title');
  const emptyText = document.getElementById('blog-empty-text');
  const tagsEl = document.getElementById('feed-tags');
  const search = document.getElementById('blog-search');

  let items;
  try {
    items = await (await fetch(source)).json();
  } catch {
    items = [];
  }
  if (!items.length) {
    feed.hidden = true;
    if (controls) controls.hidden = true;
    emptyEl.hidden = false;
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const valuesOf = (item) => {
    const v = filter ? item[filter.field] : null;
    return Array.isArray(v) ? v : v ? [v] : [];
  };
  const options = filter
    ? (filter.options || [...new Set(items.flatMap(valuesOf))].sort((a, b) => a.localeCompare(b)))
    : [];
  let active = filter ? (params.get(filter.param || filter.field) || '') : '';
  if (!options.includes(active)) active = '';
  let query = '';
  let shown = PAGE_SIZE;

  if (tagsEl && filter) {
    tagsEl.innerHTML = ['', ...options].map(v =>
      `<button type="button" class="editorial-pill${v === active ? ' active' : ''}" data-filter="${esc(v)}">${v ? esc(v) : 'All'}</button>`
    ).join('');
    tagsEl.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-filter]');
      if (!pill) return;
      active = pill.dataset.filter;
      tagsEl.querySelectorAll('.editorial-pill').forEach(p => p.classList.toggle('active', p === pill));
      shown = PAGE_SIZE;
      const url = new URL(window.location.href);
      const key = filter.param || filter.field;
      if (active) url.searchParams.set(key, active); else url.searchParams.delete(key);
      window.history.replaceState(null, '', url);
      render();
    });
  }

  const visible = () => items.filter(item =>
    (!active || valuesOf(item).includes(active)) &&
    (!query || searchFields.some(f => {
      const v = item[f];
      return Array.isArray(v) ? v.some(x => String(x).toLowerCase().includes(query)) : String(v || '').toLowerCase().includes(query);
    }))
  );

  function render() {
    const list = visible();
    if (!list.length) {
      feed.hidden = true;
      emptyEl.hidden = false;
      emptyTitle.textContent = empty?.noMatchTitle || 'Nothing matches';
      emptyText.textContent = active
        ? `Nothing under "${active}" matches "${query}". Try another filter or clear the search.`
        : `Nothing matches "${query}". Try a different word.`;
      return;
    }
    feed.hidden = false;
    emptyEl.hidden = true;
    const [first, ...rest] = lead ? list : [null, ...list];
    leadEl.innerHTML = first ? card(first, { lead: true }) : '';
    const page = rest.slice(0, shown);
    grid.innerHTML = rows(page, card, 2);
    more.hidden = rest.length <= shown;
  }

  if (search) {
    search.addEventListener('input', (e) => {
      query = e.target.value.toLowerCase().trim();
      shown = PAGE_SIZE;
      render();
    });
  }
  document.getElementById('feed-more-btn').addEventListener('click', () => {
    shown += PAGE_SIZE;
    render();
  });
  render();
  if (window.__lucideInit) window.__lucideInit();
}
