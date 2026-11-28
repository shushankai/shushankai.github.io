/**
 * Flight cursor: replaces the native cursor with a sprite that follows the
 * pointer on a spring and banks into its direction of travel like a plane,
 * holding its heading when the pointer stops. Over links and buttons it turns
 * into a pointing hand; a press squashes it.
 *
 * Only a fine, hovering pointer without reduced motion gets it; touch, reduced
 * motion and no-JS keep the native cursor. CSS decides what shows where: the
 * `--cursor-shape` custom property names the shape (components.css sets 'hand'
 * on everything clickable), and wherever a native cursor is let through (text
 * fields, the footer scatter statement) the sprite steps aside.
 */

// Position spring. Just under critical damping (2 * sqrt(STIFFNESS) ≈ 41), so
// the sprite glides in and lands in about 0.6s with no visible bounce; unlike a
// lerp its velocity only ever bends, which is what makes it feel smooth.
const STIFFNESS = 420; // pull toward the pointer, 1/s²
const DAMPING = 34; // velocity drag, 1/s

// Banking: the heading chases the direction of travel, weighted by speed, so a
// slow drift turns the nose gently and a flick swings it round at once.
const BANK_MIN_SPEED = 1; // px/s; slower than this the heading holds
const BANK_FULL_SPEED = 400; // px/s; from here the heading jumps straight to the travel direction
const TURN_RATE = 12; // 1/s, how fast the nose eases toward the heading

const PRESS_SCALE = 0.82;
const PRESS_RATE = 20; // 1/s

const MAX_FRAME_SECONDS = 0.032; // a stalled frame must not fling the spring

// Both shapes are drawn nose-up. components.css offsets each one so its
// hotspot (arrow tip, fingertip) sits on the sprite's origin, which is where
// the pointer is and what the sprite turns about.
const SHAPES_HTML = `
  <svg class="flight-cursor-shape flight-cursor-arrow" width="24" height="24" viewBox="0 0 24 24">
    <path d="M12 2 19 21 12 17 5 21Z"/>
  </svg>
  <svg class="flight-cursor-shape flight-cursor-hand" width="28" height="29" viewBox="0 0 28 29">
    <path d="M6.84 21.83c-.47-.6-1.05-1.82-2.07-3.34-.58-.83-2.01-2.41-2.45-3.23a2.1 2.1 0 0 1-.25-1.67 2.2 2.2 0 0 1 2.39-1.67c.85.18 1.63.6 2.25 1.2.43.41.82.85 1.18 1.32.27.34.33.47.63.85.3.39.5.77.35.2-.11-.83-.31-2.23-.6-3.48-.21-.95-.26-1.1-.46-1.82s-.32-1.32-.54-2.13c-.2-.8-.35-1.62-.46-2.44a4.7 4.7 0 0 1 .43-3.08c.58-.55 1.44-.7 2.17-.37a4.4 4.4 0 0 1 1.57 2.17c.43 1.07.72 2.19.86 3.33.27 1.67.79 4.1.8 4.6 0-.61-.11-1.91 0-2.5.12-.6.54-1.1 1.12-1.33.5-.15 1.02-.19 1.53-.1.52.1.98.4 1.29.83.38.98.6 2 .63 3.05.04-.91.2-1.82.47-2.7.28-.39.68-.67 1.15-.8.55-.1 1.11-.1 1.66 0 .46.15.85.44 1.14.82.35.88.56 1.82.63 2.77 0 .23.12-.65.48-1.24a1.67 1.67 0 1 1 3.17 1.07v3.77c-.06.97-.2 1.94-.4 2.9-.29.85-.7 1.65-1.2 2.38-.8.9-1.48 1.92-1.98 3.02a6.67 6.67 0 0 0 .03 3.2c-.68.07-1.37.07-2.05 0-.65-.1-1.45-1.4-1.67-1.8a.63.63 0 0 0-1.13 0c-.37.64-1.18 1.79-1.75 1.85-1.12.14-3.42 0-5.23 0 0 0 .3-1.66-.39-2.27-.68-.6-1.38-1.3-1.9-1.76l-1.4-1.6Z"/>
    <path class="flight-cursor-crease" d="M20.65 22.3v-6.24c0-.38-.31-.68-.7-.68-.37 0-.68.3-.68.68v6.23c0 .38.3.68.69.68.38 0 .69-.3.69-.68ZM17.2 22.3l-.04-6.25a.67.67 0 1 0-1.34.01l.04 6.24a.67.67 0 1 0 1.34 0ZM12.37 16.07l.04 6.22c0 .38.3.68.67.68.37 0 .67-.3.67-.68l-.04-6.23c0-.38-.3-.68-.67-.68-.37 0-.67.31-.67.69Z"/>
  </svg>`;

