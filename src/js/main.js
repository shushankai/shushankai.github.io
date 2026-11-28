/**
 * @file Main entry point — orchestrates all site modules.
 * @description Initializes Lucide icons, the site header and theme, the flight cursor, scroll effects,
 * the about-page helix (lazy-loaded), and code copy handlers. Registers global error
 * handlers for graceful degradation.
 * @module main
 */

import { icons, createElement } from 'lucide';
import { initFooterWatermark } from './footer-watermark.js';
import { initFlightCursor } from './flight-cursor.js';
import {
  initScrollAnimations,
  initReadingProgress,
  initTocHighlight,
  initSmoothScroll,
  initHeaderScroll,
} from './scroll-effects.js';

// ========== GLOBAL ERROR HANDLERS ==========

/** Catch uncaught errors to prevent full page breakage */
window.addEventListener('error', (e) => {
  console.error('[sushi.lab] Uncaught error:', e.message, e.filename, e.lineno);
});

/** Catch unhandled promise rejections (e.g. fetch failures) */
window.addEventListener('unhandledrejection', (e) => {
  console.error('[sushi.lab] Unhandled rejection:', e.reason);
});

// ========== LUCIDE ICONS ==========

/**
 * Convert a kebab-case string to PascalCase (e.g. "arrow-right" -> "ArrowRight").
 * @param {string} str - Kebab-case string.
 * @returns {string} PascalCase string.
 */
function toPascalCase(str) {
  return str.replace(/(^|-)([a-z])/g, (_, _sep, c) => c.toUpperCase());
}

/**
 * Initialize Lucide icons by replacing all `[data-lucide]` elements with SVGs.
 * @returns {void}
 */
function initLucideIcons() {
  const elements = document.querySelectorAll('[data-lucide]');
  elements.forEach(element => {
    const name = element.getAttribute('data-lucide');
    const iconName = toPascalCase(name);
    const iconNode = icons[iconName];
    if (!iconNode) return;

    const attrs = {};
    for (const attr of element.attributes) {
      if (attr.name !== 'data-lucide') {
        attrs[attr.name] = attr.value;
      }
    }

    const svg = createElement(iconNode, {
      'aria-hidden': 'true',
      ...attrs,
      class: `lucide lucide-${name}${attrs.class ? ' ' + attrs.class : ''}`,
    });
    element.parentNode?.replaceChild(svg, element);
  });
}

// Expose for dynamic re-init (tutorials, blog post pages, etc.)
window.__lucideInit = initLucideIcons;

// ========== THEME TOGGLE ==========

/**
 * Wire the header's theme button. public/theme-init.js already set
 * `<html data-theme>` before paint; this persists the reader's choice and
 * follows the system scheme only while no choice is stored.
 * @returns {void}
 */
function initThemeToggle() {
  const root = document.documentElement;
  const buttons = document.querySelectorAll('[data-theme-toggle]');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const scheme = window.matchMedia('(prefers-color-scheme: dark)');

  const apply = (theme) => {
    root.dataset.theme = theme;
    // Browser chrome takes the page surface, so it follows variables.css with no second copy.
    const surface = window.getComputedStyle(root).getPropertyValue('--surface').trim();
    if (themeColor && surface) themeColor.content = surface;
    buttons.forEach(b => b.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'));
  };
  apply(root.dataset.theme === 'dark' ? 'dark' : 'light');

  buttons.forEach(button => {
    button.addEventListener('click', () => {
      const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      apply(next);
      try { window.localStorage.setItem('sushi-theme', next); } catch { /* private mode */ }
    });
  });

  scheme.addEventListener('change', (e) => {
    let stored = null;
    try { stored = window.localStorage.getItem('sushi-theme'); } catch { /* private mode */ }
    if (!stored) apply(e.matches ? 'dark' : 'light');
  });
}

// ========== INITIALIZATION ==========

document.addEventListener('DOMContentLoaded', () => {
  initLucideIcons();
  initThemeToggle();
  initFlightCursor();
  initHeaderScroll();
  initScrollAnimations();
  initReadingProgress();
  initSmoothScroll();
  initTocHighlight();
  initFooterWatermark();

  // Lazy-load the Three.js helix only where its container exists (about page)
  const dnaCanvas = document.getElementById('dna-canvas');
  if (dnaCanvas) {
    import('./dna-helix.js')
      .then(({ initDnaHelix }) => {
        if (!initDnaHelix(dnaCanvas)) {
          dnaCanvas.style.display = 'none';
        }
      })
      .catch(() => {
        dnaCanvas.style.display = 'none';
      });
  }

});

// ========== CODE COPY BUTTON (global event delegation) ==========

document.addEventListener('click', (e) => {
  const copyBtn = e.target.closest('.code-copy-btn');
  if (!copyBtn) return;

  const codeBlock = copyBtn.closest('.code-block');
  const code = codeBlock?.querySelector('code')?.textContent;
  if (!code) return;

  const onSuccess = () => {
    const original = copyBtn.innerHTML;
    // Icon-only buttons (blog code blocks) declare their own "copied" glyph.
    copyBtn.innerHTML = copyBtn.dataset.copiedHtml || 'Copied!';
    copyBtn.classList.add('copied');
    setTimeout(() => {
      copyBtn.innerHTML = original;
      copyBtn.classList.remove('copied');
    }, 2000);
  };

  // Use Clipboard API if available, fall back to execCommand
  if (navigator.clipboard) {
    navigator.clipboard.writeText(code).then(onSuccess).catch(() => {});
  } else {
    const textarea = document.createElement('textarea');
    textarea.value = code;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      onSuccess();
    } catch { /* ignore */ }
    document.body.removeChild(textarea);
  }
});
