// What stands and grows between the buildings (pipeline/s14_surroundings.py): greenery, paths, trees, houseboats,
// benches, places to go and running routes. Colours come from the theme; which places show is up to the caller.
const CHUNK = 600;        // trees are drawn in squares of this many metres, so the far ones can be left out
const TREE_FAR = 3200;    // metres from the camera; beyond this, no trees
const WIDTH = { path: 2.2, cycle: 2.6, steps: 2.4, street: 6, main: 9, motorway: 13, rail: 3, tram: 1.8 };
export const PLACE_KINDS = ['cafe', 'bakery', 'food', 'bar', 'grocery', 'pharmacy', 'station', 'stop', 'museum', 'gallery', 'books', 'music', 'library', 'cinema', 'park', 'playground', 'view', 'tap', 'toilet', 'art', 'bench'];
export const KIND_NAME = { cafe: 'Cafes', bakery: 'Bakeries', food: 'Restaurants', bar: 'Bars', grocery: 'Supermarkets and grocers', pharmacy: 'Pharmacies', station: 'Stations', stop: 'Tram and bus stops', library: 'Libraries', cinema: 'Cinemas and theatres', museum: 'Museums', gallery: 'Galleries', books: 'Bookshops',
  music: 'Music venues', park: 'Parks', playground: 'Playgrounds', view: 'Viewpoints', tap: 'Drinking water', toilet: 'Public toilets', art: 'Public art', bench: 'Benches' };
const ONE = { cafe: 'Cafe', bakery: 'Bakery', food: 'Restaurant', bar: 'Bar', grocery: 'Grocer', pharmacy: 'Pharmacy', station: 'Station', stop: 'Tram or bus stop', library: 'Library', cinema: 'Cinema or theatre', museum: 'Museum', gallery: 'Gallery', books: 'Bookshop', music: 'Music venue',
  park: 'Park', playground: 'Playground', view: 'Viewpoint', tap: 'Drinking water', toilet: 'Public toilet', art: 'Public art', bench: 'Bench' };
