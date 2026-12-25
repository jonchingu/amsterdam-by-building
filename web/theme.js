// Atlas: the city as a drawn sheet. Ink lines, hatched shade, flat tints; ages coloured the way geologists colour strata,
// from plum for the oldest to violet for the newest. Magenta, the colour maps print routes in, is kept for what you add.
const INK = 'vec3(0.075, 0.125, 0.23)';
const LENS = /* glsl */`
  uniform vec4 uLens;   // x, z, radius of the walking circle, and whether it is out
  float outside(vec3 w) { return uLens.w * smoothstep(uLens.z - 2.0, uLens.z + 2.0, distance(w.xz, uLens.xy)); }`;
export const THEME = {
  sky: '#f7f9f8', land: '#fdfdfb', water: '#cfe5f1', maquette: '#f0f0ec',
  periods: ['#6b2d5c', '#a63a63', '#d8607a', '#ea9272', '#f2c063', '#bcc35c', '#72b081', '#52a0b0', '#6283c3', '#917fc8'],
  near: ['#d6006c', '#1f4e8c', '#7b3fa0', '#2e8b57'],   // nearby.js: food and drink, daily needs, culture, outdoors
  groups: ['#d6006c', '#1f4e8c', '#d99a12', '#2e8b57', '#7b3fa0', '#00909a', '#8c5a2b', '#e4572e'],
  font: '"Alegreya Sans", sans-serif',
  label: { ink: '#13203b', halo: 'rgba(253,253,251,0.9)', water: '#1d6a94', waterHalo: 'rgba(207,229,241,0.9)' },
  ground: { park: '#dcebc8', grass: '#e9f2da', wood: '#c5dfae', sand: '#f6ecc8', sport: '#ead9c4', plaza: '#f1efe8' },
  ways: { path: '#b9a37f', cycle: '#c98f7d', steps: '#b9a37f', street: '#ebe9e2', main: '#f5dfa8', motorway: '#eeb98a', rail: '#6d7688', tram: '#aab0bc' },
  bridge: '#8d95a6', tree: ['#7fb069', '#8fbc74', '#6fa35f'], trunk: '#5b6478', boat: ['#13203b', '#ffffff', '#f5dfa8'], bench: '#13203b',
  route: '#d6006c', routeCase: '#ffffff',
  uniforms: THREE => ({ uLens: { value: new THREE.Vector4(0, 0, 400, 0) } }),
  shade: /* glsl */`
    ${LENS}
    vec3 shade(vec3 base, vec3 n, float px, float d) {
      float sun = max(dot(n, uSun), 0.0);
      vec3 c;
      if (vWall.x < 0.05) c = mix(base, vec3(1.0), 0.1) * (0.88 + 0.16 * sun);
      else {
        vec3 w = windows(px);
        c = mix(base, vec3(1.0), 0.34);
        // Shade is hatched: slanting lines a few pixels apart at any distance, their spacing stepping by twos.
        float gap = exp2(ceil(log2(max(px * 4.0, 0.25))));
        float line = abs(fract((vAlong + vWorld.y) / gap) - 0.5) * gap;
        float ink = (1.0 - smoothstep(px * 0.4, px * 1.1, line)) * (1.0 - smoothstep(0.05, 0.5, sun));
        c = mix(c, ${INK}, ink * 0.5 + (1.0 - sun) * 0.1);
        c = mix(mix(c, ${INK}, w.x * 0.55), vec3(1.0), w.y * 0.7);
        float edge = min(min(vAlong, vWall.x - vAlong), abs(vWall.y - vWorld.y));
        c = mix(c, ${INK}, (1.0 - smoothstep(px * 0.5, px * 1.5, edge)) * 0.8 * (1.0 - smoothstep(0.4, 1.8, px)));
      }
      return mix(c, vec3(0.955, 0.96, 0.955), 0.88 * outside(vWorld));
    }`,
  flat: `${LENS} vec3 flatShade(vec3 c, vec3 w, float d) { return mix(c, vec3(0.985), 0.7 * outside(w)); }`,
  stand: `${LENS} vec3 standShade(vec3 c, vec3 n, vec3 w) {
    float sun = dot(n, uSun);
    return mix(mix(c, ${INK}, 0.32 * (1.0 - smoothstep(-0.1, 0.15, sun))), vec3(0.96), 0.88 * outside(w)); }`,
  waterShade: /* glsl */`
    ${LENS}
    vec3 waterShade(vec3 c, vec3 w, float px, float d) {
      // Engraved water: level lines, a little broken, as on old city plans.
      float gap = exp2(ceil(log2(max(px * 7.0, 1.5))));
      float wave = w.z + sin(w.x * 0.9 / gap) * gap * 0.09;
      float line = abs(fract(wave / gap) - 0.5) * gap;
      float on = (1.0 - smoothstep(px * 0.35, px * 1.0, line)) * smoothstep(0.25, 0.5, fract(sin(floor(wave / gap) * 41.3) * 97.0 + w.x / (gap * 14.0)));
      return mix(mix(c, vec3(0.32, 0.60, 0.77), on * 0.5), vec3(0.97), 0.75 * outside(w));
    }`,
};
