// Colours, type and the shading of buildings: everything a design of this page changes about the model itself.
export const THEME = {
  sky: '#e4e8ea', land: '#f4f3ef', water: '#b5c7c6', maquette: '#efeee9',
  groups: ['#ec0000', '#1f4e8c', '#d99a12', '#2e8b57', '#7b3fa0', '#00909a', '#8c5a2b', '#d6336c'],
  font: '"Schibsted Grotesk", sans-serif',
  label: { ink: '#50565b', halo: 'rgba(244,243,239,0.85)', water: '#3c6875', waterHalo: 'rgba(181,199,198,0.85)' },
  ground: { park: '#dfe8d3', grass: '#e6ecdc', wood: '#cfdec3', sand: '#eee6cf', sport: '#e6ddd0', plaza: '#eceae4' },
  ways: { path: '#ffffff', cycle: '#efd9d3', steps: '#ffffff', street: '#ffffff', main: '#ffffff', motorway: '#e3e2de', rail: '#c9cdcf', tram: '#d4d7d8' },
  tree: ['#8fae83', '#7c9e74', '#a2b98d'], trunk: '#8a7d6c', boat: ['#6b7276', '#f1efe9'], bench: '#8a7d6c', route: '#ec0000',
  // vec3 shade(base colour, normal, metres per pixel, metres from the camera)
  shade: /* glsl */`
    vec3 shade(vec3 base, vec3 n, float px, float d) {
      float sun = max(dot(n, uSun), 0.0);
      if (vWall.x < 0.05) return base * (0.8 + 0.3 * sun + 0.06 * n.y);
      vec3 w = windows(px);
      vec3 c = base * (0.66 + 0.34 * sun) * mix(0.82, 1.0, clamp(vWorld.y / 12.0, 0.0, 1.0));
      return mix(mix(c, c * 0.62, w.x), mix(c, vec3(1.0), 0.45), w.y);
    }`,
};
