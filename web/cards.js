// Where a card stands. Nothing on this map follows the pointer: a hover fills one small preview in a fixed spot above
// the timeline, a click opens the full card in its dock at the side, and on a phone that card is a sheet from the
// bottom edge which opens small and is pulled up for the rest. What a building's card says is in app.js.
import { icon } from './surroundings.js';

const NL = { 'Show more': 'Meer tonen', 'Show less': 'Minder tonen', 'monument': 'monument', 'Click for more': 'Klik voor meer', 'and {n} more': 'en nog {n}', 'energy label': 'energielabel' };

export function createCards(ctx, card) {
  const { t, esc, phone } = ctx, S = ctx.surroundings;
  ctx.addText(NL);

  // ---------- The preview ----------
  const peek = document.createElement('aside');
  peek.className = 'peek'; peek.hidden = true;
  card.before(peek);
  let shown = null, timer = 0;
  // Three lines and a picture, always the same size, so what arrives late never moves what is being read.
  function fill(pic, title, line, more) {
    peek.innerHTML = `<div class="pic">${pic}</div><div class="say"><b>${title}</b><span>${line}</span><p>${more}</p></div>`;
    peek.hidden = false;
  }
  function none() { clearTimeout(timer); shown = null; peek.hidden = true; }
  function building(gid, { label, picture }) {
    if (shown === gid) return;
    clearTimeout(timer); shown = gid;
    const b = ctx.building(gid), p = ctx.periodOf(b.year), year = `${[1, 2, 4].includes(b.flag) ? 'c. ' : ''}${b.year}`;
    const facts = [label && year, esc(t(p.label)), `${b.height.toFixed(1)} m`, b.energy && `${t('energy label')} ${esc(ctx.config.energy.labels[b.energy - 1])}`, b.mon && t('monument')].filter(Boolean);
    fill('', label ? esc(label) : year, `<i style="background:${p.color}"></i>${facts.join(', ')}`, t('Click for more'));
    // The picture and the places wait until the pointer rests on one building.
    timer = setTimeout(() => {
      const img = new Image(); img.alt = '';
      img.onload = () => { if (shown === gid) peek.querySelector('.pic').replaceChildren(img); };
      img.src = picture;
      const inside = ctx.nearby.inside(gid);
      if (inside.length) peek.querySelector('p').innerHTML = `${inside.slice(0, 2).map(q => `${icon(q.kind)}${esc(q.name || S.kindName(q.kind))}`).join(' ')}${inside.length > 2 ? ` ${t('and {n} more').replace('{n}', inside.length - 2)}` : ''}`;
    }, 300);
  }
  function place(p) {
    clearTimeout(timer); shown = p;
    const [where, ...rest] = ctx.nearby.facts(p, false), at = p.info?.a;
    fill(icon(p.kind), esc(p.name || S.kindName(p.kind)), [p.name && S.kindName(p.kind), at && where].filter(Boolean).join(', ') || '&nbsp;', (at ? rest : [where, ...rest]).filter(Boolean).join('. ') || t('Click for more'));
  }
  S.onHover = p => { if (p && !phone.matches && !ctx.held && !ctx.cardsLocked()) place(p); else if (shown === null || typeof shown === 'object') none(); };

  // ---------- The sheet ----------
  const ORDER = ['small', 'half', 'full'];
  const heightOf = s => s === 'full' ? innerHeight * 0.86 : s === 'half' ? innerHeight * 0.46 : Math.min(innerHeight * 0.4, 236);
  const size = s => {
    card.dataset.size = s;
    if (s !== 'full') card.scrollTop = 0;
    const g = card.querySelector('.grab'); if (!g) return;
    g.setAttribute('aria-expanded', s !== 'small'); g.setAttribute('aria-label', t(s === 'full' ? 'Show less' : 'Show more'));
  };
  let drag = null, dragged = false;
  card.addEventListener('pointerdown', e => {
    dragged = false;
    // Pulled small, the whole sheet is the handle; pulled up, its content scrolls and only the top bar and the heading are.
    if (!phone.matches || !e.isPrimary || (card.dataset.size !== 'small' && !e.target.closest('.card-bar, .card-head'))) return;
    drag = { id: e.pointerId, y: e.clientY, h: card.offsetHeight, last: e.clientY, at: e.timeStamp, v: 0 };
  });
  card.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    if (!dragged && Math.abs(e.clientY - drag.y) < 6) return;
    if (!dragged) { dragged = true; card.setPointerCapture(e.pointerId); card.classList.add('dragging'); }
    drag.v = (e.clientY - drag.last) / Math.max(1, e.timeStamp - drag.at); drag.last = e.clientY; drag.at = e.timeStamp;
    card.style.height = `${Math.max(0, Math.min(heightOf('full'), drag.h + drag.y - e.clientY))}px`;
  });
  const drop = e => {
    if (drag?.id !== e.pointerId) return;
    const h = card.offsetHeight, v = drag.v, pulled = drag.last - drag.y; drag = null;
    if (!dragged) return;
    card.classList.remove('dragging'); card.style.height = '';
    if (e.type === 'pointercancel') return size(card.dataset.size);
    // A flick goes on for a moment; the sheet settles at the size nearest to where it would have stopped.
    const end = h - v * 160;
    if (card.classList.contains('of-place')) { if (pulled > 40 || v > 0.5) ctx.pinCard(-1); return; }
    if (end < heightOf('small') * 0.6) return ctx.pinCard(-1);
    size(ORDER.reduce((a, s) => Math.abs(heightOf(s) - end) < Math.abs(heightOf(a) - end) ? s : a));
  };
  card.addEventListener('pointerup', drop);
  card.addEventListener('pointercancel', drop);
  card.addEventListener('click', e => { if (dragged) { dragged = false; e.stopPropagation(); e.preventDefault(); } }, true);

  function open(html, { place: isPlace = false, keep = false } = {}) {
    none();
    card.innerHTML = `<div class="card-bar"><button class="grab"></button><button class="card-close" aria-label="${t('Close')}">×</button></div>${html}`;
    card.classList.toggle('of-place', isPlace);
    card.hidden = false; document.body.classList.add('with-card');
    size(keep ? card.dataset.size || 'small' : 'small');
    if (!keep) card.scrollTop = 0;
    card.querySelector('.card-close').onclick = () => ctx.pinCard(-1);
    card.querySelector('.grab').onclick = () => size(card.dataset.size === 'full' ? 'small' : 'full');
  }
  function close() { none(); card.hidden = true; document.body.classList.remove('with-card'); }
  // A place that stands in no building (a park, a tram stop, a tap) has a card of its own.
  const placeHtml = p => `<header class="card-head"><h3>${icon(p.kind)}${esc(p.name || S.kindName(p.kind))}</h3>${p.name ? `<span class="period">${esc(S.kindName(p.kind))}</span>` : ''}</header>
    ${ctx.nearby.facts(p).length ? `<section><p class="extract">${ctx.nearby.facts(p).join('. ')}</p></section>` : ''}`;

  // On a phone the sheet may lie over the building that was tapped: then the map moves up by as much.
  const v = new ctx.THREE.Vector3();
  function clear(x, z) {
    if (!phone.matches) return;
    v.set(x, 0, z).project(ctx.camera);
    const y = (1 - v.y) / 2 * innerHeight, top = innerHeight - (card.classList.contains('of-place') ? card.offsetHeight : heightOf(card.dataset.size));
    if (y < top - 30) return;
    const c = ctx.camera.position, q = ctx.controls.target, d = c.distanceTo(q), h = Math.atan2(q.x - c.x, q.z - c.z);
    ctx.flyTo(x - Math.sin(h) * d * 0.12, z - Math.cos(h) * d * 0.12, null, d);
  }
  return { building, place, none, open, close, size, clear, placeHtml };
}
