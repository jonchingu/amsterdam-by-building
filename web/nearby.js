// What a building has inside and around it. A pinned building's card lists the places at its own address and the ones
// within a walk, measured along the streets and over the bridges (walk.bin, s14_surroundings), not as the crow flies.
// "Show on the map" lights up the buildings that hold them and lets the rest of the city fade; it stays on, so clicking
// from building to building keeps answering the question.
import { icon } from './surroundings.js';

const PACE = 80;            // metres a minute, 4.8 km/h
const CELL = 64;            // metres; the grid that finds the nearest street
const TILE = 600;
const DOOR = 60;            // a street further than this from a place does not lead to it
// Groups share a colour on the map; the first group is colour 0.
const GROUPS = [['cafe', 'bakery', 'food', 'bar'], ['grocery', 'pharmacy', 'station', 'stop'], ['museum', 'gallery', 'books', 'music', 'library', 'cinema'], ['park', 'playground', 'tap', 'toilet', 'art']];
const GROUP_OF = Object.fromEntries(GROUPS.flatMap((g, i) => g.map(k => [k, i])));
const KINDS = GROUPS.flat();
const FIRST = ['cafe', 'grocery', 'stop', 'food', 'park', 'bar', 'bakery', 'station'];   // the order of the overview
// The permit register's own words, for the English page.
const PERMIT = { Lunchroom: 'lunchroom', Koffiehuis: 'coffee house', Tearoom: 'tearoom', IJssalon: 'ice cream parlour', Eetcafé: 'pub with a kitchen', Eetcafe: 'pub with a kitchen',
  'Café': 'pub', 'Café met zaalverhuur': 'pub with a hall', Nachtclub: 'nightclub', Discotheek: 'nightclub', Restaurant: 'restaurant', 'Restaurant met zaalverhuur': 'restaurant with a hall',
  Eethuis: 'eating house', Snackbar: 'snack bar', Fastfood: 'fast food', 'Fastfood restaurant': 'fast food', Broodjeszaak: 'sandwich shop', Afhaalrestaurant: 'takeaway', Cafetaria: 'snack bar', Grillroom: 'grill room' };
const NL = {
  'In this building': 'In dit gebouw', 'Nearby on foot': 'In de buurt, te voet', 'Show on the map': 'Toon op de kaart', 'Hide on the map': 'Verberg op de kaart', 'Overview': 'Overzicht',
  'Nothing within {m} minutes.': 'Niets binnen {m} minuten.', '{n} within {m} min': '{n} binnen {m} min', 'City permit': 'Vergunning', 'terrace': 'terras', 'open until {a} at the latest': 'open tot uiterlijk {a}',
  'on Friday and Saturday {b}': 'op vrijdag en zaterdag {b}', 'Not in the city’s permit register; from Overture Maps.': 'Niet in het vergunningenregister van de stad; uit Overture Maps.', 'Website': 'Website', 'Walking time': 'Looptijd',
};

