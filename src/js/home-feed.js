/**
 * @file Home feed — fills the "Latest Articles", "Tutorials" and "Recent Work"
 * rows on the home page from the same JSON the listing pages use, so a new post
 * or notebook shows up on the home page without hand-editing cards.
 * @module home-feed
 */
import { postCard, tutorialCard, projectCard, rows } from './feed.js';

const SECTIONS = [
  { id: 'home-posts', source: '/blog/_posts.json', card: postCard, count: 2 },
  { id: 'home-tutorials', source: '/tutorials/_notebooks.json', card: tutorialCard, count: 2 },
  { id: 'home-projects', source: '/projects.json', card: projectCard, count: 2 },
];

async function fill({ id, source, card, count }) {
  const target = document.getElementById(id);
  if (!target) return;
  try {
    const items = (await (await fetch(source)).json()).slice(0, count);
    // Cards sit under the section's h2, so their titles step down to h3
    target.innerHTML = items.length ? rows(items, item => card(item, { heading: 'h3' }), 2) : '';
    target.closest('section').hidden = items.length === 0;
  } catch {
    target.closest('section').hidden = true;
  }
}

Promise.all(SECTIONS.map(fill)).then(() => {
  if (window.__lucideInit) window.__lucideInit();
});
