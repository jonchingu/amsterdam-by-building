// Turns one binary tile into a mesh. Positions stay in decimetres from the tile origin. Two tile formats:
// 'ABB3' (s03_tiles) holds LoD 1.3 prisms. 'ABB4' adds a height to every vertex, and a part of height -1 is then one
// face of the measured LoD 2.2 roof.
import { ShapeUtils, Vector2 } from './vendor/three.core.js';

function parse(buf) {
  const h = new DataView(buf);
  const nB = h.getUint32(4, true), nP = h.getUint32(8, true), nR = h.getUint32(12, true), nV = h.getUint32(16, true);
  const origin = [h.getFloat32(20, true), h.getFloat32(24, true)];
  let o = 28;
  const take = (Type, n) => { const a = new Type(buf, o, n); o += Math.ceil(n * Type.BYTES_PER_ELEMENT / 4) * 4; return a; };
  const t = {
    nB, origin,
    gid: take(Uint32Array, nB), year: take(Int16Array, nB), flag: take(Uint8Array, nB),
    period: take(Uint8Array, nB), floors: take(Uint8Array, nB), energy: take(Uint8Array, nB),
    lay0: take(Uint32Array, nB), lay1: take(Uint32Array, nB), partStart: take(Uint32Array, nB + 1),
    height: take(Float32Array, nP), ringStart: take(Uint32Array, nP + 1),
    vertStart: take(Uint32Array, nR + 1), hole: take(Uint8Array, nR), xz: take(Int16Array, 2 * nV),
  };
  t.y = h.getUint32(0, true) === 0x34424241 ? take(Int16Array, nV) : null;
  return t;
}

// Roofs. The roof type sits in bits 4–5 of the flag byte (s03_tiles): 1 flat, 2 pitched, 0 unknown. An unknown roof is
// guessed from what was usual for a building's age and size. Only a four-cornered part can carry a gable here.
const ROOF_FLAT = 1, ROOF_PITCHED = 2;
function corners(ring) {
  // The outline without points that sit on a straight line or within half a metre of the last one.
  const out = ring.filter((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], c = ring[(i + 1) % ring.length];
    const ux = p.x - a.x, uy = p.y - a.y, vx = c.x - p.x, vy = c.y - p.y, lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    return lu > 5 && Math.abs(ux * vy - uy * vx) > 0.17 * lu * lv;
  });
  return out.length === 4 ? out : null;
}
function gable(ring, top, year, floors, roof) {
  if (roof === ROOF_FLAT || top < 45) return null;
  if (roof !== ROOF_PITCHED && !(top < 200 && (year < 1870 || (year >= 1914 && year <= 1940) || (floors <= 3 && year < 1985)))) return null;
  let c = corners(ring);
  if (!c) return null;
  const len = i => Math.hypot(c[(i + 1) % 4].x - c[i].x, c[(i + 1) % 4].y - c[i].y);
  if (len(0) < len(1)) c = [c[1], c[2], c[3], c[0]]; // the ridge follows the longer side
  const wide = (len(1) + len(3)) / 2, long = (len(0) + len(2)) / 2;
  if (wide < 30 || wide > 140 || long > 450 || Math.abs(len(1) - len(3)) > wide * 0.35) return null;
  // The height on record is the roof's 70th percentile, so the ridge stands above it and the eaves below.
  const rise = Math.min(wide * 0.45, 42, top * 0.4);
  return { c, eave: Math.round(top - rise * 0.7), ridge: Math.round(top + rise * 0.3) };
}

