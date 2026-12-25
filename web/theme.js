// Speelstad: the city as a toy left out in the sun. Bright blocks, real shadows, a sun that moves; at night the windows
// light up. Cycle paths are red here because in Amsterdam they are.
const LIGHT = /* glsl */`
  uniform highp sampler2D uShadow;
  uniform mat4 uShadowM;
  uniform float uShadowOn, uWarm;
  float lit(vec3 w) {
    if (uShadowOn < 0.5) return 1.0;
    vec3 p = (uShadowM * vec4(w, 1.0)).xyz;
    vec2 e = abs(p.xy - 0.5) * 2.0;
    float edge = max(e.x, e.y);
    if (edge >= 1.0 || p.z >= 1.0) return 1.0;
    float s = 0.0, t = 1.0 / float(textureSize(uShadow, 0).x);
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += step(p.z - 0.0009, texture(uShadow, p.xy + vec2(i, j) * t).r);
    return mix(s / 9.0, 1.0, smoothstep(0.82, 1.0, edge));
  }
  // Sunlight by day, warmer when it is low; blue moonlight by night. k: how much of the direct light arrives, 0 to 1.
  vec3 light(vec3 c, float k) {
    vec3 sun = mix(vec3(1.10, 1.06, 0.97), vec3(1.22, 0.93, 0.66), uWarm), sky = mix(vec3(0.60, 0.66, 0.80), vec3(0.58, 0.53, 0.68), uWarm);
    return c * mix(vec3(0.17, 0.21, 0.38) * (0.8 + 0.5 * k), mix(sky, sun, k), uDay);
  }`;
export const THEME = {
  sky: '#bfe4f6', land: '#efe3cc', water: '#4da7c9', maquette: '#f4eee2',
  periods: ['#8a3a2e', '#c8503a', '#e47c4c', '#f2a24a', '#f8ca4c', '#a8c65b', '#4cb08a', '#3b95bb', '#5a76cc', '#9b6cc4'],
  near: ['#d8202a', '#0b4ea2', '#8446a8', '#2f9e5a'],   // nearby.js: food and drink, daily needs, culture, outdoors
  groups: ['#d8202a', '#0b4ea2', '#f2a21b', '#2f9e5a', '#8446a8', '#0aa0aa', '#9a6330', '#e64980'],
  font: '"Overpass", sans-serif',
  label: { ink: '#4a4238', halo: 'rgba(239,227,204,0.85)', water: '#ffffff', waterHalo: 'rgba(40,120,155,0.7)' },
  ground: { park: '#a6d274', grass: '#b9dc8a', wood: '#86bd5c', sand: '#f6dfa0', sport: '#d98c5f', plaza: '#e6d6ba' },
  ways: { path: '#f7edd8', cycle: '#c9543f', steps: '#dccdb2', street: '#cfc6ba', main: '#bdb6ad', motorway: '#a9a5a0', rail: '#8f8a86', tram: '#9d9791' },
  bridge: '#b96f52', tree: ['#5fae46', '#74bd4b', '#4c9c4a', '#8fc94f'], trunk: '#7a5636', boat: ['#2d3f55', '#f7f3ea', '#d8202a', '#2f9e5a', '#f2a21b', '#0b4ea2'],
  bench: '#8a5a33', route: '#ffffff', routeCase: '#d8202a', sway: true,
  uniforms: THREE => ({ uShadow: { value: null }, uShadowM: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uWarm: { value: 0 } }),
  shade: /* glsl */`
    ${LIGHT}
    vec3 shade(vec3 base, vec3 n, float px, float d) {
      float sun = max(dot(n, uSun), 0.0), k = min(1.0, sun * 1.5);
      if (k > 0.0) k *= lit(vWorld + n * 0.35);
      if (vWall.x < 0.05) return light(mix(base * 0.86, vec3(0.80, 0.44, 0.32), n.y < 0.95 ? 0.35 : 0.0), k);
      vec3 w = windows(px);
      float foot = mix(0.86, 1.0, clamp(vWorld.y / 5.0, 0.0, 1.0));
      vec3 c = light(mix(base, vec3(1.0), w.y * 0.9) * foot, k);
      // Glass mirrors the sky; after dark some of the rooms are in use.
      vec3 glass = mix(vec3(0.07, 0.10, 0.20), mix(vec3(0.33, 0.47, 0.58), vec3(0.62, 0.80, 0.90), k), uDay);
      float home = step(0.52, w.z) * (1.0 - uDay);
      glass = mix(glass, mix(vec3(1.0, 0.76, 0.38), vec3(1.0, 0.90, 0.66), fract(w.z * 13.0)), home);
      return mix(c, glass, w.x);
    }`,
  flat: `${LIGHT} vec3 flatShade(vec3 c, vec3 w, float d) { return light(c, 0.94 * lit(w)); }`,
  stand: `${LIGHT} vec3 standShade(vec3 c, vec3 n, vec3 w) { float k = min(1.0, max(dot(n, uSun), 0.0) * 1.4); return light(c, k > 0.0 ? k * lit(w + n * 0.4) : 0.0); }`,
  waterShade: /* glsl */`
    ${LIGHT}
    vec3 waterShade(vec3 c, vec3 w, float d) {
      vec2 p = w.xz;
      float a = sin(p.x * 0.55 + uNow * 0.9 + sin(p.y * 0.31)) * sin(p.y * 0.62 - uNow * 0.7 + sin(p.x * 0.23));
      float near = 1.0 - smoothstep(150.0, 900.0, d), k = lit(w);
      c = mix(c, c * 1.14, smoothstep(0.2, 0.6, a) * near);
      c = light(c, 0.35 + 0.6 * k);
      return c + smoothstep(0.90, 0.98, a) * near * k * mix(vec3(0.10, 0.12, 0.2), vec3(0.55, 0.50, 0.42), uDay);
    }`,
};
