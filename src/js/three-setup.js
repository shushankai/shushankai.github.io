/**
 * @file Three.js Fluid Gradient — shader-based animated background.
 * @description Creates a full-screen fluid gradient effect using Three.js with
 * custom GLSL shaders. Features simplex noise for organic movement, triple domain
 * warping for viscous fluid simulation, mouse-reactive displacement, and an
 * 8-color cycling palette. Includes WebGL detection and reduced-motion support.
 * @module three-setup
 */

import {
  Scene,
  OrthographicCamera,
  WebGLRenderer,
  Vector2,
  Color,
  PlaneGeometry,
  ShaderMaterial,
  Mesh,
} from 'three';

import { FIELD_NOISE_GLSL, FIELD_WARP_GLSL } from './field-glsl.js';

/** Time increment per animation frame (controls overall animation speed) */
const TIME_INCREMENT = 0.0004;

/** Mouse interpolation speed (lower = more viscous lag) */
const MOUSE_LERP_SPEED = 0.03;

// ========== GLSL SHADERS ==========

/**
 * Vertex Shader — passes UV coordinates to the fragment shader.
 * Uses a fullscreen quad (PlaneGeometry(2,2)) so position maps directly to clip space.
 */
const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

/**
 * Fragment Shader — generates the fluid gradient effect.
 *
 * Algorithm overview:
 * 1. Simplex Noise: 3D simplex noise (Ashima Arts implementation) generates organic,
 *    continuous noise values. Uses tetrahedral decomposition of 3D space for efficiency.
 *
 * 2. Domain Warping: Three layers of domain warping create the viscous fluid appearance:
 *    - Layer 1 (slow, large-scale): Overall flow direction
 *    - Layer 2 (medium): Viscous folding patterns
 *    - Layer 3 (fine): Detailed tendrils and wisps
 *    Each layer uses the previous layer's output as input coordinates.
 *
 * 3. Color Blending: Two independent noise fields (n1, n2) sample from an 8-color
 *    palette with time-varying offsets. A cross-mix noise blends between them
 *    for rich, non-repetitive color transitions.
 *
 * 4. Mouse Interaction: Gaussian falloff around mouse position displaces UV coordinates
 *    and brightens the noise values, creating a subtle "push" effect.
 *
 * Uniforms:
 * - u_time: Accumulated time (incremented by TIME_INCREMENT per frame)
 * - u_resolution: Canvas dimensions in pixels (for aspect ratio correction)
 * - u_mouse: Normalized mouse position (0..1, y-flipped for WebGL convention)
 * - u_colors[8]: The 8-color palette as vec3 RGB values
 */