// Every wall vertex carries its distance along the wall in decimetres: 0 on the left, the wall's length on the right.
// Triangles end on a top right corner, so the shader reads the wall's length and height from that last vertex.
function build(t) {
  let nVert = 0, nIdx = 0;
  for (let r = 0; r < t.hole.length; r++) {
    const n = t.vertStart[r + 1] - t.vertStart[r];
    nVert += n * 6 + 6; nIdx += n * 12 + 6;
  }
  const pos = new Int16Array(nVert * 3), bld = new Uint16Array(nVert), wall = new Uint16Array(nVert), face = new Uint8Array(nVert), idx = new Uint32Array(nIdx);
  let v = 0, k = 0;
  const put = (b, x, y, z, w = 0) => { pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; bld[v] = b; wall[v] = w; return v++; };
  const tri = (a, b, c) => { idx[k++] = a; idx[k++] = b; idx[k++] = c; };
  const side = (b, a, c, top) => {
    const w = Math.max(1, Math.round(Math.hypot(c.x - a.x, c.y - a.y)));
    const o = put(b, a.x, 0, a.y); put(b, c.x, 0, c.y, w); put(b, c.x, top, c.y, w); put(b, a.x, top, a.y);
    tri(o, o + 1, o + 2); tri(o + 3, o, o + 2);
    walls.push({ o, w, a, c, apex: -1 });
    return [o, w];
  };
  // The order in which a building goes up when it is shown being built (the vertex shader in app.js). Wall pieces on one
  // line are one front; the fronts follow each other around the building, then the roof faces from the lowest to the
  // highest. One byte per vertex: a wall 0–127, a roof face 128–255, both the share of its kind that stands before it.
  let walls = [], roofs = [];
  function order() {
    const fronts = []; let mx = 0, my = 0, len = 0;
    for (const s of walls) {
      let nx = (s.c.y - s.a.y) / s.w, ny = (s.a.x - s.c.x) / s.w;
      if (nx < 0 || (nx === 0 && ny < 0)) { nx = -nx; ny = -ny; }
      const x = (s.a.x + s.c.x) / 2, y = (s.a.y + s.c.y) / 2, d = nx * x + ny * y;
      mx += x * s.w; my += y * s.w; len += s.w;
      let f = fronts.find(f => Math.abs(f.nx * nx + f.ny * ny) > 0.985 && Math.abs(f.nx * x + f.ny * y - f.d) < 6);
      if (!f) fronts.push(f = { nx, ny, d, x: 0, y: 0, len: 0, of: [] });
      f.x += x * s.w; f.y += y * s.w; f.len += s.w; f.of.push(s);
    }
    for (const f of fronts) f.at = Math.atan2(f.y / f.len - my / len, f.x / f.len - mx / len);
    fronts.sort((a, b) => a.at - b.at);
    // A sliver under a metre goes up with the front before it.
    let n = -1; for (const f of fronts) { if (f.len >= 10 || n < 0) n++; f.n = n; }
    for (const f of fronts) for (const s of f.of) { face.fill(Math.floor(f.n / (n + 1) * 128), s.o, s.o + 4); if (s.apex >= 0) face[s.apex] = face[s.o]; }
    for (const r of roofs) { let y = 0; for (let i = r.o; i < r.e; i++) y += pos[i * 3 + 1]; r.y = y / (r.e - r.o); }
    roofs.sort((a, b) => a.y - b.y).forEach((r, i) => face.fill(128 + Math.floor(i / roofs.length * 128), r.o, r.e));
    walls = []; roofs = [];
  }
  // A measured roof: its faces, and a wall under every edge that only one face has.
  function measured(b) {
    const edges = new Map(), X = i => t.xz[2 * i], Z = i => t.xz[2 * i + 1];
    for (let p = t.partStart[b]; p < t.partStart[b + 1]; p++) {
      const contour = [], holes = [], ids = [];
      for (let r = t.ringStart[p]; r < t.ringStart[p + 1]; r++) {
        const s = t.vertStart[r], e = t.vertStart[r + 1], ring = [];
        for (let i = s; i < e; i++) {
          const j = i + 1 < e ? i + 1 : s, a = `${X(i)},${Z(i)},${t.y[i]}`, c = `${X(j)},${Z(j)},${t.y[j]}`, key = a < c ? `${a}|${c}` : `${c}|${a}`;
          const seen = edges.get(key); if (seen) seen.n++; else edges.set(key, { n: 1, i, j });
          ring.push(new Vector2(X(i), Z(i))); ids.push(i);
        }
        if (!t.hole[r] && !contour.length) contour.push(...ring); else holes.push(ring);
      }
      if (contour.length < 3) continue;
      const o = v;
      for (const i of ids) put(b, X(i), t.y[i], Z(i));
      roofs.push({ o, e: v });
      for (const f of ShapeUtils.triangulateShape(contour, holes)) tri(o + f[0], o + f[1], o + f[2]);
    }
    for (const { n, i, j } of edges.values()) {
      if (n > 1 || (X(i) === X(j) && Z(i) === Z(j))) continue;
      const low = Math.min(t.y[i], t.y[j]), [o, w] = side(b, { x: X(i), y: Z(i) }, { x: X(j), y: Z(j) }, low);
      // A sloping edge: the windows stop at its low end, a plain triangle fills the rest.
      if (t.y[i] !== t.y[j]) { const up = t.y[i] > t.y[j]; tri(walls.at(-1).apex = put(b, X(up ? i : j), t.y[up ? i : j], Z(up ? i : j), up ? 0 : w), o + 3, o + 2); }
    }
  }
  for (let b = 0; b < t.nB; b++) {
    if (t.y && t.partStart[b + 1] > t.partStart[b] && t.height[t.partStart[b]] < 0) { measured(b); order(); continue; }
    const roof = t.y ? ROOF_FLAT : t.flag[b] >> 4;   // with measured roofs at hand, a prism is a flat roof
    for (let p = t.partStart[b]; p < t.partStart[b + 1]; p++) {
      const top = Math.round(t.height[p] * 10);
      const rings = [];
      for (let r = t.ringStart[p]; r < t.ringStart[p + 1]; r++) {
        const ring = [];
        for (let i = t.vertStart[r]; i < t.vertStart[r + 1]; i++) ring.push(new Vector2(t.xz[2 * i], t.xz[2 * i + 1]));
        rings.push({ ring, hole: t.hole[r] });
      }
      const g = rings.length === 1 && gable(rings[0].ring, top, t.year[b], t.floors[b], roof);
      if (g) {
        const { c, eave, ridge } = g;
        const mid = (p, q) => new Vector2((p.x + q.x) / 2, (p.y + q.y) / 2);
        const m1 = mid(c[1], c[2]), m3 = mid(c[3], c[0]);
        side(b, c[0], c[1], eave); side(b, c[2], c[3], eave);
        for (const [a, d, m] of [[c[1], c[2], m1], [c[3], c[0], m3]]) {
          const [o, w] = side(b, a, d, eave);
          tri(walls.at(-1).apex = put(b, m.x, ridge, m.y, w / 2), o + 3, o + 2);
        }
        for (const [a, d, m, n] of [[c[0], c[1], m1, m3], [c[2], c[3], m3, m1]]) {
          const o = put(b, a.x, eave, a.y); put(b, d.x, eave, d.y); put(b, m.x, ridge, m.y); put(b, n.x, ridge, n.y);
          tri(o, o + 1, o + 2); tri(o, o + 2, o + 3);
          roofs.push({ o, e: v });
        }
        continue;
      }
      const contour = [], holes = [];
      for (const { ring, hole } of rings) {
        ring.forEach((a, i) => side(b, a, ring[(i + 1) % ring.length], top));
        if (!hole && !contour.length) contour.push(...ring); else holes.push(ring);
      }
      const o = v;
      for (const pt of contour.concat(...holes)) put(b, pt.x, top, pt.y);
      roofs.push({ o, e: v });
      for (const f of ShapeUtils.triangulateShape(contour, holes)) tri(o + f[0], o + f[1], o + f[2]);
    }
    order();
  }
  // Per-building lookup, two texels: [year, period + 16*flag, floors, global id], [layer bits in four 16-bit words].
  const attr = new Float32Array(t.nB * 8);
  for (let b = 0; b < t.nB; b++) {
    attr.set([t.year[b], t.period[b] + 16 * (t.flag[b] & 15), t.floors[b] + 128 * t.energy[b], t.gid[b],
      t.lay0[b] & 0xffff, t.lay0[b] >>> 16, t.lay1[b] & 0xffff, t.lay1[b] >>> 16], b * 8);
  }
  return { pos: pos.subarray(0, v * 3), bld: bld.subarray(0, v), wall: wall.subarray(0, v), face: face.subarray(0, v), idx: idx.subarray(0, k), attr, origin: t.origin, nB: t.nB };
}

self.onmessage = ({ data: { buf, id } }) => {
  const m = build(parse(buf));
  self.postMessage({ id, ...m }, [m.pos.buffer, m.bld.buffer, m.wall.buffer, m.face.buffer, m.idx.buffer, m.attr.buffer]);
};
