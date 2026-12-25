// Speelstad: a city you play. Get on the bike and ride; ride into a canal and the bike is a boat. Cafes, museums, parks
// and water taps stamp your card, coffee gives you a tailwind, and the running routes are races against the clock.
// The hour and the year stay yours: ride at night, or through the city as far as it was built in 1650.
import { icon } from './surroundings.js';
import { createDaylight } from './daylight.js';
import { createGround } from './ground.js';
import { createVehicle } from './vehicle.js';

const NL = {
  'Ride here': 'Fiets hier', 'Fetching the bike': 'De fiets komt eraan', 'Get off': 'Afstappen', 'Time trials': 'Tijdritten', 'Stamp card': 'Stempelkaart', 'Hour of the day': 'Uur van de dag',
  'Play': 'Spelen', 'Coffee': 'Koffie', 'Bakeries': 'Bakkers', 'Museums': 'Musea', 'Parks': 'Parken', 'Books': 'Boeken', 'Water': 'Water', 'Art': 'Kunst',
  'Stamped': 'Gestempeld', 'Tailwind!': 'Wind mee!', 'Row full': 'Rij vol', 'The card is full. You have seen the city.': 'De kaart is vol. Je hebt de stad gezien.', 'Best': 'Beste', 'Go!': 'Af!', 'Gate': 'Poort',
  'Again': 'Nog eens', 'Keep riding': 'Doorfietsen', 'Gold': 'Goud', 'Silver': 'Zilver', 'Bronze': 'Brons', 'Finished': 'Gefinisht', 'A new best.': 'Een nieuw record.', 'Ring the bell': 'Bel',
  'Arrows or WASD to ride, Shift to sprint, Space for the bell, Esc to get off': 'Pijltjes of WASD om te fietsen, Shift voor een sprint, spatie voor de bel, Esc om af te stappen',
  'Drag to ride: up is faster, sideways steers': 'Sleep om te fietsen: omhoog is sneller, opzij is sturen', 'You are in the water. Now it is a boat.': 'Je ligt in het water. Nu is het een boot.', 'Start again': 'Opnieuw beginnen',
  'Ride past a cafe, museum or park to collect its stamp.': 'Fiets langs een café, museum of park voor een stempel.',
};
const CARD = [['cafe', 'Coffee', 8], ['bakery', 'Bakeries', 4], ['museum', 'Museums', 5], ['park', 'Parks', 4], ['books', 'Books', 3], ['tap', 'Water', 3], ['art', 'Art', 3]];
const REACH = { cafe: 20, bakery: 20, museum: 30, park: 55, books: 20, tap: 10, art: 12 };
const TAILWIND = 12;                                  // seconds of it in a cup of coffee
const MEDAL = [[10.5, 'Gold', '#e8b21c'], [8.5, 'Silver', '#a9b3bd'], [0, 'Bronze', '#c07a44']];  // by average speed, m/s

