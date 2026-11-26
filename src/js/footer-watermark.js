/**
 * Footer statement rendered as a halftone dot field that scatters away from the
 * pointer and springs back.
 *
 * The CSS in components.css already paints the statement as a dotted grid via
 * background-clip, which is what ships when this module never runs (no JS, no
 * canvas, reduced motion). When it does run it takes over: the text fill is
 * hidden and an overlay canvas draws the same glyphs as individual dots.
 *
 * Sampling reproduces the element's own layout — computed font, content-box
 * width, greedy word wrap — so the dots land exactly where the CSS text sat.
 */

const DOT_PITCH_RATIO = 0.055; // dot spacing as a fraction of font size
const DOT_PITCH_MIN = 4; // px, keeps the field from oversampling at small type
const DOT_RADIUS_RATIO = 0.26; // dot radius as a fraction of pitch
const ALPHA_COVERAGE_MIN = 0.5; // glyph coverage needed to seed a dot

// Reach and brightness ramp are expressed against font size so the scatter
// feels the same at 6rem on a desktop and at 8vw on a phone. The reach stays
// under one em so the disturbance reads as local to the cursor.
const REPEL_RADIUS_RATIO = 0.6;
const HOVER_TOLERANCE_RATIO = 0.12; // slack around the ink before it engages
const REPEL_STRENGTH = 3.2; // outward acceleration at the pointer
const SPRING = 0.055; // pull back toward home
const DAMPING = 0.88; // velocity retained per frame
const SETTLE_EPSILON = 0.01; // below this the field is considered at rest

const REST_ALPHA = 0.2;
const LIT_ALPHA = 0.8;
const LIT_DISTANCE_RATIO = 0.145; // displacement that reaches full brightness

const EMPTY_FIELD = { dots: [], radius: 1, fontSize: 0, bounds: null };

/**
 * Wrap `text` greedily to `maxWidth` using the context's current font.
 */
function wrapLines(ctx, text, maxWidth) {
  const lines = [];
  let line = '';

  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);

  return lines;
}

/**
 * Draw the statement into an offscreen canvas and return one dot per filled
 * grid cell, in CSS pixels relative to the element's padding box.
 */
function sampleDots(el, width, height) {
  const styles = window.getComputedStyle(el);
  const fontSize = parseFloat(styles.fontSize);
  const text = el.textContent.trim();
  if (!fontSize || !text || width <= 0 || height <= 0) return EMPTY_FIELD;

  const probe = document.createElement('canvas');
  probe.width = Math.ceil(width);
  probe.height = Math.ceil(height);
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  if (!ctx) return EMPTY_FIELD;

  ctx.font = `${styles.fontWeight} ${fontSize}px ${styles.fontFamily}`;
  ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = styles.letterSpacing;
  ctx.fillStyle = '#fff';

  const lineHeight = parseFloat(styles.lineHeight) || fontSize * 1.05;
  const wraps = !/^(nowrap|pre)$/.test(styles.whiteSpace);
  const lines = wraps ? wrapLines(ctx, text, width) : [text];

  // Match the browser's half-leading and text-align so the dots land exactly
  // where the CSS text sat.
  const halfLeading = (lineHeight - fontSize) / 2;
  const align = styles.textAlign;
  lines.forEach((line, i) => {
    const slack = width - ctx.measureText(line).width;
    let x = 0;
    if (align === 'center') x = slack / 2;
    else if (align === 'right' || align === 'end') x = slack;
    ctx.fillText(line, x, halfLeading + i * lineHeight + fontSize * 0.8);
  });

  const pitch = Math.max(DOT_PITCH_MIN, fontSize * DOT_PITCH_RATIO);
  const pixels = ctx.getImageData(0, 0, probe.width, probe.height).data;
  const dots = [];
  const bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };

  for (let y = pitch / 2; y < height; y += pitch) {
    for (let x = pitch / 2; x < width; x += pitch) {
      const px = Math.floor(x);
      const py = Math.floor(y);
      const alpha = pixels[(py * probe.width + px) * 4 + 3] / 255;
      if (alpha < ALPHA_COVERAGE_MIN) continue;
      dots.push({ hx: x, hy: y, x, y, vx: 0, vy: 0 });
      if (x < bounds.minX) bounds.minX = x;
      if (x > bounds.maxX) bounds.maxX = x;
      if (y < bounds.minY) bounds.minY = y;
      if (y > bounds.maxY) bounds.maxY = y;
    }
  }

  return {
    dots,
    radius: Math.max(0.75, pitch * DOT_RADIUS_RATIO),
    fontSize,
    bounds: dots.length ? bounds : null,
  };
}

