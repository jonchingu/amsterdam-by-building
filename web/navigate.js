// Moving without a mouse, and going somewhere by name.
//   arrows or WASD  move        Q E  turn       R F  tilt        + −  closer, further
//   /  search                   H    whole city N    north up    Space  play the city's growth
const NL = {
  'Find a street, park, cafe or building': 'Zoek een straat, park, café of gebouw', 'Search': 'Zoeken', 'Nothing by that name.': 'Niets met die naam.',
  'Street': 'Straat', 'Canal': 'Gracht', 'Building': 'Gebouw', 'Running route': 'Hardlooproute',
};
export function createNavigator(ctx) {
  const { THREE, camera, controls, t, esc } = ctx;
  ctx.addText(NL);
  const down = new Set();
  const typing = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || document.querySelector('dialog[open]');
  const MOVES = { ArrowUp: 'fwd', KeyW: 'fwd', ArrowDown: 'back', KeyS: 'back', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    KeyQ: 'ccw', KeyE: 'cw', KeyR: 'up', KeyF: 'low', Equal: 'in', NumpadAdd: 'in', Minus: 'out', NumpadSubtract: 'out' };
  const N = { down, enabled: true };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
    if (e.key === '/') { e.preventDefault(); N.search(); return; }
    if (ctx.onKey?.(e)) { e.preventDefault(); return; }
    if (!N.enabled) return;
    if (e.code === 'KeyH') ctx.goHome();
    else if (e.code === 'KeyN') N.north();
    else if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); document.getElementById('play').click(); }
    const m = MOVES[e.code];
    // Arrows on a focused control belong to that control.
    if (m && !(e.code.startsWith('Arrow') && e.target !== document.body && e.target !== ctx.canvas)) { down.add(m); e.preventDefault(); }
  });
  addEventListener('keyup', e => { const m = MOVES[e.code]; if (m) down.delete(m); });
  addEventListener('blur', () => down.clear());

  const v = { x: 0, z: 0, turn: 0, tilt: 0, zoom: 0 }, sph = new THREE.Spherical(), off = new THREE.Vector3();
  ctx.frames.push((now, dt) => {
    if (!N.enabled || ctx.held) return;
    const has = k => down.has(k) ? 1 : 0, ease = 1 - Math.exp(-dt * 9);
    const want = { x: has('right') - has('left'), z: has('fwd') - has('back'), turn: has('cw') - has('ccw'), tilt: has('up') - has('low'), zoom: has('out') - has('in') };
    for (const k in v) { v[k] += (want[k] - v[k]) * ease; if (Math.abs(v[k]) < 0.002) v[k] = 0; }
    if (!Object.values(v).some(Boolean)) return;
    off.copy(camera.position).sub(controls.target);
    const dist = off.length(), a = Math.atan2(off.x, off.z), s = dist * 0.75 * dt;
    controls.target.x += (Math.cos(a) * v.x - Math.sin(a) * v.z) * s;
    controls.target.z += (-Math.sin(a) * v.x - Math.cos(a) * v.z) * s;
    sph.setFromVector3(off);
    sph.theta += v.turn * 1.5 * dt;
    sph.phi = Math.max(0.05, Math.min(controls.maxPolarAngle, sph.phi - v.tilt * 0.9 * dt));
    sph.radius = Math.max(controls.minDistance, Math.min(controls.maxDistance, dist * Math.exp(v.zoom * 1.5 * dt)));
    camera.position.copy(controls.target).add(off.setFromSpherical(sph));
  });
  // Turns the view to a bearing (0 = north up) over a third of a second.
  N.turnTo = bearing => {
    off.copy(camera.position).sub(controls.target); sph.setFromVector3(off);
    const from = sph.theta, by = Math.atan2(Math.sin(bearing - from), Math.cos(bearing - from)), t0 = performance.now();
    const step = now => {
      const k = Math.min(1, Math.max(0, (now - t0) / 350));
      sph.theta = from + by * (1 - (1 - k) ** 3);
      camera.position.copy(controls.target).add(off.setFromSpherical(sph));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  N.north = () => N.turnTo(0);
  N.bearing = () => Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);

  // ---------- Search ----------
  const dlg = document.createElement('dialog');
  dlg.className = 'search'; dlg.setAttribute('aria-label', 'Search');
  dlg.innerHTML = '<input id="search-q" type="search" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="search-list"><ul id="search-list" role="listbox"></ul>';
  document.body.append(dlg);
  const input = dlg.querySelector('input'), list = dlg.querySelector('ul');
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let index = null, hits = [], active = 0;
  function build() {
    index = [];
    const add = (name, what, x, z, w, more) => name && index.push({ name, key: plain(name), what, x, z, w, ...more });
    ctx.surroundings.routes?.forEach(r => add(ctx.L10(r.name), 'Running route', r.pts[0], r.pts[1], 0, { route: r }));
    const seen = new Set();
    for (const l of ctx.labels) if (!seen.has(l.L.name)) { seen.add(l.L.name); add(l.L.name, l.L.water ? 'Canal' : 'Street', l.x, l.z, l.L.tier); }
    for (const p of ctx.surroundings.places) add(p.name, null, p.x, p.z, p.kind === 'park' ? 1 : 3 + p.rank, { place: p });
    for (let g = 0; g < ctx.config.stats.buildings; g++) {
      if (ctx.attrs.getInt32(g * ctx.config.attrStride + 28, true) < 0) continue;
      const w = ctx.wikiOf(g); if (w?.label) { const b = ctx.building(g); add(ctx.tr(w, 'label'), 'Building', b.x, b.z, 1.5, { gid: g }); }
    }
  }
  function draw() {
    const q = plain(input.value.trim());
    hits = !q ? [] : index.filter(i => i.key.includes(q))
      .map(i => ({ i, s: (i.key === q ? -10 : i.key.startsWith(q) ? -4 : i.key.includes(' ' + q) ? -2 : 0) + i.w + i.key.length * 0.02 }))
      .sort((a, b) => a.s - b.s).slice(0, 8).map(h => h.i);
    active = 0;
    list.innerHTML = hits.map((h, i) => `<li role="option" id="hit${i}" aria-selected="${i === 0}"><b>${esc(h.name)}</b><span>${h.place ? ctx.surroundings.kindName(h.place.kind) : t(h.what)}</span></li>`).join('')
      || (q ? `<li class="none">${t('Nothing by that name.')}</li>` : '');
    mark();
  }
  const mark = () => { list.querySelectorAll('[role=option]').forEach((li, i) => li.setAttribute('aria-selected', i === active)); input.setAttribute('aria-activedescendant', hits.length ? `hit${active}` : ''); };
  function go(h) {
    if (!h) return;
    dlg.close();
    ctx.collapsePanelOnPhone();
    if (N.onGo?.(h)) return;
    ctx.flyTo(h.x, h.z, h.gid !== undefined ? () => ctx.pinCard(h.gid, innerWidth * 0.62, innerHeight * 0.18) : h.place ? () => ctx.openPlace(h.place) : null, h.what === 'Street' || h.what === 'Canal' ? 700 : 420);
  }
  input.addEventListener('input', draw);
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (hits.length) { active = (active + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; mark(); } }
    if (e.key === 'Enter') { e.preventDefault(); go(hits[active]); }
  });
  list.addEventListener('click', e => { const li = e.target.closest('[role=option]'); if (li) go(hits[[...list.children].indexOf(li)]); });
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  N.search = () => { build(); input.placeholder = t('Find a street, park, cafe or building'); input.value = ''; draw(); dlg.showModal(); down.clear(); };
  return N;
}