export function startExperience(ctx) {
  const { THREE, camera, controls, canvas, uniforms, t, esc, surroundings: S, phone } = ctx;
  ctx.addText(NL);
  const $ = (html, parent = document.body) => { const d = document.createElement('template'); d.innerHTML = html.trim(); return parent.appendChild(d.content.firstChild); };
  const touch = matchMedia('(hover: none)').matches;
  const save = { get: k => { try { return JSON.parse(localStorage.getItem(`ams-play-${k}`)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(`ams-play-${k}`, JSON.stringify(v)); } catch {} } };

  ctx.water.material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uWater: { value: new THREE.Color(ctx.THEME.water) } }, depthTest: false, depthWrite: false,
    vertexShader: 'out vec3 vWorld; void main() { vWorld = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp float; uniform vec3 uWater, uFogColor, uSun; uniform vec2 uFog; uniform float uDay, uNow; in vec3 vWorld; out vec4 outColor; ${ctx.THEME.waterShade}
      void main() { float d = length(vWorld - cameraPosition); outColor = vec4(mix(waterShade(uWater, vWorld, d), uFogColor, smoothstep(uFog.x, uFog.y, d)), 1.0); }`,
  });
  // The ground under the city takes light and shadow too.
  const n = ctx.land.geometry.attributes.position.count, paint = new Float32Array(n * 3), c0 = new THREE.Color(ctx.THEME.land).toArray();
  for (let i = 0; i < n; i++) paint.set(c0, 3 * i);
  ctx.land.geometry.setAttribute('color', new THREE.BufferAttribute(paint, 3)); ctx.land.material = S.flatMat;

  const day = createDaylight(ctx), ground = createGround(ctx), vehicle = createVehicle(ctx);
  day.cast(vehicle.root);

  // ---------- Sound: a bicycle bell and a stamp, made on the spot ----------
  let audio = null;
  function tone(freqs, at = 0, len = 0.9, gain = 0.09, type = 'sine') {
    try {
      audio ||= new AudioContext(); const t0 = audio.currentTime + at;
      for (const f of freqs) { const o = audio.createOscillator(), g = audio.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len); o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + len); }
    } catch {}
  }
  const bell = () => { tone([2093, 2794, 5230]); tone([2093, 2794, 5230], 0.13); };

  // ---------- The yard: where you start from ----------
  const yard = $('<aside class="yard" data-solid></aside>'), opener = $('<button class="yard-open"></button>');
  const BIKE = '<svg viewBox="0 0 32 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7" cy="13" r="5.5"/><circle cx="25" cy="13" r="5.5"/><path d="M7 13l5-8h9l4 8M12 5l4 8h-9M16 13l5-8M21 5l-1-3h3.500M10 4h4"/></svg>'.replace('3.500', '3.5');
  let stamps = save.get('stamps') || [], best = save.get('best') || {}, open = !phone.matches, waitingForBike = false;
  const got = kind => stamps.filter(s => s.startsWith(kind + '|')).length;
  const cardHtml = () => CARD.map(([k, label, of]) => `<li class="${got(k) >= of ? 'full' : ''}"><b>${t(label)}</b><span>${Array.from({ length: of }, (_, i) => `<i class="${i < got(k) ? 'on' : ''}">${icon(k)}</i>`).join('')}</span></li>`).join('');
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const hourText = h => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}`;
  function drawYard() {
    opener.textContent = t('Play'); opener.setAttribute('aria-expanded', open); yard.classList.toggle('open', open);
    yard.innerHTML = `<button class="ride">${BIKE}<span>${t(waitingForBike ? 'Fetching the bike' : 'Ride here')}</span></button>
      <div class="more"><label class="hour"><span>${t('Hour of the day')}</span><output>${hourText(day.hour)}</output><input id="hour" type="range" min="5" max="24" step="0.25" value="${day.hour}"></label>
      ${S.routes ? `<h2>${t('Time trials')}</h2><ul class="trials">${S.routes.map(r => `<li><button data-r="${r.id}"><b>${esc(ctx.L10(r.name))}</b><span>${(r.metres / 1000).toFixed(1).replace('.', ctx.lang() === 'nl' ? ',' : '.')} km</span>${best[r.id] ? `<em>${clock(best[r.id])}</em>` : ''}</button></li>`).join('')}</ul>` : ''}
      <h2>${t('Stamp card')}</h2><ul class="stamps">${cardHtml()}</ul>${stamps.length ? `<button class="reset">${t('Start again')}</button>` : `<p>${t('Ride past a cafe, museum or park to collect its stamp.')}</p>`}</div>`;
    yard.querySelector('.ride').onclick = () => mount();
    yard.querySelector('#hour').oninput = e => setHour(+e.target.value);
    yard.querySelectorAll('[data-r]').forEach(b => b.onclick = () => race(S.routes.find(r => r.id === b.dataset.r)));
    yard.querySelector('.reset')?.addEventListener('click', () => { stamps = []; save.set('stamps', stamps); drawYard(); });
  }
  function setHour(h) { day.set(h); document.querySelectorAll('.hour output').forEach(o => { o.textContent = hourText(h); }); document.querySelectorAll('.hour input').forEach(i => { if (+i.value !== h) i.value = h; }); document.body.classList.toggle('night', uniforms.uDay.value < 0.5); }
  opener.onclick = () => { open = !open; drawYard(); };
  S.ready(drawYard); drawYard();
  S.show(['cafe', 'museum', 'park', 'music']);

  // ---------- Riding ----------
  const hud = $(`<div class="hud" hidden><div class="signpost" data-solid></div><p class="toast" aria-live="polite"></p>
    <div class="dash" data-solid><p class="street"></p><p class="speed"><b>0</b> km/h</p><div class="wind"><i></i></div><p class="race"></p></div>
    <ul class="stamps small"></ul>
    <div class="hud-tools"><label class="hour"><output></output><input id="hour-ride" type="range" min="5" max="24" step="0.25"></label><button class="bell"></button><button class="off"></button></div></div>`);
  const R = { x: 0, z: 0, heading: 0, speed: 0, steer: 0, boat: false };
  const keys = new Set(), stick = { on: false, x: 0, y: 0, x0: 0, y0: 0 };
  let riding = false, wind = 0, camH = 0, blend = 0, tick = 0, toastAt = 0, saved = null, told = false;
  const DRIVE = { ArrowUp: 'go', KeyW: 'go', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ShiftLeft: 'sprint', ShiftRight: 'sprint' };
  ctx.onKey = e => {
    if (!riding) { if (e.code === 'KeyB') { mount(); return true; } return false; }
    if (e.key === 'Escape') { dismount(); return true; }
    if (/^(BUTTON|A)$/.test(e.target.tagName) && (e.code === 'Space' || e.key === 'Enter')) return false;
    if (e.code === 'Space') { if (!e.repeat) bell(); return true; }
    if (DRIVE[e.code]) { keys.add(DRIVE[e.code]); return true; }
    return false;
  };
  addEventListener('keyup', e => keys.delete(DRIVE[e.code]));
  addEventListener('blur', () => { keys.clear(); stick.on = false; });
  canvas.addEventListener('pointerdown', e => { if (riding) { canvas.setPointerCapture(e.pointerId); Object.assign(stick, { on: true, x: 0, y: 0, x0: e.clientX, y0: e.clientY }); } });
  canvas.addEventListener('pointermove', e => { if (stick.on) { stick.x = Math.max(-1, Math.min(1, (e.clientX - stick.x0) / 70)); stick.y = Math.max(-1, Math.min(1, (stick.y0 - e.clientY) / 70)); } });
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, () => { stick.on = false; });
  ctx.onTap = () => riding;

  // The nearest stretch of street to a point, and the way it runs.
  function nearestStreet(x, z) {
    let bestD = 1e12, hit = null;
    for (const w of S.ways) {
      if (w.bridge || !['street', 'path', 'cycle', 'main'].includes(w.kind)) continue;
      const p = w.pts; if (Math.abs(p[0] - x) > 1500 || Math.abs(p[1] - z) > 1500) continue;
      for (let i = 2; i < p.length; i += 2) {
        const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], u = Math.max(0, Math.min(1, ((x - p[i - 2]) * dx + (z - p[i - 1]) * dz) / (dx * dx + dz * dz || 1)));
        const px = p[i - 2] + dx * u, pz = p[i - 1] + dz * u, d = (px - x) ** 2 + (pz - z) ** 2;
        if (d < bestD && !ground.isWater(px, pz)) { bestD = d; hit = { x: px, z: pz, heading: Math.atan2(dx, dz) }; }
      }
    }
    return hit;
  }
  function mount(at) {
    if (!S.complete) { waitingForBike = true; drawYard(); const wait = setInterval(() => { if (S.complete) { clearInterval(wait); waitingForBike = false; mount(at); } }, 200); return; }
    const p = at || nearestStreet(controls.target.x, controls.target.z); if (!p) return;
    if (!at) {   // of the two ways along the street, the one the view already faces
      const f = Math.atan2(controls.target.x - camera.position.x, controls.target.z - camera.position.z);
      if (Math.cos(p.heading - f) < 0) p.heading += Math.PI;
    }
    ctx.pinCard(-1); ctx.stopPlay(); ctx.collapsePanelOnPhone();
    Object.assign(R, { x: p.x, z: p.z, heading: p.heading ?? 0, speed: 0, steer: 0, boat: false });
    camH = R.heading; blend = 0; keys.clear();
    if (!riding) saved = { fov: camera.fov, near: camera.near, far: camera.far };
    riding = true; ctx.held = true; controls.enabled = false; ctx.navigator.enabled = false; ctx.viewDistance = 270;
    camera.fov = innerWidth < innerHeight ? 72 : 56; camera.near = 0.3; camera.far = 3000; camera.updateProjectionMatrix();
    vehicle.root.visible = true; day.moving = [vehicle.root]; hud.hidden = false; document.body.classList.add('riding');
    dispatchEvent(new Event('resize'));               // the year slider has a new width
    uniforms.uHover.value = -1; document.activeElement?.blur();
    S.pinHeight = 6; S.limit(14); S.show(CARD.map(c => c[0])); S.only = q => near2(q) < 320 ** 2 && !stamps.includes(id(q));
    hud.querySelector('.bell').textContent = t('Ring the bell'); hud.querySelector('.off').textContent = t('Get off'); hud.querySelector('.hour input').setAttribute('aria-label', t('Hour of the day')); setHour(day.hour);
    hud.querySelector('.small').innerHTML = cardHtml();
    toast(t(touch ? 'Drag to ride: up is faster, sideways steers' : 'Arrows or WASD to ride, Shift to sprint, Space for the bell, Esc to get off'), 5200);
  }
  function dismount() {
    if (!riding) return;
    riding = false; endRace(); ctx.held = false; controls.enabled = true; ctx.navigator.enabled = true; ctx.viewDistance = null; keys.clear(); stick.on = false;
    Object.assign(camera, saved); camera.updateProjectionMatrix();
    vehicle.root.visible = false; day.moving = []; hud.hidden = true; document.body.classList.remove('riding'); dispatchEvent(new Event('resize'));
    S.pinHeight = null; S.limit(Infinity); S.only = null; S.show(['cafe', 'museum', 'park', 'music']);
    controls.target.set(R.x, 0, R.z);
    camera.position.set(R.x - Math.sin(R.heading) * 60, 45, R.z - Math.cos(R.heading) * 60); controls.update();
    ctx.flyTo(R.x, R.z, null, 480);
    drawYard();
  }
  hud.querySelector('.bell').onclick = e => { bell(); e.target.blur(); };
  hud.querySelector('.off').onclick = dismount;
  hud.querySelector('.hour input').oninput = e => setHour(+e.target.value);
  hud.querySelector('.hour input').onchange = e => e.target.blur();
  function toast(html, ms = 2600) { const el = hud.querySelector('.toast'); el.innerHTML = html; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); toastAt = performance.now() + ms; }

  // ---------- Stamps and signs ----------
  const id = p => `${p.kind}|${p.name}|${Math.round(p.x)}|${Math.round(p.z)}`, near2 = p => (p.x - R.x) ** 2 + (p.z - R.z) ** 2;
  function look() {
    const open = CARD.filter(([k, , of]) => got(k) < of).map(c => c[0]);
    let nearest = {};
    for (const p of S.places) {
      if (!open.includes(p.kind)) continue;
      const d = near2(p); if (d > 4e6 || (nearest[p.kind] && d > nearest[p.kind].d)) continue;
      if (!stamps.includes(id(p))) nearest[p.kind] = { p, d };
    }
    nearest = Object.values(nearest).sort((a, b) => a.d - b.d);
    for (const { p, d } of nearest) if (d < REACH[p.kind] ** 2) stamp(p);
    // The signpost: the nearest coffee first, then whatever else is close.
    const rows = race.on ? [] : [...nearest.filter(q => q.p.kind === 'cafe'), ...nearest.filter(q => q.p.kind !== 'cafe')].slice(0, 3);
    hud.querySelector('.signpost').innerHTML = rows.map(({ p, d }) => sign(p.x, p.z, p.name || S.kindName(p.kind), Math.sqrt(d), icon(p.kind))).join('');
  }
  function sign(x, z, name, dist, ic) {
    const turn = -(Math.atan2(x - R.x, z - R.z) - camH) * 180 / Math.PI;
    return `<div class="sign"><svg viewBox="0 0 20 20" style="transform:rotate(${turn.toFixed(0)}deg)" aria-hidden="true"><path d="M10 2l6 7h-4v9H8V9H4z" fill="currentColor"/></svg>${ic}<b>${esc(name)}</b><span>${dist < 1000 ? Math.round(dist / 10) * 10 + ' m' : (dist / 1000).toFixed(1) + ' km'}</span></div>`;
  }
  function stamp(p) {
    const [, label, of] = CARD.find(c => c[0] === p.kind);
    stamps.push(id(p)); save.set('stamps', stamps); tone([880, 1318], 0, 0.35, 0.08, 'triangle'); tone([1760], 0.09, 0.4, 0.07, 'triangle');
    let more = '';
    if (p.kind === 'cafe') { wind = TAILWIND; more = t('Tailwind!'); }
    if (got(p.kind) === of) more = `${t('Row full')}: ${t(label)}`;
    if (CARD.every(([k, , o]) => got(k) >= o)) more = t('The card is full. You have seen the city.');
    toast(`<span class="ink">${icon(p.kind)}</span><span><b>${esc(p.name || S.kindName(p.kind))}</b>${t('Stamped')}. ${more}</span>`, 3200);
    hud.querySelector('.small').innerHTML = cardHtml(); S.refreshPlaces();
  }

  // ---------- Time trials ----------
  const gates = new THREE.Group(); ctx.scene.add(gates);
  const gate = color => {
    const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 5.4, 8), m); p.position.set(3.6 * s, 2.7, 0); g.add(p); }
    const top = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.9, 0.25), m); top.position.y = 5.3; g.add(top); return g;
  };
  gates.add(gate('#d8202a'), gate('#ffffff'));
  gates.visible = false;
  function race(r) {
    if (!S.complete) { mount(); return; }
    const L = S.along(r, 0).length, count = Math.max(4, Math.round(L / 240));
    race.on = { r, L, at: 1, t: 0, gates: Array.from({ length: count + 1 }, (_, i) => S.along(r, L * i / count)) };
    S.showRoute(r); const p = race.on.gates[0];
    mount({ x: p.x, z: p.z, heading: Math.atan2(p.dx, p.dz) });
    hud.querySelector('.done')?.remove(); setGates();
    toast(`<span><b>${esc(ctx.L10(r.name))}</b>${(L / 1000).toFixed(1)} km. ${t('Go!')}</span>`, 3400);
  }
  function setGates() {
    const q = race.on; gates.visible = true;
    [q.gates[q.at], q.gates[q.at + 1]].forEach((g, i) => { const m = gates.children[i]; m.visible = !!g; if (g) { m.position.set(g.x, 0, g.z); m.rotation.y = Math.atan2(g.dx, g.dz); } });
  }
  function endRace() { race.on = null; gates.visible = false; S.showRoute(null); hud.querySelector('.race').textContent = ''; hud.querySelector('.done')?.remove(); }
  function finish() {
    const { r, t: time, L } = race.on, medal = MEDAL.find(m => L / time >= m[0]), record = !best[r.id] || time < best[r.id];
    if (record) { best[r.id] = time; save.set('best', best); }
    [523, 659, 784, 1046].forEach((f, i) => tone([f], i * 0.12, 0.5, 0.08, 'triangle'));
    endRace();
    const d = $(`<div class="done" data-solid><i style="background:${medal[2]}"></i><h2>${t(medal[1])}</h2><p>${esc(ctx.L10(r.name))}</p><p class="time">${clock(time)}</p><p>${record ? t('A new best.') : `${t('Best')}: ${clock(best[r.id])}`}</p><button class="again">${t('Again')}</button><button class="on">${t('Keep riding')}</button></div>`, hud);
    d.querySelector('.again').onclick = () => race(r); d.querySelector('.on').onclick = () => d.remove();
  }

  // ---------- Every frame ----------
  const focus = new THREE.Vector3(), want = new THREE.Vector3(), aim = new THREE.Vector3(), gaze = new THREE.Vector3();
  const isDown = k => keys.has(k) ? 1 : 0;
  function ride(now, dt) {
    const go = Math.max(-1, Math.min(1, isDown('go') - isDown('brake') + (stick.on ? stick.y : 0))), turn = Math.max(-1, Math.min(1, isDown('right') - isDown('left') + (stick.on ? stick.x : 0)));
    wind = Math.max(0, wind - dt);
    const sprint = isDown('sprint') || (stick.on && stick.y > 0.92), top = (R.boat ? 9 : 10) * (sprint ? 1.5 : 1) * (wind ? 1.45 : 1);
    const aimV = go > 0 ? top * go : go < 0 ? (R.speed > 0.5 ? 0 : 3 * go) : 0;
    R.speed += (aimV - R.speed) * (1 - Math.exp(-dt * (go < 0 && R.speed > 0 ? 4 : go ? 1.5 : 0.7)));
    R.steer += (turn - R.steer) * (1 - Math.exp(-dt * 8));
    R.heading -= R.steer * dt * (R.boat ? 1.35 : 2.1) * Math.min(1, Math.abs(R.speed) / 3) * Math.sign(R.speed || 1) * (1 - Math.min(0.45, Math.abs(R.speed) / 40));
    // Short steps, so that a wall is never jumped.
    const steps = Math.max(1, Math.ceil(Math.abs(R.speed) * dt / 0.4)), r = R.boat ? 1.2 : 0.7;
    for (let i = 0; i < steps; i++) {
      R.x += Math.sin(R.heading) * R.speed * dt / steps; R.z += Math.cos(R.heading) * R.speed * dt / steps;
      if (ground.pushOut(R, r)) R.speed *= Math.pow(0.25, dt / steps * 4);
    }
    const wet = ground.isWater(R.x, R.z);
    if (!R.boat && wet && !ground.isBridge(R.x, R.z)) { R.boat = true; vehicle.launch(R.x, R.z); tone([190, 120], 0, 0.5, 0.12, 'triangle'); if (!told) { told = true; toast(t('You are in the water. Now it is a boat.'), 3400); } }
    else if (R.boat && !wet) { R.boat = false; vehicle.land(); }
    vehicle.update(R, dt, now);

    // The camera trails behind and comes closer when a wall is in its way.
    camH += Math.atan2(Math.sin(R.heading - camH), Math.cos(R.heading - camH)) * (1 - Math.exp(-dt * 3.2));
    const back = 8.5 + Math.abs(R.speed) * 0.12, free = Math.max(0.28, ground.clear(R.x, R.z, R.x - Math.sin(camH) * back, R.z - Math.cos(camH) * back) * 0.9);
    want.set(R.x - Math.sin(camH) * back * free, 1.9 + back * free * 0.23, R.z - Math.cos(camH) * back * free);
    aim.set(R.x + Math.sin(camH) * 5, 1.7, R.z + Math.cos(camH) * 5);
    if (blend === 0) gaze.copy(controls.target);
    blend = Math.min(1, blend + dt / 1.3);
    const k = blend < 1 ? 1 - Math.exp(-dt * (2 + 10 * blend * blend)) : 1 - Math.exp(-dt * 12);
    camera.position.lerp(want, k); gaze.lerp(aim, k); camera.lookAt(gaze);
    controls.target.set(R.x, 0, R.z);

    if (race.on) {
      const q = race.on; if (q.t || Math.abs(R.speed) > 0.5) q.t += dt;
      const g = q.gates[q.at];
      if ((g.x - R.x) ** 2 + (g.z - R.z) ** 2 < 100) { q.at++; tone([660 + 30 * q.at], 0, 0.25, 0.07, 'triangle'); if (q.at >= q.gates.length) { finish(); return; } setGates(); }
    }
    if (tick++ % 8 === 0) {
      look();
      hud.querySelector('.speed b').textContent = Math.round(Math.abs(R.speed) * 3.6);
      hud.querySelector('.wind i').style.width = `${wind / TAILWIND * 100}%`;
      const q = race.on;
      if (q) { hud.querySelector('.race').innerHTML = `<b>${clock(q.t)}</b> ${t('Gate')} ${q.at} / ${q.gates.length - 1}`; const g = q.gates[q.at]; hud.querySelector('.signpost').innerHTML = sign(g.x, g.z, `${t('Gate')} ${q.at}`, Math.hypot(g.x - R.x, g.z - R.z), ''); }
      const s = streetAt(R.x, R.z); if (s) hud.querySelector('.street').textContent = s;
    }
    if (toastAt && now > toastAt) { hud.querySelector('.toast').classList.remove('in'); toastAt = 0; }
  }
  function streetAt(x, z) {
    let bestD = 28, name = '';
    for (const l of ctx.labels) {
      const dx = x - l.x, dz = z - l.z; if (Math.abs(dx) > 260 || Math.abs(dz) > 260) continue;
      const a = l.ang * Math.PI / 180, along = Math.abs(dx * Math.cos(a) + dz * Math.sin(a)), off = Math.abs(-dx * Math.sin(a) + dz * Math.cos(a));
      if (along < l.len / 2 + 25 && off < bestD) { bestD = off; name = l.L.name; }
    }
    return name;
  }

  ctx.frames.push((now, dt) => {
    if (riding) ride(now, dt);
    focus.copy(controls.target);
    const dist = riding ? 130 : camera.position.distanceTo(controls.target);
    if (riding) { focus.x += Math.sin(camH) * 70; focus.z += Math.cos(camH) * 70; }
    day.update(focus, dist);
  });
  addEventListener('resize', () => { if (riding) { camera.fov = innerWidth < innerHeight ? 72 : 56; camera.updateProjectionMatrix(); } });
  ctx.navigator.onGo = h => { if (riding) { const p = nearestStreet(h.x, h.z); if (p) mount(p); return true; } if (h.route) { race(h.route); return true; } return false; };
  S.onPlace = p => { if (!riding) { ctx.pinCard(-1); ctx.flyTo(p.x, p.z, () => ctx.openPlace(p), 260); } };
  ctx.languageChanged.push(() => { if (riding) mount(R); drawYard(); });
  new MutationObserver(() => { if (document.body.classList.contains('questing') && riding) dismount(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.__play = { R, mount, dismount, race, day, ground, stamps: () => stamps, setHour };
}