/** Map any angle in degrees onto [-180, 180), so a turn always takes the short way round. */
function shortestTurn(degrees) {
  return (((degrees % 360) + 540) % 360) - 180;
}

/** Which shape the sprite shows over `target`: its `--cursor-shape`, or 'none' where a native cursor shows. */
function shapeOver(target) {
  if (!(target instanceof Element)) return 'none';
  const style = window.getComputedStyle(target);
  if (style.cursor !== 'none') return 'none';
  return style.getPropertyValue('--cursor-shape').trim() || 'arrow';
}

/**
 * Mount the flight cursor on the page, or do nothing on touch and
 * reduced-motion setups. Call once; it lives for the page's lifetime.
 * @returns {void}
 */
export function initFlightCursor() {
  const canHover = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  const reducesMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!canHover || reducesMotion) return;

  const sprite = document.createElement('div');
  sprite.className = 'flight-cursor';
  sprite.dataset.shape = 'none';
  sprite.setAttribute('aria-hidden', 'true');
  sprite.innerHTML = SHAPES_HTML;
  document.body.appendChild(sprite);

  const pointer = { x: 0, y: 0 };
  const position = { x: 0, y: 0 };
  const velocity = { x: 0, y: 0 };
  let heading = 0; // deg, unwrapped: where the nose is headed
  let lean = 0; // deg: where the nose points this frame
  let scale = 1;
  let scaleTarget = 1;
  let isTracking = false; // false until the pointer is first seen in the window
  let frame = 0;
  let lastTime = 0;

  const tick = (now) => {
    const dt = Math.min(MAX_FRAME_SECONDS, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    velocity.x += ((pointer.x - position.x) * STIFFNESS - velocity.x * DAMPING) * dt;
    velocity.y += ((pointer.y - position.y) * STIFFNESS - velocity.y * DAMPING) * dt;
    position.x += velocity.x * dt;
    position.y += velocity.y * dt;

    const speed = Math.hypot(velocity.x, velocity.y);
    if (speed > BANK_MIN_SPEED) {
      const travel = (Math.atan2(velocity.y, velocity.x) * 180) / Math.PI + 90;
      heading += shortestTurn(travel - heading) * Math.min(1, speed / BANK_FULL_SPEED);
    }
    lean += (heading - lean) * (1 - Math.exp(-dt * TURN_RATE));
    scale += (scaleTarget - scale) * (1 - Math.exp(-dt * PRESS_RATE));

    sprite.style.transform =
      `translate3d(${position.x}px, ${position.y}px, 0) rotate(${lean.toFixed(2)}deg) scale(${scale.toFixed(3)})`;

    const isSettled =
      speed < 0.5 &&
      Math.abs(pointer.x - position.x) < 0.05 &&
      Math.abs(pointer.y - position.y) < 0.05 &&
      Math.abs(heading - lean) < 0.05 &&
      Math.abs(scaleTarget - scale) < 0.003;
    frame = isSettled ? 0 : requestAnimationFrame(tick);
  };

  const wake = () => {
    if (frame) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(tick);
  };

  document.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType === 'touch') return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      // Arriving in the window: appear at the pointer instead of flying in from where it left.
      // The native cursor is hidden only now, so a fresh page keeps it until the mouse moves.
      if (!isTracking) {
        isTracking = true;
        document.documentElement.classList.add('has-flight-cursor');
        position.x = pointer.x;
        position.y = pointer.y;
        velocity.x = velocity.y = 0;
        sprite.dataset.shape = shapeOver(event.target);
      }
      wake();
    },
    { passive: true },
  );

  document.addEventListener('pointerover', (event) => {
    if (isTracking && event.pointerType !== 'touch') sprite.dataset.shape = shapeOver(event.target);
  });

  // No relatedTarget means the pointer left the window.
  document.addEventListener('pointerout', (event) => {
    if (event.relatedTarget) return;
    isTracking = false;
    sprite.dataset.shape = 'none';
  });

  const setPressed = (isPressed) => {
    scaleTarget = isPressed ? PRESS_SCALE : 1;
    wake();
  };
  document.addEventListener('pointerdown', () => setPressed(true));
  document.addEventListener('pointerup', () => setPressed(false));
  document.addEventListener('pointercancel', () => setPressed(false));
}