const fragmentShader = /* glsl */ `
  precision highp float;

  uniform float u_time;
  uniform vec2 u_resolution;
  uniform vec2 u_mouse;
  uniform vec3 u_colors[8];

  varying vec2 vUv;

${FIELD_NOISE_GLSL}
${FIELD_WARP_GLSL}

  void main() {
    vec2 uv = vUv;
    float aspect = u_resolution.x / u_resolution.y;
    uv.x *= aspect;

    float t = u_time;

    // --- Mouse interaction ---
    // Gaussian falloff around mouse position creates a soft "push" effect
    vec2 mouseUV = u_mouse;
    mouseUV.x *= aspect;
    float mouseDist = length(uv - mouseUV);
    float mouseInfluence = exp(-mouseDist * mouseDist * 6.0) * 0.25;
    vec2 mouseDisplace = normalize(uv - mouseUV + 0.001) * mouseInfluence * 0.3;

    // --- The shared field: three folds of domain warping ---
    vec2 tripleWarped = warpDomain(uv, t, mouseDisplace);

    // Slowly rotating coordinate adds extra organic movement
    vec2 rotUV = rotate2D(tripleWarped - 0.5, t * 0.15) + 0.5;

    // --- Multi-octave noise for color channel separation ---
    // Channel 1: 4 octaves at different scales and speeds
    float n1 = 0.0;
    n1 += snoise(vec3(tripleWarped * 0.5, t * 0.25)) * 0.5;
    n1 += snoise(vec3(tripleWarped * 1.2, t * 0.5 + 10.0)) * 0.3;
    n1 += snoise(vec3(tripleWarped * 2.5, t * 0.9 + 20.0)) * 0.15;
    n1 += snoise(vec3(tripleWarped * 4.0, t * 1.2 + 30.0)) * 0.05;
    n1 = n1 * 0.5 + 0.5; // Remap from [-1,1] to [0,1]

    // Channel 2: independent noise using rotated coordinates
    float n2 = 0.0;
    n2 += snoise(vec3(rotUV * 0.6, t * 0.3 + 500.0)) * 0.5;
    n2 += snoise(vec3(rotUV * 1.4, t * 0.55 + 510.0)) * 0.3;
    n2 += snoise(vec3(rotUV * 2.8, t * 0.85 + 520.0)) * 0.15;
    n2 += snoise(vec3(rotUV * 4.5, t * 1.1 + 530.0)) * 0.05;
    n2 = n2 * 0.5 + 0.5;

    // Mouse brightening on both channels
    n1 += mouseInfluence * 0.6;
    n2 += mouseInfluence * 0.4;

    // --- 8-color palette cycling ---
    // Time-varying offset makes colors cycle continuously
    float paletteShift = t * 0.12;

    // Map noise [0,1] to palette index [0,7]
    float idx1 = n1 * 7.0;
    float idx2 = n2 * 7.0;

    // Shift indices over time for continuous color cycling
    idx1 = mod(idx1 + paletteShift, 7.0);
    idx2 = mod(idx2 + paletteShift * 1.3 + 3.5, 7.0);

    // Smooth interpolation between adjacent palette colors (channel 1)
    int i1 = int(floor(idx1));
    float f1 = fract(idx1);
    vec3 col1;
    // Manual indexing required for WebGL1 compatibility (no dynamic array indexing)
    vec3 ca, cb;
    if (i1 == 0) { ca = u_colors[0]; cb = u_colors[1]; }
    else if (i1 == 1) { ca = u_colors[1]; cb = u_colors[2]; }
    else if (i1 == 2) { ca = u_colors[2]; cb = u_colors[3]; }
    else if (i1 == 3) { ca = u_colors[3]; cb = u_colors[4]; }
    else if (i1 == 4) { ca = u_colors[4]; cb = u_colors[5]; }
    else if (i1 == 5) { ca = u_colors[5]; cb = u_colors[6]; }
    else { ca = u_colors[6]; cb = u_colors[7]; }
    col1 = mix(ca, cb, smoothstep(0.0, 1.0, f1));

    // Smooth interpolation between adjacent palette colors (channel 2)
    int i2 = int(floor(idx2));
    float f2 = fract(idx2);
    vec3 col2;
    vec3 cc, cd;
    if (i2 == 0) { cc = u_colors[0]; cd = u_colors[1]; }
    else if (i2 == 1) { cc = u_colors[1]; cd = u_colors[2]; }
    else if (i2 == 2) { cc = u_colors[2]; cd = u_colors[3]; }
    else if (i2 == 3) { cc = u_colors[3]; cd = u_colors[4]; }
    else if (i2 == 4) { cc = u_colors[4]; cd = u_colors[5]; }
    else if (i2 == 5) { cc = u_colors[5]; cd = u_colors[6]; }
    else { cc = u_colors[6]; cd = u_colors[7]; }
    col2 = mix(cc, cd, smoothstep(0.0, 1.0, f2));

    // Cross-mix the two channels using another noise field
    float crossMix = snoise(vec3(tripleWarped * 0.4, t * 0.2 + 800.0)) * 0.5 + 0.5;
    vec3 color = mix(col1, col2, crossMix);

    // --- Vignette ---
    // Soft darkening toward edges for depth
    vec2 vignetteUV = vUv * 2.0 - 1.0;
    float vignette = 1.0 - dot(vignetteUV * 0.5, vignetteUV * 0.5);
    vignette = smoothstep(0.0, 0.7, vignette);

    float alpha = 0.45 * vignette;

    gl_FragColor = vec4(color, alpha);
  }
`;

/**
 * Fluid gradient renderer using Three.js WebGL shaders.
 * Creates a fullscreen quad with custom fragment shader for the animated effect.
 */