export function initFooterWatermark() {
  const el = document.querySelector('.footer-brand-watermark');
  if (!el) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduceMotion.matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'footer-brand-watermark-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  el.appendChild(canvas);
  el.classList.add('is-scatter-field');

  let dots = [];
  let dotRadius = 1;
  let repelRadius = 0;
  let inkBounds = null;
  let hoverTolerance = 0;
  let litDistance = 1;
  let width = 0;
  let height = 0;
  let frame = 0;
  let inView = false;
  const pointer = { x: 0, y: 0, active: false };

  function measure() {
    const rect = el.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    if (width <= 0 || height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sampled = sampleDots(el, width, height);
    dots = sampled.dots;
    dotRadius = sampled.radius;
    repelRadius = sampled.fontSize * REPEL_RADIUS_RATIO;
    inkBounds = sampled.bounds;
    hoverTolerance = sampled.fontSize * HOVER_TOLERANCE_RATIO;
    litDistance = Math.max(1, sampled.fontSize * LIT_DISTANCE_RATIO);
  }

  function paint() {
    ctx.clearRect(0, 0, width, height);
    if (!dots.length) return;
    // Read per paint, so the dots always match the current theme's ink.
    const ink = window.getComputedStyle(document.documentElement).getPropertyValue('--surface-ink-rgb').trim();

    // One path per brightness bucket keeps this to a handful of fills instead
    // of one per dot.
    const buckets = new Map();
    for (const dot of dots) {
      const dx = dot.x - dot.hx;
      const dy = dot.y - dot.hy;
      const shift = Math.min(1, Math.hypot(dx, dy) / litDistance);
      const bucket = Math.round(shift * 8);
      if (!buckets.has(bucket)) buckets.set(bucket, []);
      buckets.get(bucket).push(dot);
    }

    for (const [bucket, members] of buckets) {
      const alpha = REST_ALPHA + (LIT_ALPHA - REST_ALPHA) * (bucket / 8);
      ctx.fillStyle = `rgba(${ink}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      for (const dot of members) {
        ctx.moveTo(dot.x + dotRadius, dot.y);
        ctx.arc(dot.x, dot.y, dotRadius, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  /** Advance the spring/repel simulation. Returns true while still moving. */
  function step() {
    let moving = false;

    for (const dot of dots) {
      let ax = (dot.hx - dot.x) * SPRING;
      let ay = (dot.hy - dot.y) * SPRING;

      if (pointer.active) {
        const dx = dot.x - pointer.x;
        const dy = dot.y - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist < repelRadius) {
          // Falloff is squared so the scatter has a soft edge, and the tiny
          // epsilon keeps a dot sitting exactly under the cursor from blowing up.
          const falloff = 1 - dist / repelRadius;
          const push = (falloff * falloff * REPEL_STRENGTH) / (dist + 0.001);
          ax += dx * push;
          ay += dy * push;
        }
      }

      dot.vx = (dot.vx + ax) * DAMPING;
      dot.vy = (dot.vy + ay) * DAMPING;
      dot.x += dot.vx;
      dot.y += dot.vy;

      if (
        Math.abs(dot.vx) > SETTLE_EPSILON ||
        Math.abs(dot.vy) > SETTLE_EPSILON ||
        Math.abs(dot.x - dot.hx) > SETTLE_EPSILON ||
        Math.abs(dot.y - dot.hy) > SETTLE_EPSILON
      ) {
        moving = true;
      }
    }

    return moving;
  }

  function tick() {
    frame = 0;
    const moving = step();
    paint();
    // Idle when the field is at rest and nothing is pushing it.
    if (inView && (moving || pointer.active)) frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (!frame && inView) frame = requestAnimationFrame(tick);
  }

  function onPointerMove(event) {
    const rect = el.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    // Gate on the ink box, not the element box: the statement is centered in a
    // full-width block, so the empty margins beside it must not trigger.
    pointer.active =
      !!inkBounds &&
      pointer.x > inkBounds.minX - hoverTolerance &&
      pointer.x < inkBounds.maxX + hoverTolerance &&
      pointer.y > inkBounds.minY - hoverTolerance &&
      pointer.y < inkBounds.maxY + hoverTolerance;
    wake();
  }

  function onPointerLeave() {
    pointer.active = false;
    wake();
  }

  const footer = el.closest('.footer') || el;
  footer.addEventListener('pointermove', onPointerMove, { passive: true });
  footer.addEventListener('pointerleave', onPointerLeave, { passive: true });

  // The theme toggle swaps the ink token; a field at rest has no frame coming, so repaint now.
  new window.MutationObserver(paint).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      entries => {
        inView = entries[0].isIntersecting;
        if (inView) {
          if (!dots.length) measure();
          wake();
        } else if (frame) {
          cancelAnimationFrame(frame);
          frame = 0;
        }
      },
      { rootMargin: '200px' },
    ).observe(el);
  } else {
    inView = true;
  }

  if ('ResizeObserver' in window) {
    let settled = false;
    new ResizeObserver(() => {
      // Skip the observer's initial call; measure() below already ran.
      if (!settled) {
        settled = true;
        return;
      }
      measure();
      paint();
    }).observe(el);
  }

  reduceMotion.addEventListener('change', event => {
    if (!event.matches) return;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    el.classList.remove('is-scatter-field');
    canvas.remove();
  });

  // Metrics are wrong until the mono webfont actually lands.
  const ready = document.fonts ? document.fonts.ready : Promise.resolve();
  ready.then(() => {
    measure();
    paint();
  });
}