export function createNearby(ctx) {
  const { THREE, THEME, S = ctx.surroundings, uniforms, meshes, t, esc } = ctx;
  ctx.addText(NL);

  // ---------- The network ----------
  let net = null, loading = null;
  const load = () => loading ||= fetch('data/walk.bin').then(r => r.ok ? r.arrayBuffer() : null).then(b => { if (b) net = read(b); }).catch(() => {});
  function read(buf) {
    const [nN, nE, nP] = new Uint32Array(buf, 0, 3); let o = 12;
    const take = (T, n) => { const a = new T(buf, o, n); o += Math.ceil(n * T.BYTES_PER_ELEMENT / 4) * 4; return a; };
    const xz = take(Float32Array, 2 * nN), A = take(Uint32Array, nE), B = take(Uint32Array, nE), size = take(Uint16Array, nE), count = take(Uint16Array, nE), step = take(Int16Array, 2 * nP);
    // Each node's edges in one run, each edge's points in another.
    const first = new Uint32Array(nN + 1), at = new Uint32Array(nE + 1);
    for (let e = 0; e < nE; e++) { first[A[e] + 1]++; first[B[e] + 1]++; at[e + 1] = at[e] + count[e]; }
    for (let i = 0; i < nN; i++) first[i + 1] += first[i];
    const fill = first.slice(), edges = new Uint32Array(2 * nE);
    for (let e = 0; e < nE; e++) { edges[fill[A[e]]++] = e; edges[fill[B[e]]++] = e; }
    const line = e => {
      let x = xz[2 * A[e]], z = xz[2 * A[e] + 1]; const p = [x, z];
      for (let k = at[e]; k < at[e + 1]; k++) { x += step[2 * k] / 10; z += step[2 * k + 1] / 10; p.push(x, z); }
      p.push(xz[2 * B[e]], xz[2 * B[e] + 1]); return p;
    };
    const grid = new Map();
    for (let e = 0; e < nE; e++) {
      const p = line(e); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = `${i},${j}`; const c = grid.get(k); if (c) c.push(e); else grid.set(k, [e]); }
    }
    return { nN, xz, A, B, size, first, edges, line, grid };
  }
  // The nearest point of the network: which edge, how far along it, how far off.
  function snap(x, z) {
    let best = null; const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL);
    for (let ring = 0; ring < 5; ring++) {
      if (best && best.off < (ring - 1) * CELL) break;
      for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
        for (const e of net.grid.get(`${ci + i},${cj + j}`) || []) {
          const p = net.line(e); let run = 0;
          for (let k = 2; k < p.length; k += 2) {
            const dx = p[k] - p[k - 2], dz = p[k + 1] - p[k - 1], l = Math.hypot(dx, dz), u = l ? Math.max(0, Math.min(1, ((x - p[k - 2]) * dx + (z - p[k - 1]) * dz) / (l * l))) : 0;
            const px = p[k - 2] + dx * u, pz = p[k - 1] + dz * u, off = Math.hypot(px - x, pz - z);
            if (!best || off < best.off) best = { e, off, run: run + l * u, x: px, z: pz };
            run += l;
          }
        }
      }
    }
    return best;
  }
  // Everything within `max` metres of a point: distances from there to every corner, and the way back.
  function reach(x, z, max) {
    const from = snap(x, z); if (!from) return null;
    const dist = new Map(), prev = new Map(), heap = [];
    const push = (d, n) => { let i = heap.push([d, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return top; };
    const relax = (n, d, e) => { if (d <= max && d < (dist.get(n) ?? Infinity)) { dist.set(n, d); prev.set(n, e); push(d, n); } };
    const len = e => net.size[e] / 10;
    relax(net.A[from.e], from.run, -1); relax(net.B[from.e], Math.max(0, len(from.e) - from.run), -1);
    while (heap.length) {
      const [d, n] = pop(); if (d > dist.get(n)) continue;
      for (let k = net.first[n]; k < net.first[n + 1]; k++) { const e = net.edges[k]; relax(net.A[e] === n ? net.B[e] : net.A[e], d + len(e), e); }
    }
    const to = p => {
      const s = p.snap ??= snap(p.x, p.z) || 0; if (!s || s.off > (p.kind === 'park' ? 400 : DOOR)) return null;
      if (s.e === from.e) return { m: Math.abs(s.run - from.run), end: -1, s };
      const a = (dist.get(net.A[s.e]) ?? Infinity) + s.run, b = (dist.get(net.B[s.e]) ?? Infinity) + Math.max(0, len(s.e) - s.run);
      return Math.min(a, b) <= max ? { m: Math.min(a, b), end: a <= b ? net.A[s.e] : net.B[s.e], s } : null;
    };
    // The way there as a line: the part of the last street, the streets in between, the part of the first.
    const part = (e, r0, r1) => {
      const p = net.line(e), out = [], lo = Math.min(r0, r1), hi = Math.max(r0, r1); let run = 0;
      for (let k = 2; k < p.length; k += 2) {
        const l = Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]), at = r => [p[k - 2] + (p[k] - p[k - 2]) * (r - run) / (l || 1), p[k - 1] + (p[k + 1] - p[k - 1]) * (r - run) / (l || 1)];
        if (!out.length && lo <= run + l) out.push(at(lo));
        if (out.length) { if (hi <= run + l) { out.push(at(hi)); break; } out.push([p[k], p[k + 1]]); }
        run += l;
      }
      return r0 <= r1 ? out : out.reverse();
    };
    const path = (p, hit = to(p)) => {
      if (!hit) return null;
      if (hit.end < 0) return part(from.e, from.run, hit.s.run);
      const legs = [part(hit.s.e, net.A[hit.s.e] === hit.end ? 0 : 1e9, hit.s.run)];
      let n = hit.end;
      for (let e; (e = prev.get(n)) >= 0;) { const a = net.A[e] === n ? net.B[e] : net.A[e]; legs.push(part(e, a === net.A[e] ? 0 : 1e9, a === net.A[e] ? 1e9 : 0)); n = a; }
      legs.push(part(from.e, from.run, net.A[from.e] === n ? 0 : 1e9));
      return legs.reverse().flat();
    };
    return { to, path };
  }

  // ---------- Which building is a place in? ----------
  // Every triangle of a tile is tested once against the tile's places: a place is in the building that covers it.
  const sorted = new Set();
  function assign(tx, tz) {
    const key = `${tx},${tz}`; if (sorted.has(key)) return;
    const mesh = meshes.find(m => Math.round(m.position.x / TILE) === tx && Math.round(m.position.z / TILE) === tz); if (!mesh) return;
    sorted.add(key);
    const cells = new Map(), W = 16, ox = mesh.position.x, oz = mesh.position.z;
    // A building belongs to one tile but may reach over its edge.
    for (const p of S.places) if (p.gid === undefined && !p.minor && p.x > ox - 60 && p.x < ox + TILE + 60 && p.z > oz - 60 && p.z < oz + TILE + 60) { const k = Math.floor((p.x - ox) / W) * 1000 + Math.floor((p.z - oz) / W); const c = cells.get(k); if (c) c.push(p); else cells.set(k, [p]); }
    if (!cells.size) return;
    const g = mesh.geometry, P = g.attributes.position.array, B = g.attributes.bld.array, I = g.index.array, data = mesh.userData.draw.uniforms.uAttr.value.image.data;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i], b = I[i + 1], c = I[i + 2], ax = P[3 * a] / 10, az = P[3 * a + 2] / 10, bx = P[3 * b] / 10, bz = P[3 * b + 2] / 10, cx = P[3 * c] / 10, cz = P[3 * c + 2] / 10;
      if (Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az)) < 0.02) continue;   // a wall, seen from above
      const x1 = Math.floor(Math.max(ax, bx, cx) / W), z0 = Math.floor(Math.min(az, bz, cz) / W), z1 = Math.floor(Math.max(az, bz, cz) / W);
      for (let u = Math.floor(Math.min(ax, bx, cx) / W); u <= x1; u++) for (let v = z0; v <= z1; v++) for (const p of cells.get(u * 1000 + v) || []) {
        const x = p.x - ox, z = p.z - oz, d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz), d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz), d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az);
        if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) p.gid = Math.round(data[(Math.floor(B[a] / 256) * 512 + 2 * (B[a] % 256)) * 4 + 3]);
      }
    }
  }
  const around = (x, z, r) => { for (let i = Math.floor((x - r) / TILE); i <= Math.floor((x + r) / TILE); i++) for (let j = Math.floor((z - r) / TILE); j <= Math.floor((z + r) / TILE); j++) assign(i, j); };

  // ---------- Lighting up ----------
  const lit = uniforms.uNear.value, bytes = lit.image.data;
  uniforms.uNearColor.value.forEach((c, i) => c.set((THEME.near || ['#d9481c', '#1c78c0', '#8a3fa6', '#2f8f55'])[i]));
  let litGids = [];
  function light(places) {
    for (const g of litGids) bytes[4 * g] = 0;
    litGids = [];
    for (const p of places || []) if (p.gid >= 0 && !bytes[4 * p.gid]) { bytes[4 * p.gid] = 1 + GROUP_OF[p.kind]; litGids.push(p.gid); }
    lit.needsUpdate = true; uniforms.uNearOn.value = places ? 1 : 0;
  }

  light(null);

  // ---------- The card ----------
  let gid = -1, el = null, minutes = 5, kind = null, chosen = null, field = null, found = [], onMap = false, before = null;
  const here = () => S.places.filter(p => p.gid === gid && !p.minor);
  const min = m => `${Math.max(1, Math.round(m / PACE))} min`;
  const label = p => p.name || S.kindName(p.kind);
  // What is known of a place, a sentence each: its address first when there is one.
  function facts(p, links = true) {
    const i = p.info || {}, bits = [];
    if (i.a) bits.push(esc(i.a));
    if (i.p) {
      const [, a, , b] = i.h || [];
      bits.push(`${t('City permit')}: ${esc(ctx.lang() === 'nl' ? i.p.toLowerCase() : PERMIT[i.p] || i.p)}${i.t ? `, ${t('terrace')}` : ''}${a ? `; ${t('open until {a} at the latest').replace('{a}', a)}${b !== a ? `, ${t('on Friday and Saturday {b}').replace('{b}', b)}` : ''}` : ''}`);
    } else if (GROUP_OF[p.kind] === 0 && S.data.permits) bits.push(t('Not in the city’s permit register; from Overture Maps.'));
    if (links && /^https?:/.test(i.w || '')) bits.push(ctx.link(i.w, t('Website')));
    return bits;
  }
  const about = p => (bits => bits.length ? `<p>${bits.join('. ').replace(/\.\. /g, '. ')}</p>` : '')(facts(p));
  const row = (p, i, m) => `<li class="${p === chosen ? 'on' : ''}"><button data-i="${i}">${icon(p.kind)}<b>${esc(label(p))}</b><i>${m === undefined ? '' : min(m)}</i></button>${p === chosen ? about(p) : ''}</li>`;
  let rows = [];
  function draw() {
    if (!el) return;
    const inside = here(), list = found.filter(f => !kind || f.p.kind === kind), n = {};
    for (const f of found) n[f.p.kind] = (n[f.p.kind] || 0) + 1;
    // The overview names the nearest of each kind; one kind lists its nearest eight.
    const show = kind ? list.slice(0, 8) : FIRST.map(k => found.find(f => f.p.kind === k)).filter(Boolean).slice(0, 5).sort((a, b) => a.m - b.m);
    if (chosen && !inside.includes(chosen) && !show.some(f => f.p === chosen)) { const f = found.find(f => f.p === chosen); if (f) show.unshift(f); else chosen = null; }
    rows = [...inside, ...show.map(f => f.p)];
    el.innerHTML = `${inside.length ? `<h4>${t('In this building')}</h4><ul class="spots">${inside.map((p, i) => row(p, i)).join('')}</ul>` : ''}
      <div class="near-head"><h4>${t('Nearby on foot')}</h4><span role="group" aria-label="${t('Walking time')}">${[5, 10].map(m => `<button data-m="${m}" aria-pressed="${m === minutes}">${m} min</button>`).join('')}</span></div>
      <div class="kinds">${KINDS.filter(k => n[k]).map(k => `<button data-k="${k}" data-group="${GROUP_OF[k]}" aria-pressed="${k === kind}" title="${esc(S.kindsName(k))}" aria-label="${esc(S.kindsName(k))}: ${n[k]}">${icon(k)}${n[k]}</button>`).join('')}</div>
      ${show.length ? `<ul class="spots">${show.map((f, i) => row(f.p, inside.length + i, f.m)).join('')}</ul>` : `<p class="why">${t('Nothing within {m} minutes.').replace('{m}', minutes)}</p>`}
      <button class="on-map" aria-pressed="${onMap}">${t(onMap ? 'Hide on the map' : 'Show on the map')}</button>`;
  }
  function measure() {
    const b = ctx.building(gid), max = minutes * PACE;
    around(b.x, b.z, max + 40);
    field = reach(b.x, b.z, max); found = [];
    if (field) for (const p of S.places) {
      if (!(p.kind in GROUP_OF) || p.gid === gid || Math.abs(p.x - b.x) > max + DOOR || Math.abs(p.z - b.z) > max + DOOR) continue;
      const h = field.to(p); if (h) found.push({ p, m: h.m });
    }
    found.sort((a, b) => a.m - b.m);
  }
  function map() {
    document.body.classList.toggle('near-on', onMap && gid >= 0);
    if (!onMap || gid < 0) {
      light(null); trace(null);
      if (before) { S.only = before.only; S.rank = null; S.show(before.on); before = null; }
      return;
    }
    before ||= { only: S.only, on: [...S.shown()] };
    const set = new Map([...found.filter(f => !kind || f.p.kind === kind).map(f => [f.p, f.m]), ...here().map(p => [p, 0])]);
    S.only = p => set.has(p); S.rank = p => p === chosen ? -1 : set.get(p); S.show(KINDS);
    light([...set.keys()]); trace(chosen);
  }
  // The card leaves the map room and the camera moves to where the whole neighbourhood fits beside it.
  function frame() {
    ctx.cardSize('half');
    const b = ctx.building(gid), d = minutes * PACE * 1.75 + 120, c = ctx.camera.position, q = ctx.controls.target;
    const h = Math.atan2(q.x - c.x, q.z - c.z), aside = ctx.phone.matches ? 0 : d * 0.17, back = ctx.phone.matches ? d * 0.3 : d * 0.06;
    ctx.flyTo(b.x - Math.cos(h) * aside - Math.sin(h) * back, b.z + Math.sin(h) * aside - Math.cos(h) * back, null, d);
  }
  // The walk to the chosen place, drawn on the streets.
  let way = null;
  function trace(p) {
    way?.forEach(m => { m.geometry.dispose(); m.removeFromParent(); }); way = null;
    const pts = p && p.gid !== gid && field?.path(p); if (!pts || pts.length < 2) return;
    way = S.line(pts.flat(), 2.4);
  }
  function choose(p) { chosen = p === chosen ? null : p; const first = chosen && !onMap; if (first) onMap = true; draw(); map(); if (first) frame(); el?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }

  S.onPick = p => {               // a pin on the map: while the neighbourhood is lit, it answers there
    if (gid < 0 || !onMap) return false;
    if (chosen !== p) choose(p); return true;
  };
  // Opens a place from anywhere: the card of its building with the place unfolded.
  ctx.openPlace = async p => {
    await load(); around(p.x, p.z, 1);
    if (ctx.questing()) return false;
    if (!(p.gid >= 0)) { ctx.pinPlace(p); return true; }
    ctx.pinCard(p.gid);
    chosen = p; draw(); map(); el?.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); return true;
  };
  ctx.onPin.push(async (g, card) => {
    const slot = card?.querySelector('[data-near]');
    if (g < 0 || !slot) { gid = -1; el = null; chosen = null; map(); return; }
    if (g !== gid) chosen = null;
    gid = g; el = slot;
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.i) return choose(rows[b.dataset.i]);
      const was = onMap, m = minutes;
      if (b.dataset.m) { minutes = +b.dataset.m; measure(); }
      else if (b.dataset.k) { kind = kind === b.dataset.k ? null : b.dataset.k; chosen = null; if (!onMap) onMap = true; }
      else onMap = !onMap;
      draw(); map(); if (onMap && (!was || m !== minutes)) frame();
    };
    if (!net || !S.data) { await Promise.all([load(), new Promise(S.ready)]); if (gid !== g || el !== slot) return; }
    if (!net) { el.remove(); el = null; return; }
    measure(); draw(); map(); if (onMap && ctx.phone.matches) ctx.cardSize('half');
  });
  // The places in a building, for a card that only names them.
  const inside = g => { if (!S.data) return []; const b = ctx.building(g); around(b.x, b.z, 1); return S.places.filter(p => p.gid === g && !p.minor); };
  return { reach, snap, load, facts, inside, get state() { return { gid, minutes, kind, found, chosen, onMap, lit: litGids.length }; } };
}