const NL = {
  'Supermarkets and grocers': 'Supermarkten en kruideniers', Pharmacies: 'Apotheken', Stations: 'Stations', 'Tram and bus stops': 'Tram- en bushaltes', Libraries: 'Bibliotheken', 'Cinemas and theatres': 'Bioscopen en theaters',
  Grocer: 'Kruidenier', Pharmacy: 'Apotheek', Station: 'Station', 'Tram or bus stop': 'Tram- of bushalte', Library: 'Bibliotheek', 'Cinema or theatre': 'Bioscoop of theater',
  Cafes: 'Koffie', Bakeries: 'Bakkers', Restaurants: 'Restaurants', Bars: 'Cafés en bars', Museums: 'Musea', Galleries: 'Galeries', Bookshops: 'Boekwinkels',
  'Music venues': 'Muziekpodia', Parks: 'Parken', Playgrounds: 'Speeltuinen', Viewpoints: 'Uitzichtpunten', 'Drinking water': 'Drinkwater',
  'Public toilets': 'Openbare toiletten', 'Public art': 'Kunst op straat', Benches: 'Bankjes',
  Cafe: 'Koffie', Bakery: 'Bakker', Restaurant: 'Restaurant', Bar: 'Café of bar', Museum: 'Museum', Gallery: 'Galerie', Bookshop: 'Boekwinkel',
  'Music venue': 'Muziekpodium', Park: 'Park', Playground: 'Speeltuin', Viewpoint: 'Uitzichtpunt', 'Public toilet': 'Openbaar toilet', Bench: 'Bankje',
};
// 16×16 line icons, drawn for this map.
export const ICONS = {
  cafe: '<path d="M3 6h8v4a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM11 7h1.2a1.6 1.6 0 0 1 0 3.4H11M5.5 1.8v2M8.5 1.8v2"/>',
  bakery: '<path d="M3 8.5C1.3 5 5 3 8 3s6.7 2 5 5.500V13H3z"/><path d="M6 6.500v2.500M10 6.500v2.5"/>',
  food: '<path d="M4.5 2v12M2.8 2v3.500a1.7 1.7 0 0 0 3.4 0V2M11 14V2c-2 1-2.5 4-2.5 6.500H11"/>',
  bar: '<path d="M3.5 3.500h7V13h-7zM10.5 6h2v4.500h-2M5.8 6.500v4M8.2 6.500v4"/>',
  grocery: '<path d="M1.500 2.500H4l1.500 7.500h7l1.500-5.500H4.500"/><circle cx="6.300" cy="12.800" r="1.100"/><circle cx="11.500" cy="12.800" r="1.100"/>',
  pharmacy: '<path d="M6 2h4v4h4v4h-4v4H6v-4H2V6h4z"/>',
  station: '<path d="M4 2.500h8v8H4zM4 7h8M5.500 10.500L3.500 14M10.500 10.500l2 3.500M6.500 4.700h3"/>',
  stop: '<path d="M4 1.500v13M4 2.500h8.500v6H4M6.500 5.500h3.500"/>',
  library: '<path d="M2.500 3h3v10h-3zM5.500 3h3v10h-3zM9.500 3.800l2.600-.8 2 9.700-2.600.7z"/>',
  cinema: '<path d="M2 6.500h12v7H2zM2 6.500l1-3.500 11 .500v3M6 3.200L5 6.500M10 3.400L9 6.500"/>',
  museum: '<path d="M2 6l6-3.800L14 6zM3.5 6v6M6.5 6v6M9.5 6v6M12.5 6v6M2 13.500h12"/>',
  gallery: '<path d="M2.5 3h11v10h-11zM4 11l3-4 2 2.500L10.5 8l2 3"/>',
  books: '<path d="M8 4C6 2.6 4 2.6 2 3v9.500c2-.4 4-.4 6 1 2-1.4 4-1.4 6-1V3c-2-.4-4-.4-6 1zM8 4v9.5"/>',
  music: '<path d="M6 12V3.500l7-1.500v8.5"/><circle cx="4.3" cy="12" r="1.8"/><circle cx="11.3" cy="10.5" r="1.8"/>',
  park: '<path d="M8 14V8M8 10.500l2.5-2"/><path d="M8 1.800c3 0 5 2 5 4.200S11 10 8 10 3 8.2 3 6s2-4.2 5-4.200z"/>',
  playground: '<path d="M2 14L5 3h6l3 11M6.5 3v7M9.5 3v7M5.5 10h5"/>',
  view: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
  tap: '<path d="M8 2s4.5 4.8 4.5 7.700a4.5 4.5 0 0 1-9 0C3.5 6.8 8 2 8 2z"/>',
  toilet: '<circle cx="5" cy="3.5" r="1.4"/><circle cx="11" cy="3.5" r="1.4"/><path d="M5 6.500L3 11h1v3h2v-3h1zM11 6.500v7.500M9.5 6.500h3v4"/>',
  art: '<path d="M4 14h8M5.5 14v-2.500h5V14M8 11.500C5.5 9 6 7 8 6s1.5-3 0-4c3 .5 4.5 3 3.5 5.500S9 10 8 11.500z"/>',
  bench: '<path d="M2 5.500h12M2 8.500h12M3.5 8.500V13M12.5 8.500V13"/>',
};
export const icon = kind => `<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${ICONS[kind] || ''}</svg>`;

