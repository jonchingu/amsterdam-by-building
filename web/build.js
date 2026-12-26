// Shows how one building, or the houses around it, go up: floor, walls one after another, roof face by face. The motion
// is in the vertex shader (app.js) and the order of the faces in worker.js; this is the clock, the steps and the player.
// Years come from the register. The order of the faces is drawn: nobody wrote down which wall came first.
const NL = {
  'The floor': 'De vloer', 'Wall {i} of {n}': 'Muur {i} van {n}', 'Roof face {i} of {n}': 'Dakvlak {i} van {n}', 'An empty plot': 'Een lege kavel', 'Finished': 'Klaar',
  '{i} of {n} buildings': '{i} van {n} gebouwen', 'The block around it': 'Het blok eromheen', 'Built in {y}': 'Gebouwd in {y}',
  'The order of walls and roof is drawn, not recorded.': 'De volgorde van muren en dak is getekend, niet vastgelegd.',
  'Houses go up in the order of their years. Demolished ones are missing.': 'Huizen verrijzen op volgorde van hun jaar. Gesloopte ontbreken.',
  'One face back': 'Een vlak terug', 'Build the next face': 'Bouw het volgende vlak', 'One building back': 'Een gebouw terug', 'Build the next one': 'Bouw het volgende', 'How far it is built': 'Hoe ver het gebouwd is', 'Play': 'Afspelen',
};
const SUNK = 0.78;                        // how much of the neighbours' height goes while one house is built
const AROUND = 130;                       // metres: the houses that count as the block
const SPEEDS = [1, 2, 0.25, 0.5];
const ICON = d => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
const PLAY = 'M4 2.5v11l9-5.5z', PAUSE = 'M4 2.5h3v11H4zM9 2.5h3v11H9z', BACK = 'M12.5 3v10L6 8zM3.5 3h2v10h-2z', ON = 'M3.5 3v10L10 8zM10.5 3h2v10h-2z';