class FluidGradient {
  /**
   * @param {HTMLElement} container - DOM element to render into.
   * @param {object} [options] - Configuration options.
   */
  constructor(container, _options = {}) {
    this.container = container;
    this.disposed = false;
    this.targetMouse = { x: 0.5, y: 0.5 };
    this.smoothMouse = { x: 0.5, y: 0.5 };

    // Check for reduced motion preference
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;

    this.init();

    if (!this.reducedMotion) {
      this.animate();
      this.addEventListeners();
    } else {
      // Render a single static frame for reduced-motion users
      this.uniforms.u_time.value = 5.0;
      this.renderer.render(this.scene, this.camera);
    }
  }

  /**
   * Set up Three.js scene, camera, renderer, and shader material.
   */
  init() {
    const { container } = this;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 600;

    this.scene = new Scene();
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.renderer = new WebGLRenderer({ alpha: true, antialias: false });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    container.appendChild(this.renderer.domElement);

    // 8-color palette: coral -> orange -> gold -> teal -> sky -> indigo -> lavender -> pink
    this.uniforms = {
      u_time: { value: 0.0 },
      u_resolution: { value: new Vector2(width, height) },
      u_mouse: { value: new Vector2(0.5, 0.5) },
      u_colors: {
        value: [
          new Color('#FF6B6B'),
          new Color('#FF8E53'),
          new Color('#FFE66D'),
          new Color('#4ECDC4'),
          new Color('#45B7D1'),
          new Color('#6C5CE7'),
          new Color('#A78BFA'),
          new Color('#F472B6'),
        ],
      },
    };

    const geometry = new PlaneGeometry(2, 2);
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
    });

    this.mesh = new Mesh(geometry, material);
    this.scene.add(this.mesh);
  }

  /** Animation loop — updates time, interpolates mouse, renders frame. */
  animate() {
    if (this.disposed) return;
    requestAnimationFrame(() => this.animate());

    this.uniforms.u_time.value += TIME_INCREMENT;

    // Smooth mouse interpolation for viscous lag effect
    this.smoothMouse.x += (this.targetMouse.x - this.smoothMouse.x) * MOUSE_LERP_SPEED;
    this.smoothMouse.y += (this.targetMouse.y - this.smoothMouse.y) * MOUSE_LERP_SPEED;
    this.uniforms.u_mouse.value.set(this.smoothMouse.x, this.smoothMouse.y);

    this.renderer.render(this.scene, this.camera);
  }

  /** Register mouse, touch, and resize event listeners. */
  addEventListeners() {
    this.onMouseMove = (e) => {
      this.targetMouse.x = e.clientX / window.innerWidth;
      this.targetMouse.y = 1.0 - e.clientY / window.innerHeight;
    };

    this.onTouchMove = (e) => {
      if (e.touches.length > 0) {
        this.targetMouse.x = e.touches[0].clientX / window.innerWidth;
        this.targetMouse.y = 1.0 - e.touches[0].clientY / window.innerHeight;
      }
    };

    this.onResize = () => {
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || 600;
      this.renderer.setSize(width, height);
      this.uniforms.u_resolution.value.set(width, height);
    };

    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('touchmove', this.onTouchMove, { passive: true });
    window.addEventListener('resize', this.onResize);
  }

  /** Clean up all Three.js resources and event listeners. */
  dispose() {
    this.disposed = true;

    if (this.onMouseMove) window.removeEventListener('mousemove', this.onMouseMove);
    if (this.onTouchMove) window.removeEventListener('touchmove', this.onTouchMove);
    if (this.onResize) window.removeEventListener('resize', this.onResize);

    if (this.mesh) {
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
    }

    this.renderer.dispose();

    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}

/**
 * Initialize the Three.js fluid gradient scene with WebGL detection.
 * Returns null if WebGL is not available (caller should show CSS fallback).
 *
 * @param {HTMLElement} container - DOM element to render into.
 * @param {object} [options] - Configuration options.
 * @returns {FluidGradient|null} The gradient instance, or null if WebGL unavailable.
 */
export function initThreeScene(container, options = {}) {
  // WebGL availability check
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    if (!gl) return null;
  } catch {
    return null;
  }

  try {
    return new FluidGradient(container, options);
  } catch {
    return null;
  }
}