export function createSurroundings(ctx) {
  const { THREE, THEME, scene, camera, controls, uniforms } = ctx;
  ctx.addText(NL);
  const root = new THREE.Group(), flat = new THREE.Group(), treeGroup = new THREE.Group(), things = new THREE.Group(), routeGroup = new THREE.Group();
  root.add(flat, treeGroup, things, routeGroup);
  scene.add(root);
  const S = { only: null, pinHeight: null, data: null, places: [], ways: null, trees: null, root, flat, treeGroup, things };
  const waiting = [];
  S.ready = f => S.data ? f() : waiting.push(f);
  const bin = url => fetch(`data/${url}`).then(r => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); });
  const pad4 = n => Math.ceil(n / 4) * 4;

  // One material for all that is flat, one for all that stands: both fog and dim like the buildings do.
  const flatMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, vertexColors: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `out vec3 vC; out vec3 vWorld; void main() { vC = color; vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `precision highp float; uniform vec3 uFogColor; uniform vec2 uFog; uniform vec3 uSun; uniform float uDay, uNow; in vec3 vC; in vec3 vWorld; out vec4 outColor;
      ${THEME.flat || 'vec3 flatShade(vec3 c, vec3 w, float d) { return c; }'}
      void main() { float d = length(vWorld - cameraPosition); outColor = vec4(mix(flatShade(vC, vWorld, d), uFogColor, smoothstep(uFog.x, uFog.y, d)), 1.0); }`,
  });
  const standMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, vertexColors: true,
    vertexShader: `in vec4 place; in float turn; in vec3 tint; uniform float uNow; out vec3 vC; out vec3 vN; out vec3 vWorld;
      void main() {
        float c = cos(turn), s = sin(turn);
        mat2 r = mat2(c, s, -s, c);
        vec3 p = position * vec3(place.z, place.w, place.z); p.xz = r * p.xz;
        ${THEME.sway ? 'p.xz += vec2(0.018, 0.012) * p.y * sin(uNow * 1.3 + place.x * 0.05 + place.y * 0.03) * step(0.5, color.r);' : ''}
        vN = normal; vN.xz = r * vN.xz;
        vC = color.r > 0.5 ? tint : color.g > 0.5 ? vec3(${new THREE.Color(THEME.trunk).toArray().map(v => v.toFixed(3))}) : vec3(0.0);
        vWorld = p + vec3(place.x, 0.0, place.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      }`,
    fragmentShader: `precision highp float; uniform vec3 uFogColor; uniform vec2 uFog; uniform vec3 uSun; uniform float uDay; in vec3 vC; in vec3 vN; in vec3 vWorld; out vec4 outColor;
      ${THEME.stand || `vec3 standShade(vec3 c, vec3 n, vec3 w) { return c * (0.78 + 0.3 * max(dot(n, uSun), 0.0)); }`}
      void main() { float d = length(vWorld - cameraPosition); outColor = vec4(mix(standShade(vC, normalize(vN), vWorld), uFogColor, smoothstep(uFog.x, uFog.y, d)), 1.0); }`,
  });
  S.flatMat = flatMat; S.standMat = standMat;

  // ---------- Ground ----------
  async function loadGround() {
    const buf = await bin('ground.bin');
    const [nP, nR, nV] = new Uint32Array(buf, 0, 3);
    const rs = new Uint32Array(buf, 12, nP + 1), vs = new Uint32Array(buf, 12 + 4 * (nP + 1), nR + 1);
    const at = 12 + 4 * (nP + 1) + 4 * (nR + 1), xz = new Float32Array(buf, at, 2 * nV), kind = new Uint8Array(buf, at + 8 * nV, nP);
    const colors = S.data.ground.map(k => new THREE.Color(THEME.ground[k]).toArray());
    const pos = new Float32Array(nV * 3), col = new Float32Array(nV * 3), idx = [];
    for (let v = 0; v < nV; v++) { pos[3 * v] = xz[2 * v]; pos[3 * v + 2] = xz[2 * v + 1]; }
    const ring = r => { const out = []; for (let v = vs[r]; v < vs[r + 1]; v++) out.push(new THREE.Vector2(xz[2 * v], xz[2 * v + 1])); return out; };
    let last = performance.now();
    for (let p = 0; p < nP; p++) {
      const a = vs[rs[p]], b = vs[rs[p + 1]];
      for (let v = a; v < b; v++) col.set(colors[kind[p]], 3 * v);
      const holes = []; for (let r = rs[p] + 1; r < rs[p + 1]; r++) holes.push(ring(r));
      for (const f of THREE.ShapeUtils.triangulateShape(ring(rs[p]), holes)) idx.push(a + f[0], a + f[1], a + f[2]);
      // Give the page a breath every few milliseconds: the city is already on screen while this runs.
      if (performance.now() - last > 12) { await new Promise(r => setTimeout(r)); last = performance.now(); }
    }
    addFlat(pos, col, new Uint32Array(idx), -8);
  }
  function addFlat(pos, col, idx, order, parent = flat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.Mesh(g, flatMat);
    m.renderOrder = order; m.frustumCulled = false;
    parent.add(m);
    return m;
  }
  // Ribbons: a line of points becomes a strip of the given width, mitred at its corners.
  function ribbon(pts, width, color, out) {
    const n = pts.length / 2, o = out.pos.length / 3;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      let ux = pts[2 * i] - pts[2 * a], uz = pts[2 * i + 1] - pts[2 * a + 1], vx = pts[2 * b] - pts[2 * i], vz = pts[2 * b + 1] - pts[2 * i + 1];
      const lu = Math.hypot(ux, uz) || 1, lv = Math.hypot(vx, vz) || 1;
      ux /= lu; uz /= lu; vx /= lv; vz /= lv;
      if (i === 0) { ux = vx; uz = vz; } if (i === n - 1) { vx = ux; vz = uz; }
      let tx = ux + vx, tz = uz + vz; const lt = Math.hypot(tx, tz) || 1; tx /= lt; tz /= lt;
      const w = width / 2 / Math.max(0.5, tx * ux + tz * uz);
      out.pos.push(pts[2 * i] - tz * w, 0, pts[2 * i + 1] + tx * w, pts[2 * i] + tz * w, 0, pts[2 * i + 1] - tx * w);
      out.col.push(...color, ...color);
      if (i) { const k = o + 2 * i; out.idx.push(k - 2, k - 1, k, k, k - 1, k + 1); }
    }
  }
  async function loadWays() {
    const buf = await bin('ways.bin');
    const [nW, nP] = new Uint32Array(buf, 0, 2);
    let o = 8;
    const kind = new Uint8Array(buf, o, nW); o += pad4(nW);
    const count = new Uint16Array(buf, o, nW); o += pad4(2 * nW);
    const start = new Float32Array(buf, o, 2 * nW); o += 8 * nW;
    const step = new Int16Array(buf, o, 2 * (nP - nW));
    const names = S.data.ways, color = names.map(k => new THREE.Color(THEME.ways[k]).toArray());
    const deck = new THREE.Color(THEME.bridge || THEME.ways.street).toArray();
    const layers = [{ pos: [], col: [], idx: [] }, { pos: [], col: [], idx: [] }];
    S.ways = [];
    let k = 0, last = performance.now();
    for (let i = 0; i < nW; i++) {
      const pts = new Float32Array(2 * count[i]);
      let x = start[2 * i], z = start[2 * i + 1];
      pts[0] = x; pts[1] = z;
      for (let j = 1; j < count[i]; j++, k++) { x += step[2 * k] / 10; z += step[2 * k + 1] / 10; pts[2 * j] = x; pts[2 * j + 1] = z; }
      const what = names[kind[i] & 127], bridge = kind[i] > 127;
      S.ways.push({ kind: what, bridge, pts });
      if (bridge && what !== 'rail') ribbon(pts, WIDTH[what] + 3, deck, layers[0]);
      ribbon(pts, WIDTH[what], color[kind[i] & 127], what === 'main' || what === 'street' ? layers[0] : layers[1]);
      if (performance.now() - last > 12) { await new Promise(r => setTimeout(r)); last = performance.now(); }
    }
    layers.forEach((l, i) => addFlat(new Float32Array(l.pos), new Float32Array(l.col), new Uint32Array(l.idx), -7 + i));
  }

  // ---------- Trees, boats, benches: instances of a few small shapes ----------
  // A vertex colour says what a corner takes: red the instance's tint, green the trunk's colour.
  function shape(parts) {
    const pos = [], nor = [], col = [];
    for (const [g, role] of parts) {
      const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals();
      pos.push(...f.attributes.position.array); nor.push(...f.attributes.normal.array);
      for (let i = 0; i < f.attributes.position.count; i++) col.push(role === 0 ? 1 : 0, role === 1 ? 1 : 0, 0);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }
  function instances(base, rows, order = 0) {
    const g = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'color']) g.setAttribute(k, base.attributes[k]);
    const place = new Float32Array(rows.length * 4), turn = new Float32Array(rows.length), tint = new Float32Array(rows.length * 3);
    rows.forEach((r, i) => { place.set(r.slice(0, 4), 4 * i); turn[i] = r[4]; tint.set(r[5], 3 * i); });
    g.setAttribute('place', new THREE.InstancedBufferAttribute(place, 4));
    g.setAttribute('turn', new THREE.InstancedBufferAttribute(turn, 1));
    g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3));
    g.instanceCount = rows.length;
    const m = new THREE.Mesh(g, standMat);
    m.renderOrder = order;
    return m;
  }
  const rand = i => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
  async function loadTrees() {
    const buf = await bin('trees.bin');
    const [n, mapped] = new Uint32Array(buf, 0, 2), xz = new Int16Array(buf, 8, 2 * n);
    S.trees = { xz, n, mapped };
    const crown = new THREE.IcosahedronGeometry(1, 0); crown.scale(1, 1.05, 1); crown.translate(0, 1.95, 0);
    const trunk = new THREE.CylinderGeometry(0.09, 0.13, 1.2, 4, 1, true); trunk.translate(0, 0.6, 0);
    const base = shape([[crown, 0], [trunk, 1]]);
    const tints = THEME.tree.map(c => new THREE.Color(c).toArray()), chunks = new Map();
    for (let i = 0; i < n; i++) {
      const x = xz[2 * i] / 2, z = xz[2 * i + 1] / 2, key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
      if (!chunks.has(key)) chunks.set(key, []);
      const s = 2.1 + 1.5 * rand(i);
      chunks.get(key).push([x, z, s, s * (0.95 + 0.5 * rand(i + 7)), rand(i + 3) * 6.283, tints[Math.floor(rand(i + 5) * tints.length)]]);
    }
    for (const [key, rows] of chunks) {
      // Shuffled, so that drawing only the first few hundred of a far chunk thins it evenly.
      rows.sort((a, b) => rand(a[0] * 3 + a[1]) - rand(b[0] * 3 + b[1]));
      const m = instances(base, rows), [cx, cz] = key.split(',').map(v => (+v + 0.5) * CHUNK);
      m.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 8, cz), CHUNK * 0.72);
      m.userData = { cx, cz, n: rows.length };
      m.visible = false;
      treeGroup.add(m);
    }
  }
  async function loadBoats() {
    const buf = await bin('boats.bin'), n = new Uint32Array(buf, 0, 1)[0], a = new Float32Array(buf, 4, 5 * n);
    S.boats = { a, n };
    // Houseboats come in every proportion, so each is its own hull and cabin in one buffer.
    const pos = [], nor = [], col = [], hull = new THREE.Color(THEME.boat[0]).toArray(), tops = THEME.boat.slice(1).map(c => new THREE.Color(c).toArray());
    const add = (x, z, l, w, ang, y0, y1, c) => {
      const g = new THREE.BoxGeometry(l, y1 - y0, w).toNonIndexed();
      g.translate(0, (y0 + y1) / 2, 0); g.rotateY(-ang); g.translate(x, 0, z);
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
      for (let i = 0; i < 36; i++) col.push(...c);
    };
    for (let i = 0; i < n; i++) {
      const [x, z, l, w, ang] = a.subarray(5 * i, 5 * i + 5);
      add(x, z, l, w, ang, -0.3, 1, hull);
      add(x, z, l * 0.72, w * 0.78, ang, 1, 2.7, tops[i % tops.length]);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, boatMat());
    m.frustumCulled = false; g.instanceCount = 1;
    things.add(m);
  }
  const boatMat = () => new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, vertexColors: true,
    vertexShader: 'out vec3 vC; out vec3 vN; out vec3 vWorld; void main() { vC = color; vN = normal; vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: standMat.fragmentShader,
  });
  function addBenches() {
    const seat = new THREE.BoxGeometry(1.8, 0.12, 0.55); seat.translate(0, 0.5, 0);
    const back = new THREE.BoxGeometry(1.8, 0.45, 0.08); back.translate(0, 0.85, -0.26);
    const legs = new THREE.BoxGeometry(1.4, 0.45, 0.3); legs.translate(0, 0.22, 0);
    const c = new THREE.Color(THEME.bench).toArray(), b = S.data.props.bench || [], rows = [];
    for (let i = 0; i < b.length; i += 2) rows.push([b[i], b[i + 1], 1, 1, rand(i) * 6.283, c]);
    if (!rows.length) return;
    S.benches = instances(shape([[seat, 0], [back, 0], [legs, 1]]), rows);
    S.benches.frustumCulled = false;
    things.add(S.benches);
  }

  // ---------- Places ----------
  // Buttons over the map, a fixed pool of them. Every few frames the best places near the middle of the view are
  // chosen, none closer than a label's width to another; in between, the buttons only follow their places.
  const layer = document.createElement('div');
  layer.className = 'places';
  document.body.insertBefore(layer, document.querySelector('.veil'));
  const pool = Array.from({ length: 44 }, () => {
    const el = document.createElement('button');
    el.className = 'place'; el.hidden = true;
    layer.append(el);
    el.onclick = () => el.place && (S.onPick?.(el.place) || S.onPlace?.(el.place, el));
    // Resting on a pin, or reaching it with the Tab key, names it in the preview (cards.js).
    const over = p => S.onHover?.(p);
    el.onpointerenter = e => { if (e.pointerType !== 'touch') over(el.place); }; el.onpointerleave = () => over(null);
    el.onfocus = () => { if (el.matches(':focus-visible')) over(el.place); }; el.onblur = () => over(null);
    return { el, place: null };
  });
  let on = new Set(), limit = Infinity;
  const v3 = new THREE.Vector3();
  const project = p => { v3.set(p.x, S.pinHeight ?? p.y, p.z).project(camera); return v3.z < 1 ? [(v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight] : null; };
  function choose(dist) {
    const max = Math.min(limit, ctx.phone.matches ? 14 : 44), reach = Math.max(450, dist * 1.1), T = controls.target;
    const picked = [], cells = new Set();
    // Names keep off the page's own furniture.
    const taken = [...document.querySelectorAll('.masthead, .panel, .modes, .tally, .lang, [data-solid]')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect());
    if (dist < 5200 && !ctx.questing()) {
      const near = S.places.filter(p => on.has(p.kind) && (!S.only || S.only(p)) && Math.abs(p.x - T.x) < reach && Math.abs(p.z - T.z) < reach)
        .sort((a, b) => S.rank ? S.rank(a) - S.rank(b) : a.rank - b.rank);
      for (const p of near) {
        if (picked.length >= max) break;
        if (p.minor && dist > 1100) continue;
        const s = project(p);
        if (!s || s[0] < 24 || s[0] > innerWidth - 24 || s[1] < 90 || s[1] > innerHeight - 120) continue;
        if (taken.some(r => s[0] > r.left - 90 && s[0] < r.right + 16 && s[1] > r.top - 16 && s[1] < r.bottom + 16)) continue;
        const cx = Math.floor(s[0] / 110), cy = Math.floor(s[1] / 54);
        if ([-1, 0, 1].some(i => [-1, 0, 1].some(j => cells.has(`${cx + i},${cy + j}`)))) continue;
        cells.add(`${cx},${cy}`); picked.push(p);
      }
    }
    // A place that stays keeps its button, so nothing flickers.
    const keep = new Set(picked), free = [];
    for (const b of pool) { if (b.place && keep.has(b.place)) keep.delete(b.place); else { b.place = b.el.place = null; b.el.hidden = true; free.push(b); } }
    for (const p of keep) {
      const b = free.pop(); if (!b) break;
      b.place = b.el.place = p; b.el.dataset.kind = p.kind;
      b.el.innerHTML = `${icon(p.kind)}<span>${ctx.esc(p.name)}</span>`;
      b.el.setAttribute('aria-label', `${p.name || ''} ${ctx.t(ONE[p.kind])}`.trim());
      b.el.hidden = false;
    }
  }
  S.refreshPlaces = () => { for (const b of pool) { b.place = b.el.place = null; b.el.hidden = true; } tick = 0; };
  S.show = kinds => { on = new Set(kinds); tick = 0; };
  S.shown = () => on;
  S.limit = n => { limit = n; tick = 0; };
  S.kindName = k => ctx.t(ONE[k]);
  S.kindsName = k => ctx.t(KIND_NAME[k]);
  S.near = (x, z, r, kinds) => S.places.filter(p => (!kinds || kinds.includes(p.kind)) && (p.x - x) ** 2 + (p.z - z) ** 2 < r * r);

  // ---------- Routes ----------
  S.route = null;
  S.showRoute = r => {
    S.route = r;
    routeGroup.children.forEach(m => m.geometry.dispose()); routeGroup.clear();
    if (!r) return;
    // Three widths in metres, for near, middling and far: the line stays about as thick on the screen.
    for (const [k, w] of [3.2, 8, 20].entries()) for (const [extra, c, o] of [[1.6, THEME.routeCase || '#ffffff', -4], [1, THEME.route, -3]]) {
      const out = { pos: [], col: [], idx: [] };
      ribbon(r.pts, w * extra, new THREE.Color(c).toArray(), out);
      addFlat(new Float32Array(out.pos), new Float32Array(out.col), new Uint32Array(out.idx), o, routeGroup).userData.size = k;
    }
  };
  // Any other line over the streets, as [case, line]; the caller takes it away again.
  S.line = (pts, w) => [[1.8, THEME.routeCase || '#ffffff', -2], [1, THEME.route, -1]].map(([extra, c, o]) => {
    const out = { pos: [], col: [], idx: [] };
    ribbon(pts, w * extra, new THREE.Color(c).toArray(), out);
    return addFlat(new Float32Array(out.pos), new Float32Array(out.col), new Uint32Array(out.idx), o);
  });
  // Distance along a route → a point on it and the direction there.
  S.along = (r, m) => {
    if (!r.cum) { r.cum = [0]; for (let i = 2; i < r.pts.length; i += 2) r.cum.push(r.cum.at(-1) + Math.hypot(r.pts[i] - r.pts[i - 2], r.pts[i + 1] - r.pts[i - 1])); }
    const L = r.cum.at(-1), d = Math.max(0, Math.min(L, m));
    let lo = 0, hi = r.cum.length - 1;
    while (hi - lo > 1) { const k = (lo + hi) >> 1; if (r.cum[k] <= d) lo = k; else hi = k; }
    const f = (d - r.cum[lo]) / (r.cum[hi] - r.cum[lo] || 1), p = r.pts;
    const dx = p[2 * hi] - p[2 * lo], dz = p[2 * hi + 1] - p[2 * lo + 1], l = Math.hypot(dx, dz) || 1;
    return { x: p[2 * lo] + dx * f, z: p[2 * lo + 1] + dz * f, dx: dx / l, dz: dz / l, length: L };
  };

  let loading = null;
  S.load = () => loading ||= (async () => {
    const data = await fetch('data/surroundings.json').then(r => r.ok ? r.json() : null).catch(() => null);
    if (!data) { document.body.classList.add('no-surroundings'); return; }   // the map works without them
    let rank = 0;
    for (const [kind, list] of Object.entries(data.places)) list.forEach(([name, x, z, info], i) => S.places.push({ kind, name, x, z, info, y: kind === 'park' ? 14 : 20, rank: i / list.length + (rank++ % 7) * 0.001 }));
    for (const kind of ['tap', 'toilet', 'view', 'art', 'bench']) {
      const a = data.props[kind] || [];
      for (let i = 0; i < a.length; i += 2) S.places.push({ kind, name: '', x: a[i], z: a[i + 1], y: 3, rank: 1 + rand(i), minor: true });
    }
    S.data = data; S.routes = data.routes;
    addBenches();
    waiting.splice(0).forEach(f => f());
    await Promise.allSettled([loadBoats(), loadTrees(), loadGround(), loadWays()]).then(rs => rs.forEach(r => r.status === 'rejected' && console.warn('surroundings:', r.reason)));
    S.complete = true;
  })();

  let tick = 0;
  ctx.frames.push(() => {
    const dist = camera.position.distanceTo(controls.target), c = camera.position;
    for (const m of routeGroup.children) m.visible = m.userData.size === (dist < 750 ? 0 : dist < 2600 ? 1 : 2);
    if (tick++ % 14 === 0) {
      choose(dist);
      const high = c.y;
      for (const m of treeGroup.children) {
        const d = Math.hypot(m.userData.cx - c.x, m.userData.cz - c.z, high);
        m.visible = d < TREE_FAR;
        // Near chunks whole; from a kilometre on, fewer and fewer.
        m.geometry.instanceCount = Math.ceil(m.userData.n * Math.min(1, Math.max(0.18, 1.45 - d / 2200)));
      }
      things.visible = high < 3500;
      if (S.benches) S.benches.visible = high < 420;
    }
    for (const b of pool) {
      if (!b.place) continue;
      const s = project(b.place);
      if (!s) { b.el.hidden = true; b.place = b.el.place = null; continue; }
      b.el.style.transform = `translate(${s[0].toFixed(1)}px, ${s[1].toFixed(1)}px)`;
    }
  });
  ctx.languageChanged.push(S.refreshPlaces);
  return S;
}
