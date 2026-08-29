/**
 * @file Layered parallax for the landing hero.
 * @description Drives the cut-out layers of the Wanderer collage from two
 * inputs — pointer position and scroll progress through the hero. Each layer
 * declares its own depth in markup (`data-depth`) and how far it drifts as the
 * hero scrolls away (`data-rise`), so re-ordering or adding a layer is an HTML
 * change with no JS edit. The hero's own title is one of those layers, which
 * is why the near rocks and the figure render in front of it.
 *
 * Pointer offset is lerped rather than applied directly, matching the viscous
 * feel of `three-setup.js`. Distant layers lag the page on scroll and near
 * layers lead it, which is what separates the planes as you move down.
 *
 * The image layers are decorative (`alt=""`), but the stage itself is not
 * `aria-hidden`, because the real <h1> lives inside it. Without JS the collage
 * renders as a static composition with the title in place.
 * @module wanderer-parallax
 */

/** Peak pointer displacement in px, before each layer's depth scales it. */
const POINTER_RANGE = 130;

/** Fraction of pointer distance closed per frame. Lower drags more. */
const POINTER_LERP = 0.055;

/** Below this the pointer is treated as settled and the loop can idle. */
const SETTLE_EPSILON = 0.02;

/**
 * Headroom so parallax translation never exposes a layer edge. Applied here
 * rather than as a CSS `scale`, because a standalone `scale` property plus a
 * JS-written `transform` is two competing sources of truth for the same box.
 * Elements that are not full-bleed images opt out with `data-overscale="1"` —
 * inflating type by 16% is not headroom, it is a size change.
 */
const OVERSCALE = 1.16;

/**
 * Read a layer's tuning from markup once, so the loop never touches the DOM
 * for anything but writing transforms.
 */
function readLayers(stage) {
  return [...stage.querySelectorAll('[data-depth]')].map((el) => ({
    el,
    depth: parseFloat(el.dataset.depth) || 0,
    rise: parseFloat(el.dataset.rise) || 0,
    scale: parseFloat(el.dataset.overscale) || OVERSCALE,
  }));
}

export function initWandererParallax() {
  const hero = document.querySelector('.hero-wanderer');
  const stage = hero && hero.querySelector('.wanderer-stage');
  if (!stage) return;

  const layers = readLayers(stage);
  if (!layers.length) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Target vs. current pointer offset, in normalized -1..1 space.
  const target = { x: 0, y: 0 };
  const current = { x: 0, y: 0 };
  let scrollProgress = 0;
  let heroHeight = hero.offsetHeight || 1;
  let frame = 0;
  let inView = true;

  function paint() {
    const px = current.x * POINTER_RANGE;
    const py = current.y * POINTER_RANGE;
    for (const { el, depth, rise, scale } of layers) {
      const x = px * depth;
      const y = py * depth + scrollProgress * rise * heroHeight;
      el.style.transform =
        `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale})`;
    }
  }

  function readScroll() {
    // 0 at the top of the hero, 1 once it has scrolled fully out of view.
    const top = hero.getBoundingClientRect().top;
    scrollProgress = Math.min(1, Math.max(0, -top / heroHeight));
  }

  function tick() {
    frame = 0;
    current.x += (target.x - current.x) * POINTER_LERP;
    current.y += (target.y - current.y) * POINTER_LERP;
    paint();

    const moving =
      Math.abs(target.x - current.x) > SETTLE_EPSILON ||
      Math.abs(target.y - current.y) > SETTLE_EPSILON;
    if (inView && moving) frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (!frame && inView && !reduceMotion.matches) frame = requestAnimationFrame(tick);
  }

  function onPointerMove(event) {
    if (reduceMotion.matches) return;
    target.x = (event.clientX / window.innerWidth) * 2 - 1;
    target.y = (event.clientY / window.innerHeight) * 2 - 1;
    wake();
  }

  function onPointerLeave() {
    target.x = 0;
    target.y = 0;
    wake();
  }

  function onScroll() {
    if (reduceMotion.matches) return;
    readScroll();
    // Scroll needs a repaint even when the pointer is settled.
    if (!frame) {
      frame = requestAnimationFrame(() => {
        frame = 0;
        paint();
      });
    }
  }

  function onResize() {
    heroHeight = hero.offsetHeight || 1;
    readScroll();
    paint();
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize);
  document.addEventListener('pointerleave', onPointerLeave, { passive: true });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      (entries) => {
        inView = entries[0].isIntersecting;
        if (inView) wake();
        else if (frame) {
          cancelAnimationFrame(frame);
          frame = 0;
        }
      },
      { rootMargin: '100px' }
    ).observe(hero);
  }

  reduceMotion.addEventListener('change', (event) => {
    if (!event.matches) return;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    // Back to the authored position, each element's own headroom kept.
    for (const { el, scale } of layers) el.style.transform = `scale(${scale})`;
  });

  stage.classList.add('is-live');
  onResize();
}
