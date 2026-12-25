// Atlas: a city you read. Nothing here plays by itself. Two instruments do the work:
//   the strip   a running route laid out straight, every building you pass on its left and right, by height and age;
//               drag along it and the map follows
//   the circle  everything within five, ten or fifteen minutes' walk of a point, counted; the rest of the sheet fades
// Around them the frame is a scale: each black or white bar is a round number of metres at the middle of the view.
import { PLACE_KINDS, KIND_NAME, icon } from './surroundings.js';

const NL = {
  'Running routes': 'Hardlooproutes', 'On the map': 'Op de kaart', 'Within a walk': 'Op loopafstand', 'Index': 'Register', 'Close index': 'Register sluiten',
  'Everything within': 'Alles binnen', 'minutes': 'minuten', 'Click the map to set the circle down.': 'Klik op de kaart om de cirkel neer te zetten.',
  'Tap the map to move the circle.': 'Tik op de kaart om de cirkel te verplaatsen.', 'Click the map to pick it up again.': 'Klik op de kaart om hem weer op te pakken.',
  'On foot, as the crow flies': 'Te voet, hemelsbreed', 'half of them older than': 'de helft ouder dan', 'oldest': 'oudste', 'trees': 'bomen', 'Put the circle away': 'Cirkel opbergen',
  'Turn the map: drag, or click for north up': 'Draai de kaart: sleep, of klik voor het noorden boven', 'Left': 'Links', 'Right': 'Rechts',
  'Run it': 'Loop hem', 'Stop': 'Stop', 'min at': 'min bij', 'Drag along the strip to follow the route.': 'Sleep langs de strook om de route te volgen.',
  'Search': 'Zoeken', 'Route strip: arrow keys move along the route': 'Routestrook: pijltjestoetsen bewegen langs de route',
  'Look straight down': 'Recht van boven', 'Look at an angle': 'Schuin van boven', 'an open side': 'open zijde',
};
const PACE = 5.5;       // minutes a kilometre
const WALK = 80;        // metres a minute, 4.8 km/h
const km = (m, l) => (m / 1000).toLocaleString(l === 'nl' ? 'nl-NL' : 'en', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function startExperience(ctx) {
  const { THREE, THEME, camera, controls, uniforms, canvas, config, t, esc, surroundings: S, phone } = ctx;
  ctx.addText(NL);
  const $ = (html, parent = document.body) => { const d = document.createElement('template'); d.innerHTML = html.trim(); return parent.appendChild(d.content.firstChild); };

  ctx.water.material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uWater: { value: new THREE.Color(THEME.water) } }, depthTest: false, depthWrite: false,
    vertexShader: 'out vec3 vWorld; void main() { vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp float; uniform vec3 uWater, uFogColor; uniform vec2 uFog; in vec3 vWorld; out vec4 outColor; ${THEME.waterShade}
      void main() { float d = length(vWorld - cameraPosition), px = max(length(dFdx(vWorld)), length(dFdy(vWorld)));
        outColor = vec4(mix(waterShade(uWater, vWorld, px, d), uFogColor, smoothstep(uFog.x, uFog.y, d)), 1.0); }`,
  });

  // ---------- Every building in a grid, for the strip and the circle ----------
  const CELL = 60, grid = new Map(), key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
  const N = config.stats.buildings, st = config.attrStride, A = ctx.attrs;
  const X = new Float32Array(N), Z = new Float32Array(N), H = new Float32Array(N), Y = new Int16Array(N);
  for (let g = 0; g < N; g++) {
    const o = g * st;
    X[g] = A.getFloat32(o + 36, true); Z[g] = A.getFloat32(o + 40, true); H[g] = A.getUint16(o + 8, true) / 10; Y[g] = A.getInt16(o + 12, true);
    const k = key(X[g], Z[g]); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(g);
  }
  function* within(x, z, r) {
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const c = grid.get(i * 4096 + j); if (c) for (const g of c) if ((X[g] - x) ** 2 + (Z[g] - z) ** 2 < r * r) yield g;
    }
  }

  // ---------- The frame ----------
  const frame = $('<div class="neatline" aria-hidden="true"><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i></div>');
  const tools = $(`<div class="tools" data-solid>
    <button class="compass"><svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29"/><g class="rose"><path class="n" d="M32 8l6 24H26z"/><path class="s" d="M32 56l6-24H26z"/><text x="32" y="7" text-anchor="middle">N</text></g></svg></button>
    <button class="tilt"></button>
    <button class="find"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.6"/><path d="M10.5 10.5L14 14"/></svg></button>
    <button class="walk" aria-pressed="false"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="8" cy="8" r="6.2" stroke-dasharray="2.4 1.9"/><circle cx="8" cy="8" r="1.2" fill="currentColor"/></svg><span></span></button>
    <p class="scale"><i></i><span></span></p><p class="coords"></p></div>`);
  const rose = tools.querySelector('.rose'), compass = tools.querySelector('.compass');
  let grab = null;
  compass.addEventListener('pointerdown', e => { compass.setPointerCapture(e.pointerId); grab = { a: angleAt(e), b: ctx.navigator.bearing(), moved: false }; });
  const angleAt = e => { const r = compass.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY); };
  compass.addEventListener('pointermove', e => {
    if (!grab) return;
    const by = angleAt(e) - grab.a; if (Math.abs(by) > 0.05) grab.moved = true;
    if (grab.moved) turn(grab.b + by);
  });
  compass.addEventListener('pointerup', () => { if (grab && !grab.moved) ctx.navigator.north(); grab = null; });
  compass.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); ctx.navigator.north(); } });
  const sph = new THREE.Spherical(), off = new THREE.Vector3();
  function turn(theta, phi) {
    off.copy(camera.position).sub(controls.target); sph.setFromVector3(off); sph.theta = theta ?? sph.theta; sph.phi = phi ?? sph.phi;
    camera.position.copy(controls.target).add(off.setFromSpherical(sph));
  }
  const isPlan = () => controls.getPolarAngle() < 0.12;
  tools.querySelector('.tilt').onclick = () => {
    const from = controls.getPolarAngle(), to = isPlan() ? 0.9 : 0.02, t0 = performance.now();
    const step = n => { const k = Math.min(1, Math.max(0, (n - t0) / 450)); turn(undefined, from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  tools.querySelector('.find').onclick = () => ctx.navigator.search();
  let lastScale = '', tick = 0;
  function instruments() {
    const b = ctx.navigator.bearing();
    rose.setAttribute('transform', `rotate(${(b * 180 / Math.PI).toFixed(1)} 32 32)`);
    if (tick++ % 6) return;
    const dist = camera.position.distanceTo(controls.target), ppm = innerHeight / (2 * dist * Math.tan(camera.fov * Math.PI / 360));
    const m = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find(v => v * ppm > 46) || 5000, px = (m * ppm).toFixed(1);
    const [lat, lon] = ctx.toLatLon(controls.target.x, controls.target.z);
    const text = `${m}|${px}|${lat.toFixed(4)}|${lon.toFixed(4)}|${isPlan()}|${ctx.lang()}`;
    if (text === lastScale) return;
    lastScale = text;
    frame.style.setProperty('--bar', px + 'px');
    tools.querySelector('.scale i').style.width = Math.min(200, px) + 'px';
    tools.querySelector('.scale span').textContent = m < 1000 ? `${m} m` : `${m / 1000} km`;
    tools.querySelector('.coords').textContent = `${lat.toFixed(4)}° N, ${lon.toFixed(4)}° ${ctx.lang() === 'nl' ? 'O' : 'E'}`;
    const tilt = tools.querySelector('.tilt');
    tilt.textContent = isPlan() ? '3D' : '2D'; tilt.title = t(isPlan() ? 'Look at an angle' : 'Look straight down'); tilt.setAttribute('aria-label', tilt.title);
  }

  // ---------- Index: routes and symbols ----------
  const index = $('<aside class="index" data-solid></aside>'), opener = $('<button class="index-open"></button>');
  let shown = new Set(['cafe', 'museum', 'park', 'tap']), open = !phone.matches;
  function drawIndex() {
    opener.textContent = t(open ? 'Close index' : 'Index'); opener.setAttribute('aria-expanded', open);
    index.hidden = !open;
    if (!S.data) return;
    index.innerHTML = `<h2>${t('Running routes')}</h2><ul class="routes">${S.routes.map(r => `<li><button data-r="${r.id}" aria-pressed="${S.route === r}">
        <b>${esc(ctx.L10(r.name))}</b><span>${km(r.metres, ctx.lang())} km</span></button></li>`).join('')}</ul>
      <h2>${t('On the map')}</h2><ul class="symbols">${PLACE_KINDS.filter(k => S.data.counts[k]).map(k => `<li><button data-k="${k}" aria-pressed="${shown.has(k)}">${icon(k)}<span>${t(KIND_NAME[k])}</span><i>${ctx.fmt(S.data.counts[k])}</i></button></li>`).join('')}</ul>`;
    index.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const r = S.routes.find(r => r.id === b.dataset.r); S.route === r ? closeStrip() : openStrip(r); });
    index.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
      const k = b.dataset.k; shown.has(k) ? shown.delete(k) : shown.add(k);
      b.setAttribute('aria-pressed', shown.has(k)); S.show(shown);
    });
  }
  opener.onclick = () => { open = !open; drawIndex(); };
  S.show(shown);
  S.ready(drawIndex);

  // ---------- The strip ----------
  const strip = $(`<section class="strip" data-solid hidden><header><div><h2></h2><p></p></div><output></output><button class="run"></button><button class="shut">×</button></header>
    <canvas tabindex="0" role="slider" aria-valuemin="0"></canvas></section>`);
  const sc = strip.querySelector('canvas'), sx = sc.getContext('2d'), STEP = 8;
  const runner = new THREE.Group();
  {
    const mat = c => new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true });
    const disc = (r, c, o) => { const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32), mat(c)); m.rotation.x = -Math.PI / 2; m.renderOrder = o; return m; };
    runner.add(disc(11, '#ffffff', 21), disc(8, THEME.route, 22)); runner.visible = false; ctx.scene.add(runner);
  }
  let R = null, at = 0, going = false, rows = null, lookX = 0, lookZ = 1;
  function survey(r) {
    // Walk the route in steps of eight metres; on either side, the nearest building abreast of you.
    const L = S.along(r, 0).length, out = [];
    for (let m = 0; m < L; m += STEP) {
      const p = S.along(r, m), side = [null, null], best = [1e9, 1e9];
      for (const g of within(p.x, p.z, 62)) {
        const dx = X[g] - p.x, dz = Z[g] - p.z, fwd = dx * p.dx + dz * p.dz, lat = dx * -p.dz + dz * p.dx;   // lat > 0: to the right
        const score = Math.abs(lat) + Math.abs(fwd) * 2.5;
        if (Math.abs(fwd) < 14 && H[g] > 3.5 && score < best[lat > 0 ? 1 : 0]) { best[lat > 0 ? 1 : 0] = score; side[lat > 0 ? 1 : 0] = g; }
      }
      out.push(side);
    }
    // Trees and places beside the route.
    const marks = [], trees = new Uint8Array(out.length);
    if (S.trees) for (let i = 0; i < S.trees.n; i++) { const k = nearestStep(r, S.trees.xz[2 * i] / 2, S.trees.xz[2 * i + 1] / 2, 14); if (k >= 0) trees[k] = 1; }
    for (const p of S.places) if (['tap', 'toilet', 'cafe'].includes(p.kind)) { const k = nearestStep(r, p.x, p.z, p.kind === 'cafe' ? 26 : 30); if (k >= 0) marks.push({ k, kind: p.kind }); }
    return { out, marks, trees, L };
  }
  function nearestStep(r, x, z, reach) {
    if (!r.cells) { r.cells = new Map(); const L = S.along(r, 0).length; for (let m = 0, k = 0; m < L; m += STEP, k++) { const p = S.along(r, m), c = key(p.x, p.z); if (!r.cells.has(c)) r.cells.set(c, []); r.cells.get(c).push([k, p.x, p.z]); } }
    let best = reach * reach, hit = -1;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [k, px, pz] of r.cells.get((Math.floor(x / CELL) + i) * 4096 + Math.floor(z / CELL) + j) || []) { const d = (px - x) ** 2 + (pz - z) ** 2; if (d < best) { best = d; hit = k; } }
    return hit;
  }
  function drawStrip() {
    if (!R) return;
    const w = sc.clientWidth, h = sc.clientHeight, dpr = devicePixelRatio, mid = h / 2 - 5, ink = '#13203b';
    sc.width = w * dpr; sc.height = h * dpr; sx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = rows.out.length, bw = w / n, scale = (mid - 14) / 34;
    rows.out.forEach((side, k) => side.forEach((g, s) => {
      const x = k * bw, dir = s ? 1 : -1;
      if (g === null) return;
      const bh = Math.max(3, Math.min(34, H[g]) * scale);
      sx.fillStyle = ctx.periodOf(Y[g]).color;
      sx.fillRect(x, dir < 0 ? mid - 6 - bh : mid + 6, bw + 0.4, bh);
      if (k && rows.out[k - 1][s] !== g && bw > 1.2) { sx.fillStyle = 'rgba(19,32,59,.55)'; sx.fillRect(x, dir < 0 ? mid - 6 - bh : mid + 6, 0.6, bh); }
    }));
    sx.fillStyle = '#6fa35f';
    rows.trees.forEach((v, k) => { if (v) { sx.beginPath(); sx.arc((k + 0.5) * bw, mid - 3.2, 1.7, 0, 7); sx.fill(); } });
    sx.fillStyle = THEME.route; sx.fillRect(0, mid - 1, w, 2);
    let lastX = -99;
    for (const m of rows.marks.sort((a, b) => a.k - b.k)) {
      const x = (m.k + 0.5) * bw; if (x - lastX < 7) continue; lastX = x;
      sx.fillStyle = m.kind === 'cafe' ? ink : '#1d7fb5'; sx.beginPath();
      if (m.kind === 'cafe') sx.rect(x - 2, mid + 2, 4, 4); else sx.arc(x, mid + 4, 2.4, 0, 7);
      sx.fill();
    }
    sx.fillStyle = ink; sx.font = `500 12px ${THEME.font}`; sx.textAlign = 'center';
    const every = w < 500 ? 2000 : 1000;
    for (let m = every; m < rows.L - 150; m += every) { const x = m / rows.L * w; sx.fillRect(x, h - 14, 1, 4); sx.fillText(`${m / 1000} km`, x, h - 1); }
    const x = at / rows.L * w;
    sx.fillRect(x - 0.75, 0, 1.5, h - 14);
    const side = rows.out[Math.min(n - 1, Math.floor(at / STEP))], say = g => g === null ? t('an open side') : ctx.building(g).year;
    strip.querySelector('output').innerHTML = `<b>${km(at, ctx.lang())} km</b><span>${t('Left')}: ${say(side[0])}</span><span>${t('Right')}: ${say(side[1])}</span>`;
    sc.setAttribute('aria-valuenow', Math.round(at)); sc.setAttribute('aria-valuemax', Math.round(rows.L)); sc.setAttribute('aria-valuetext', `${km(at, ctx.lang())} km`);
  }
  function stripText() {
    strip.querySelector('h2').textContent = ctx.L10(R.name);
    strip.querySelector('header p').textContent = `${ctx.L10(R.text)} ${km(R.metres, ctx.lang())} km, ${Math.round(R.metres / 1000 * PACE)} ${t('min at')} 5:30/km.`;
    strip.querySelector('.run').textContent = t(going ? 'Stop' : 'Run it');
    strip.querySelector('.shut').setAttribute('aria-label', t('Close'));
    sc.setAttribute('aria-label', t('Route strip: arrow keys move along the route'));
  }
  function openStrip(r) {
    lensOff(); ctx.pinCard(-1); ctx.stopPlay();
    R = r; at = 0; going = false; rows = survey(r);
    S.showRoute(r); runner.visible = true; strip.hidden = false; document.body.classList.add('with-strip');
    stripText(); if (phone.matches) open = false; drawIndex();
    // The whole route first, seen from the south.
    const xs = r.pts.filter((_, i) => !(i % 2)), zs = r.pts.filter((_, i) => i % 2), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    place(0); ctx.flyTo((x0 + x1) / 2, (z0 + z1) / 2 + (z1 - z0) * 0.12, null, Math.max(x1 - x0, (z1 - z0) * 1.5) * (phone.matches ? 2.6 : 1.55) + 300);
    drawStrip();
  }
  function closeStrip() { R = null; going = false; S.showRoute(null); runner.visible = false; strip.hidden = true; document.body.classList.remove('with-strip'); drawIndex(); }
  function place(m) { const p = S.along(R, m); runner.position.set(p.x, 0.5, p.z); return p; }
  // Following the route: the view looks ahead along a smoothed direction, so corners turn rather than snap.
  function follow(m, dt) {
    at = Math.max(0, Math.min(rows.L, m));
    const p = place(at), q = S.along(R, Math.min(rows.L, at + 60)), l = Math.hypot(q.x - p.x, q.z - p.z);
    const k = 1 - Math.exp(-dt * 2.2);
    if (l > 1) { lookX += ((q.x - p.x) / l - lookX) * k; lookZ += ((q.z - p.z) / l - lookZ) * k; }
    const e = 1 - Math.exp(-dt * 5), n = Math.hypot(lookX, lookZ) || 1;
    controls.target.x += (p.x - controls.target.x) * e; controls.target.z += (p.z - controls.target.z) * e; controls.target.y = 0;
    off.set(-lookX / n * 210, 175, -lookZ / n * 210).add(controls.target);
    camera.position.lerp(off, e);
    drawStrip();
  }
  let dragging = false, until = 0;
  const mAt = e => e.offsetX / sc.clientWidth * rows.L;
  sc.addEventListener('pointerdown', e => { sc.setPointerCapture(e.pointerId); dragging = true; going = false; stripText(); at = mAt(e); });
  sc.addEventListener('pointermove', e => { if (dragging) at = mAt(e); });
  sc.addEventListener('pointerup', () => { dragging = false; until = performance.now() + 900; });
  sc.addEventListener('keydown', e => {
    const by = { ArrowRight: 40, ArrowUp: 40, ArrowLeft: -40, ArrowDown: -40, PageUp: 400, PageDown: -400 }[e.key];
    if (by === undefined && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault(); e.stopPropagation();
    at = e.key === 'Home' ? 0 : e.key === 'End' ? rows.L : Math.max(0, Math.min(rows.L, at + by)); until = performance.now() + 900;
  });
  strip.querySelector('.run').onclick = () => { going = !going; if (going && at >= rows.L - 1) at = 0; stripText(); };
  strip.querySelector('.shut').onclick = closeStrip;
  // Taking hold of the map ends the run where it is.
  canvas.addEventListener('pointerdown', () => { if (going) { going = false; stripText(); } });

  // ---------- The circle ----------
  const lens = $('<section class="lens" data-solid hidden></section>'), walk = tools.querySelector('.walk'), LENS = uniforms.uLens.value;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.992, 1, 128), new THREE.MeshBasicMaterial({ color: THEME.route, depthTest: false, transparent: true }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 20; ring.visible = false; ctx.scene.add(ring);
  let held = false, minutes = 5, before = null;
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ray = new THREE.Raycaster(), hit = new THREE.Vector3();
  const groundAt = (x, y) => { ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera); return ray.ray.intersectPlane(plane, hit); };
  function lensAt(x, z) {
    LENS.set(x, z, minutes * WALK, 1); ring.position.set(x, 0.3, z); ring.scale.setScalar(minutes * WALK); ring.visible = true;
    count();
  }
  const inside = p => (p.x - LENS.x) ** 2 + (p.z - LENS.y) ** 2 < LENS.z ** 2;
  function count() {
    const [x, z, r] = LENS.toArray(), ys = []; let oldest = -1;
    const shares = ctx.periods.map(() => 0);
    for (const g of within(x, z, r)) { if (H[g] < 3.5) continue; ys.push(Y[g]); shares[ctx.periods.indexOf(ctx.periodOf(Y[g]))]++; if (oldest < 0 || Y[g] < Y[oldest]) oldest = g; }
    ys.sort((a, b) => a - b);
    let trees = 0; if (S.trees) for (let i = 0; i < S.trees.n; i++) if ((S.trees.xz[2 * i] / 2 - x) ** 2 + (S.trees.xz[2 * i + 1] / 2 - z) ** 2 < r * r) trees++;
    const n = {}; for (const p of S.near(x, z, r)) n[p.kind] = (n[p.kind] || 0) + 1;
    const f = ctx.fmt;
    lens.innerHTML = `<button class="shut" aria-label="${t('Put the circle away')}">×</button>
      <h2>${t('Everything within')} <span class="mins" role="group">${[5, 10, 15].map(m => `<button data-m="${m}" aria-pressed="${m === minutes}">${m}</button>`).join('')}</span> ${t('minutes')}</h2><p class="crow">${t('On foot, as the crow flies')}</p>
      <p class="big"><b>${f(ys.length)}</b> ${t('buildings')}${ys.length ? `, ${t('half of them older than')} <b>${ys[ys.length >> 1]}</b>` : ''}</p>
      <div class="ages" aria-hidden="true">${shares.map((v, i) => v ? `<i style="flex:${v};background:${ctx.periods[i].color}"></i>` : '').join('')}</div>
      <ul><li>${icon('park')}<b>${f(trees)}</b> ${t('trees')}</li>${['cafe', 'bakery', 'food', 'bar', 'museum', 'bench', 'tap', 'art'].filter(k => n[k]).map(k => `<li>${icon(k)}<b>${f(n[k])}</b> ${t(KIND_NAME[k]).toLowerCase()}</li>`).join('')}</ul>
      ${oldest >= 0 ? `<button class="oldest" data-g="${oldest}">${t('oldest')}: ${esc(ctx.tr(ctx.wikiOf(oldest), 'label') || '')} <b>${Y[oldest]}</b></button>` : ''}
      <p class="how">${t(matchMedia('(hover: none)').matches ? 'Tap the map to move the circle.' : held ? 'Click the map to set the circle down.' : 'Click the map to pick it up again.')}</p>`;
  }
  // One listener for the whole box: it is redrawn as the circle moves, sometimes between a press and its release.
  lens.addEventListener('pointerdown', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.className === 'shut') lensOff();
    else if (b.dataset.m) { minutes = +b.dataset.m; lensAt(LENS.x, LENS.y); }
    else if (b.dataset.g) { const g = +b.dataset.g; held = false; ctx.noHover = false; count(); ctx.flyTo(X[g], Z[g], () => ctx.pinCard(g, innerWidth * 0.4, 140), 420); }
  });
  lens.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('button')) { e.preventDefault(); e.target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); } });
  function lensOn() {
    if (R) closeStrip(); ctx.pinCard(-1);
    held = true; ctx.noHover = true; S.only = inside; lens.hidden = false; walk.setAttribute('aria-pressed', true); document.body.classList.add('with-lens');
    const dist = camera.position.distanceTo(controls.target);
    if (dist > 3200 || dist < 700) ctx.flyTo(controls.target.x, controls.target.z, null, 1900);
    lensAt(controls.target.x, controls.target.z);
  }
  function lensOff() { held = false; ctx.noHover = false; S.only = null; LENS.w = 0; ring.visible = false; lens.hidden = true; walk.setAttribute('aria-pressed', false); document.body.classList.remove('with-lens'); }
  walk.onclick = () => LENS.w ? lensOff() : lensOn();
  let pend = null;
  canvas.addEventListener('pointermove', e => { if (held && !e.buttons && e.pointerType === 'mouse') pend = [e.clientX, e.clientY]; });
  ctx.onTap = e => {
    if (!LENS.w || ctx.questing()) return false;
    const p = groundAt(e.clientX, e.clientY);
    // With a mouse a click puts the circle down or picks it up; with a finger every tap moves it.
    if (p) { held = e.pointerType === 'mouse' ? !held : false; lensAt(p.x, p.z); }
    return true;
  };

  // ---------- Keys, places, language ----------
  ctx.onKey = e => {
    if (e.key === 'Escape' && !lens.hidden) { lensOff(); return true; }
    if (e.key === 'Escape' && R) { closeStrip(); return true; }
    if (e.code === 'KeyC') { walk.onclick(); return true; }
    return false;
  };
  ctx.navigator.onGo = h => { if (h.route) { openStrip(h.route); return true; } if (h.place) { shown.add(h.place.kind); S.show(shown); drawIndex(); } return false; };
  S.onPlace = p => {
    ctx.pinCard(-1);
    ctx.flyTo(p.x, p.z, () => ctx.openPlace(p), 300);
  };
  function words() {
    walk.querySelector('span').textContent = t('Within a walk'); walk.title = 'C';
    compass.title = t('Turn the map: drag, or click for north up'); compass.setAttribute('aria-label', compass.title);
    tools.querySelector('.find').setAttribute('aria-label', t('Search')); tools.querySelector('.find').title = `${t('Search')} (/)`;
    drawIndex(); if (R) { stripText(); drawStrip(); } if (LENS.w) count();
  }
  ctx.languageChanged.push(words); words();
  addEventListener('resize', drawStrip);
  // Quests need the sheet to themselves.
  new MutationObserver(() => { if (document.body.classList.contains('questing')) { if (R) closeStrip(); if (LENS.w) lensOff(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  ctx.frames.push((now, dt) => {
    instruments();
    if (pend) { const p = groundAt(...pend); pend = null; if (p) lensAt(p.x, p.z); }
    if (R) {
      runner.scale.setScalar(Math.max(0.45, camera.position.distanceTo(controls.target) / 900));
      if (going) { follow(at + dt * 34, dt); if (at >= rows.L) { going = false; stripText(); } }
      else if (dragging || now < until) follow(at, dt);
    }
  });
}
