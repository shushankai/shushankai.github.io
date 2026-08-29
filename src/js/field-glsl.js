/**
 * @file Shared GLSL for the site's noise field.
 * @description The simplex noise and domain warping behind the fluid hero
 * gradient on the inner pages ({@link module:three-setup}), kept separate from
 * it so a second shader can share the field rather than fork it.
 *
 * GLSL source strings rather than functions, because these run on the GPU — the
 * consumers interpolate them into their own fragment shaders.
 * @module field-glsl
 */

/** Ashima Arts 3D simplex noise plus a 2D rotation helper. */
export const FIELD_NOISE_GLSL = /* glsl */ `
  // --- 3D Simplex noise (Ashima Arts) ---
  // Modular arithmetic helpers for hash function
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  // Permutation polynomial for pseudo-random hashing
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  // Fast inverse square root approximation for gradient normalization
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  // Main simplex noise function: maps a 3D point to a noise value in [-1, 1].
  // Uses tetrahedral decomposition of 3D space (simplex lattice) for efficiency
  // compared to classic Perlin noise (4 corners vs 8 in a cube).
  float snoise(vec3 v) {
    // Skew constants: transform from simplex to cubic lattice and back
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

    // Skew input to determine which simplex cell we're in
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);

    // Determine which of the 6 tetrahedra in the cube we're in
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);

    // Offsets for the 4 corners of the tetrahedron
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;

    // Hash the corner positions for gradient selection
    i = mod289(i);
    vec4 p = permute(permute(permute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0))
      + i.x + vec4(0.0, i1.x, i2.x, 1.0));

    // Compute gradients from hash values
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;

    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);

    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);

    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);

    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));

    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

    // Normalize gradients
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);

    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;

    // Radial falloff and final weighted sum
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }

  // Rotate a 2D point around the origin by angle a (radians)
  vec2 rotate2D(vec2 p, float a) {
    float s = sin(a);
    float c = cos(a);
    return vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  }
`;

/** Folds the coordinate space three times for the viscous look. */
export const FIELD_WARP_GLSL = /* glsl */ `
  vec2 warpDomain(vec2 uv, float t, vec2 mouseDisplace) {
    // --- Triple domain warping for viscous fluid effect ---
    // Layer 1: slow, large-scale flow direction
    float warp1x = snoise(vec3(uv * 1.0, t * 0.6)) * 0.5;
    float warp1y = snoise(vec3(uv * 1.0 + 100.0, t * 0.6)) * 0.5;
    vec2 warped = uv + vec2(warp1x, warp1y) + mouseDisplace;

    // Layer 2: medium-scale viscous folding
    float warp2x = snoise(vec3(warped * 0.7, t * 0.4 + 50.0)) * 0.4;
    float warp2y = snoise(vec3(warped * 0.7 + 200.0, t * 0.4 + 50.0)) * 0.4;
    vec2 doubleWarped = warped + vec2(warp2x, warp2y);

    // Layer 3: fine detail tendrils and wisps
    float warp3x = snoise(vec3(doubleWarped * 1.5, t * 0.8 + 150.0)) * 0.15;
    float warp3y = snoise(vec3(doubleWarped * 1.5 + 300.0, t * 0.8 + 150.0)) * 0.15;
    vec2 tripleWarped = doubleWarped + vec2(warp3x, warp3y);

    return tripleWarped;
  }
`;
