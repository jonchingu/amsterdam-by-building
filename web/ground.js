// What a wheel needs to know about the ground: is this water, is this a bridge, is there a wall in the way.
const WALL = 16, WET = 60, SPAN = 40, TILE = 600;
const key = (i, j) => (i + 4096) * 8192 + (j + 4096);
export function createGround(ctx) {
  const { water, meshes, uniforms, surroundings: S } = ctx;
  let wet = null, spans = null;
  function buildWater() {
    wet = new Map();
    const p = water.geometry.attributes.position.array, idx = water.geometry.index.array;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, t = [p[a], p[a + 2], p[b], p[b + 2], p[c], p[c + 2]];
      const x0 = Math.floor(Math.min(t[0], t[2], t[4]) / WET), x1 = Math.floor(Math.max(t[0], t[2], t[4]) / WET);
      const z0 = Math.floor(Math.min(t[1], t[3], t[5]) / WET), z1 = Math.floor(Math.max(t[1], t[3], t[5]) / WET);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = key(x, z); if (!wet.has(k)) wet.set(k, []); wet.get(k).push(t); }
    }
  }
  const isWater = (x, z) => {
    if (!wet) buildWater();
    for (const [ax, az, bx, bz, cx, cz] of wet.get(key(Math.floor(x / WET), Math.floor(z / WET))) || []) {
      const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz), d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz), d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true;
    }
    return false;
  };
  const HALF = { street: 5.5, main: 7.5, motorway: 8, rail: 4, tram: 4 };
  const isBridge = (x, z) => {
    if (!spans) {
      if (!S.complete) return false;
      spans = new Map();
      for (const w of S.ways) if (w.bridge) for (let i = 2; i < w.pts.length; i += 2) {
        const s = [w.pts[i - 2], w.pts[i - 1], w.pts[i], w.pts[i + 1], (HALF[w.kind] || 3.2) + 1];
        for (let a = Math.floor((Math.min(s[0], s[2]) - 9) / SPAN); a <= Math.floor((Math.max(s[0], s[2]) + 9) / SPAN); a++)
          for (let b = Math.floor((Math.min(s[1], s[3]) - 9) / SPAN); b <= Math.floor((Math.max(s[1], s[3]) + 9) / SPAN); b++) { const k = key(a, b); if (!spans.has(k)) spans.set(k, []); spans.get(k).push(s); }
      }
    }
    for (const s of spans.get(key(Math.floor(x / SPAN), Math.floor(z / SPAN))) || []) if (toSegment(x, z, s)[2] < s[4]) return true;
    return false;
  };
  function toSegment(x, z, s) {
    const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1)));
    const px = s[0] + dx * t, pz = s[1] + dz * t;
    return [px, pz, Math.hypot(x - px, z - pz)];
  }
  // Walls come straight from the tiles on screen (worker.js): a wall's first two corners stand on the ground.
  const tiles = new Map();
  function wallsOf(tx, tz) {
    const k = key(tx, tz);
    if (tiles.has(k)) return tiles.get(k);
    const m = meshes.find(m => Math.round(m.position.x / TILE) === tx && Math.round(m.position.z / TILE) === tz);
    if (!m) return null;
    const g = m.geometry.attributes, p = g.position.array, w = g.wall.array, b = g.bld.array, data = m.userData.draw.uniforms.uAttr.value.image.data, out = new Map();
    for (let v = 0; v + 1 < w.length; v++) {
      if (w[v] || !w[v + 1] || p[3 * v + 1] || p[3 * v + 4]) continue;
      const i = b[v], s = [m.position.x + p[3 * v] / 10, m.position.z + p[3 * v + 2] / 10, m.position.x + p[3 * v + 3] / 10, m.position.z + p[3 * v + 5] / 10, data[(Math.floor(i / 256) * 512 + 2 * (i % 256)) * 4]];
      for (let x = Math.floor((Math.min(s[0], s[2]) - 2) / WALL); x <= Math.floor((Math.max(s[0], s[2]) + 2) / WALL); x++)
        for (let z = Math.floor((Math.min(s[1], s[3]) - 2) / WALL); z <= Math.floor((Math.max(s[1], s[3]) + 2) / WALL); z++) { const c = key(x, z); if (!out.has(c)) out.set(c, []); out.get(c).push(s); }
    }
    tiles.set(k, out);
    return out;
  }
  function* walls(x, z) {
    const c = key(Math.floor(x / WALL), Math.floor(z / WALL)), tx = Math.floor(x / TILE), tz = Math.floor(z / TILE), year = uniforms.uYear.value;
    // A building belongs to one tile but may reach over its edge, so the neighbours count too.
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of wallsOf(tx + i, tz + j)?.get(c) || []) if (s[4] <= year) yield s;
  }
  // Keeps a point `r` metres off every wall; tells whether it touched one.
  function pushOut(p, r) {
    let hit = false;
    for (let n = 0; n < 3; n++) for (const s of walls(p.x, p.z)) {
      const [px, pz, d] = toSegment(p.x, p.z, s);
      if (d < r && d > 1e-4) { p.x = px + (p.x - px) / d * r; p.z = pz + (p.z - pz) / d * r; hit = true; }
    }
    return hit;
  }
  // How far one can go from a towards b before a wall, 0 to 1.
  function clear(ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 6); let best = 1;
    const dx = bx - ax, dz = bz - az;
    for (let i = 0; i <= n; i++) for (const s of walls(ax + dx * i / n, az + dz * i / n)) {
      const ex = s[2] - s[0], ez = s[3] - s[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-6) continue;
      const t = ((s[0] - ax) * ez - (s[1] - az) * ex) / den, u = ((s[0] - ax) * dz - (s[1] - az) * dx) / den;
      if (t > 0 && t < best && u >= 0 && u <= 1) best = t;
    }
    return best;
  }
  return { isWater, isBridge, pushOut, clear };
}
