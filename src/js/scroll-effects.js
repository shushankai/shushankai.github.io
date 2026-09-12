/**
 * @file Scroll Effects — all scroll-related behaviors consolidated.
 * @description Manages IntersectionObserver-based scroll animations, header
 * hide/show, reading progress bar, and TOC active state highlighting.
 * Falls back gracefully when IntersectionObserver is unavailable.
 * @module scroll-effects
 */

/** Pixels user must scroll before header hides on downward scroll */
const HEADER_HIDE_THRESHOLD = 80;

/** Offset in pixels for smooth-scroll TOC navigation */
const SCROLL_OFFSET = 100;

/** Scroll position (in px) at which TOC heading is considered "current" */
const TOC_ACTIVE_OFFSET = 120;

/** How long a scripted scroll (outline click, hash jump) keeps the header from hiding, ms. */
const SCRIPTED_SCROLL_GRACE = 900;

/** Date.now() until which scrolling counts as scripted rather than the reader's. */
let scriptedScrollUntil = 0;

/**
 * Tell the header the next scroll is the page's doing (an anchor jump after
 * async content lands, an outline click), so it stays visible instead of hiding.
 * @returns {void}
 */
export function markScriptedScroll() {
  scriptedScrollUntil = Date.now() + SCRIPTED_SCROLL_GRACE;
}

/**
 * Initialize scroll-triggered reveal animations using IntersectionObserver.
 * Elements with `[data-animate]` are observed and get `.is-visible` when in view.
 * Stagger containers (`[data-stagger]`) reveal all children together.
 * Falls back to showing all elements immediately if IntersectionObserver is missing.
 * @returns {void}
 */
export function initScrollAnimations() {
  const animatedElements = document.querySelectorAll('[data-animate]');
  if (animatedElements.length === 0) return;

  // Signal CSS that JS has initialized — disables the 1.5s reveal fallback
  document.documentElement.classList.add('animations-ready');

  // Fallback: show all elements immediately if IntersectionObserver is unavailable
  if (!('IntersectionObserver' in window)) {
    animatedElements.forEach(el => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.1, rootMargin: '0px 0px -60px 0px' }
  );

  animatedElements.forEach(el => observer.observe(el));

  // Safety net: after a frame, reveal any elements already in the viewport
  // that the IntersectionObserver may have missed on initial load
  requestAnimationFrame(() => {
    animatedElements.forEach(el => {
      if (el.classList.contains('is-visible')) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        el.classList.add('is-visible');
        observer.unobserve(el);
      }
    });
  });

  // Stagger containers: observe parent so all children reveal together
  // (prevents last children from staying invisible if outside rootMargin)
  const staggerParents = document.querySelectorAll('[data-stagger]');
  const staggerObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.querySelectorAll('[data-animate]').forEach(child => {
            child.classList.add('is-visible');
            observer.unobserve(child);
          });
          staggerObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.01, rootMargin: '0px 0px 80px 0px' }
  );
  staggerParents.forEach(el => staggerObserver.observe(el));

  // Rainbow dividers get their own observer with higher threshold
  const dividers = document.querySelectorAll('.rainbow-divider');
  const dividerObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          dividerObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.5 }
  );
  dividers.forEach(el => dividerObserver.observe(el));
}

/**
 * Drive the site header's scroll states: `.is-hidden` while scrolling down past
 * HEADER_HIDE_THRESHOLD (back on any upward scroll), and on a `[data-overlay]`
 * header `.is-solid` once the page's `.hero` has scrolled out from under it.
 * @returns {void}
 */
export function initHeaderScroll() {
  const header = document.querySelector('.site-header');
  if (!header) return;

  const overlaidHero = header.hasAttribute('data-overlay') ? document.querySelector('.hero') : null;
  let lastScrollY = window.scrollY;
  let ticking = false;

  const update = () => {
    const y = window.scrollY;
    // A jump the page made for the reader (outline click, #hash) must not take the bar away.
    const readerScrolledDown = y > lastScrollY && Date.now() > scriptedScrollUntil;
    header.classList.toggle('is-hidden', y > HEADER_HIDE_THRESHOLD && readerScrolledDown);
    if (overlaidHero) {
      header.classList.toggle('is-solid', overlaidHero.getBoundingClientRect().bottom <= header.offsetHeight);
    }
    lastScrollY = y;
    ticking = false;
  };

  window.addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(update);
      ticking = true;
    }
  }, { passive: true });
  window.addEventListener('hashchange', markScriptedScroll);
  update();
}

/**
 * Initialize the reading progress bar (for blog posts and tutorials).
 * Updates the width of `.reading-progress` based on scroll position.
 * @returns {void}
 */
export function initReadingProgress() {
  const progressBar = document.querySelector('.reading-progress');
  if (!progressBar) return;

  window.addEventListener('scroll', () => {
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const scrolled = Math.min(window.scrollY / docHeight, 1);
    progressBar.style.transform = `scaleX(${scrolled})`;
  });
}

/**
 * Initialize TOC active-link highlighting based on scroll position.
 * Highlights the last heading that scrolled past the offset threshold.
 * @returns {void}
 */
export function initTocHighlight() {
  const tocLinks = document.querySelectorAll('.toc-link');
  if (tocLinks.length === 0) return;

  const headings = [];
  tocLinks.forEach(link => {
    const id = link.getAttribute('href')?.slice(1);
    if (id) {
      const heading = document.getElementById(id);
      if (heading) headings.push({ el: heading, link });
    }
  });

  if (headings.length === 0) return;

  const update = () => {
    let current = headings[0];
    for (const h of headings) {
      if (h.el.getBoundingClientRect().top <= TOC_ACTIVE_OFFSET) {
        current = h;
      }
    }
    tocLinks.forEach(l => l.classList.remove('active'));
    current.link.classList.add('active');
  };

  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('hashchange', () => requestAnimationFrame(update));
  update();
}

/**
 * Initialize smooth scroll for TOC links.
 * Scrolls to the target heading with a fixed offset for the fixed header.
 * @returns {void}
 */
export function initSmoothScroll() {
  const tocLinks = document.querySelectorAll('.toc-link');
  tocLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      markScriptedScroll();
      const targetId = link.getAttribute('href').slice(1);
      const target = document.getElementById(targetId);
      if (target) {
        const elementPosition = target.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.scrollY - SCROLL_OFFSET;
        window.scrollTo({ top: offsetPosition, behavior: 'smooth' });
      }
    });
  });
}