export function createBuilder(ctx, card) {
  const { t, esc, uniforms, meshes, attrs, config } = ctx, order = uniforms.uNear.value, bytes = order.image.data;
  const wholeCity = uniforms.uStage.value.clone();
  ctx.addText(NL);
  const el = document.createElement('section');
  el.className = 'site'; el.hidden = true;
  card.after(el);
  let site = null, speed = 1;

  // What a building is made of: how many fronts and roof faces the worker counted, and how far it reaches.
  function faces(gid, b) {
    for (const m of meshes) {
      if (Math.abs(b.x - m.position.x - config.tileSize / 2) > config.tileSize || Math.abs(b.z - m.position.z - config.tileSize / 2) > config.tileSize) continue;
      const data = m.userData.draw.uniforms.uAttr.value.image.data;
      let i = 0; const n = data.length / 8;
      while (i < n && !(Math.round(data[i * 8 + 3]) === gid && data[i * 8])) i++;
      if (i === n) continue;
      const g = m.geometry.attributes, B = g.bld.array, F = g.face.array, P = g.position.array, seen = new Set();
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let v = 0; v < B.length; v++) if (B[v] === i) {
        seen.add(F[v]);
        x0 = Math.min(x0, P[3 * v]); x1 = Math.max(x1, P[3 * v]); z0 = Math.min(z0, P[3 * v + 2]); z1 = Math.max(z1, P[3 * v + 2]);
      }
      const walls = [...seen].filter(f => f < 128).length;
      return { walls: Math.max(1, walls), roofs: Math.max(1, seen.size - walls), size: Math.hypot(x1 - x0, z1 - z0) / 10 };
    }
    return { walls: 4, roofs: 1, size: 20 };
  }
  // The houses around a point in the order of their years; those not on the map now stay out.
  function around(b) {
    const out = [], S = config.attrStride;
    for (let g = 0; g < config.stats.buildings; g++) {
      const d = Math.hypot(attrs.getFloat32(g * S + 36, true) - b.x, attrs.getFloat32(g * S + 40, true) - b.z), year = attrs.getInt16(g * S + 12, true);
      if (d < AROUND && year <= uniforms.uYear.value) out.push({ g, d, year });
    }
    return out.sort((p, q) => p.year - q.year || p.d - q.d);
  }

  function open(gid, kind) {
    ctx.stopPlay(); ctx.pinCard(-1);
    const b = ctx.building(gid), f = faces(gid, b), wiki = ctx.nameOf(gid), year = `${[1, 2, 4].includes(b.flag) ? 'c. ' : ''}${b.year}`;
    site = { gid, kind, at: 0, until: 1, playing: true, year, name: wiki };
    if (kind === 'one') {
      const { walls: w, roofs: r } = f;
      Object.assign(site, { all: [{ g: gid }], w, r, ms: Math.max(5000, Math.min(16000, (w + r + 1) * 600)),
        steps: [0, 0.1, ...Array.from({ length: w }, (_, i) => 0.1 + 0.7 * (i + 1) / w), ...Array.from({ length: r }, (_, i) => 0.8 + 0.2 * (i + 1) / r)] });
      uniforms.uSite.value.set(0, 0, 1, 1);
      uniforms.uStage.value.set(0.7, 0.7 / w, 0.2, 0.2 / r);   // strictly one after another
    } else {
      const all = around(b), n = all.length, each = Math.max(0.12, Math.min(1, 3 / n));
      const start = i => n > 1 ? i / (n - 1) * (1 - each) : 0;
      Object.assign(site, { all, start, each, ms: Math.max(8000, Math.min(26000, n * 160)), steps: [0, ...all.map((_, i) => start(i) + each)] });
      uniforms.uSite.value.set(0, 1 - each, each, 1);
    }
    site.all.forEach(({ g }, i, a) => { bytes[4 * g + 1] = 1 + Math.round(a.length > 1 ? i / (a.length - 1) * 254 : 0); });
    order.needsUpdate = true;
    // The view aims in front of the building, so it stands above the player.
    const d = Math.max(ctx.controls.minDistance, kind === 'one' ? 55 + 2.4 * Math.max(f.size, b.height) : 400) * (ctx.phone.matches ? 1.35 : 1);
    const c = ctx.camera.position, q = ctx.controls.target, h = Math.atan2(q.x - c.x, q.z - c.z), low = ctx.phone.matches ? 0.1 : 0.02;
    ctx.flyTo(b.x - Math.sin(h) * d * low, b.z - Math.cos(h) * d * low, null, d);
    document.body.classList.add('on-site'); el.hidden = false; draw(); show();
    el.querySelector('.site-go').focus({ preventScroll: true });
  }
  // Puts the city back; back() also returns to the card the player was opened from.
  function end() {
    if (!site) return;
    for (const { g } of site.all) bytes[4 * g + 1] = 0;
    order.needsUpdate = true;
    uniforms.uSite.value.set(0, 0, 1, 0); uniforms.uStage.value.copy(wholeCity);
    site = null; el.hidden = true; document.body.classList.remove('on-site');
  }
  const back = () => { const g = site.gid; end(); ctx.pinCard(g); };

  function draw() {
    const one = site.kind === 'one', button = (cls, d, label) => `<button class="step ${cls}" aria-label="${esc(t(label))}" title="${esc(t(label))}">${ICON(d)}</button>`;
    el.innerHTML = `<button class="shut" aria-label="${t('Close')}">×</button><b>${esc(one ? site.name || t('Built in {y}').replace('{y}', site.year) : t('The block around it'))}</b><output></output>
      <div class="row">${button('site-back', BACK, one ? 'One face back' : 'One building back')}${button('site-go', PLAY, 'Play')}${button('site-on', ON, one ? 'Build the next face' : 'Build the next one')}
      <input type="range" min="0" max="1000" aria-label="${t('How far it is built')}"><button class="step site-speed"></button></div>
      <small>${t(one ? 'The order of walls and roof is drawn, not recorded.' : 'Houses go up in the order of their years. Demolished ones are missing.')}</small>`;
    el.querySelector('.shut').onclick = back;
    el.querySelector('.site-go').onclick = toggle;
    el.querySelector('.site-back').onclick = () => step(-1);
    el.querySelector('.site-on').onclick = () => step(1);
    el.querySelector('.site-speed').onclick = () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; show(); };
    el.querySelector('input').oninput = e => { site.playing = false; site.at = e.target.value / 1000; show(); };
  }
  function toggle() {
    if (site.playing) site.playing = false; else { if (site.at >= 1) site.at = 0; site.playing = true; site.until = 1; }
    show();
  }
  // Forward builds one face (or house) and waits; back takes one away at once.
  function step(by) {
    if (by < 0) { site.playing = false; site.at = site.steps.findLast(s => s < site.at - 1e-4) ?? 0; }
    else { if (site.at >= 1) site.at = 0; site.until = site.steps.find(s => s > site.at + 1e-4) ?? 1; site.playing = true; }
    show();
  }
  function stage() {
    const { at, w, r, all } = site, say = (s, i, n) => t(s).replace('{i}', i).replace('{n}', n), nth = (x, n) => Math.min(n, Math.floor(x * n - 1e-4) + 1);
    if (site.kind === 'one') return at <= 0 ? t('An empty plot') : at >= 1 ? `${t('Finished')}, ${site.year}` : at <= 0.1001 ? t('The floor') : at <= 0.8001 ? say('Wall {i} of {n}', nth((at - 0.1) / 0.7, w), w) : say('Roof face {i} of {n}', nth((at - 0.8) / 0.2, r), r);
    const begun = all.filter((_, i) => site.start(i) < at || at >= 1).length;
    return begun ? `${all[begun - 1].year}: ${say('{i} of {n} buildings', begun, all.length)}` : t('An empty plot');
  }
  function show() {
    uniforms.uSite.value.x = site.at;
    el.querySelector('output').textContent = stage();
    el.querySelector('input').value = Math.round(site.at * 1000);
    const go = el.querySelector('.site-go'), label = t(site.playing ? 'Pause' : 'Play');
    if (go.title !== label) { go.title = label; go.setAttribute('aria-label', label); go.innerHTML = ICON(site.playing ? PAUSE : PLAY); }
    const s = el.querySelector('.site-speed'), x = `${{ 0.25: '¼', 0.5: '½' }[speed] || speed}×`;
    if (s.textContent !== x) { s.textContent = x; s.setAttribute('aria-label', `${t('Speed')}: ${x}`); }
  }
  ctx.frames.push((now, dt) => {
    if (!site) return;
    const w = uniforms.uSite.value, to = 1 + (site.kind === 'one' ? SUNK : 0);
    w.w = Math.abs(to - w.w) < 0.004 ? to : w.w + (to - w.w) * (1 - Math.exp(-dt * 5));
    if (!site.playing) return;
    site.at = Math.min(site.until, site.at + dt * 1000 * speed / site.ms);
    if (site.at >= site.until) site.playing = false;
    show();
  });

  card.addEventListener('click', e => { const b = e.target.closest('[data-build]'); if (b) open(ctx.pinned(), b.dataset.build); });
  ctx.onPin.push(() => end());             // another card, a quest or the bike: the site makes way
  ctx.languageChanged.push(() => { if (site) { draw(); show(); } });
  // First in line for the keys, so Space plays the site and not the city.
  addEventListener('keydown', e => {
    if (!site || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.key !== 'Escape') return;
    if (e.key === 'Escape') back();
    else if (e.code === 'Space' && e.target.tagName !== 'BUTTON') toggle();
    else if (e.key === ',') step(-1); else if (e.key === '.') step(1); else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  return { open, end, step, toggle, seek: x => { site.playing = false; site.at = x; show(); }, get state() { return site && { ...site, stage: stage() }; } };
}
