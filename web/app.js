import * as THREE from './vendor/three.module.js';
import { MapControls } from './vendor/MapControls.js';
import { THEME } from './theme.js';
import { createCards } from './cards.js';
import { createBuilder } from './build.js';
import { createNearby } from './nearby.js';
import { createSurroundings } from './surroundings.js';
import { createNavigator } from './navigate.js';
import { startExperience } from './experience.js';

// Colours are authored in sRGB and drawn as they are.
THREE.ColorManagement.enabled = false;

const { sky: SKY, land: LAND, water: WATER, maquette: MAQUETTE, groups: GROUP_COLORS } = THEME;
const MAX_GROUPS = GROUP_COLORS.length;
const ATTR_W = 256;
const WORKERS = Math.min(4, navigator.hardwareConcurrency || 2);
const MODE = { period: 0, floors: 1, energy: 2, layers: 3 };
// Energy labels G … A+++++ (index 1–12; 0 = no label), from red through yellow to deep green.
const ENERGY_COLORS = ['#efeee9', '#c1272d', '#e4572e', '#f08a24', '#f6c445', '#c9d64a', '#8cc152', '#4caf50',
  '#2e9a49', '#1d8040', '#126b35', '#0b5a2c', '#064a24'];

const [config, layers, attrBuf] = await Promise.all([
  fetch('data/amsterdam.json').then(r => r.json()),
  fetch('data/layers.json').then(r => r.json()),
  fetch('data/attrs.bin').then(r => r.arrayBuffer()),
]);
const attrs = new DataView(attrBuf);

// ---------- Language ----------
// English and Dutch. Data carries `<field>_nl` next to each English text; the interface strings are below.
const NL_UI = {
  'steps': 'stappen',
  'Stand-in data: construction years and energy labels are invented.': 'Proefgegevens: bouwjaren en energielabels zijn verzonnen.',
  'Best': 'Beste',
  'Your points': 'Je punten',
  'pts': 'pnt',
  'Find buildings from riddles and old photos, point to them on the map, guess their age with the colours switched off. Up to 100 points an answer; hints cost points.': 'Vind gebouwen aan de hand van raadsels en oude foto’s, wijs ze aan op de kaart, raad hun leeftijd met de kleuren uit. Tot 100 punten per antwoord; hints kosten punten.',
  'Score to beat': 'Te verslaan',
  'A photo of the building': 'Een foto van het gebouw',
  'Tap the map where you think it stands.': 'Tik op de kaart waar je denkt dat het staat.',
  'Spot on.': 'Precies raak.',
  'off': 'ernaast',
  'Shown, not found: no points.': 'Getoond, niet gevonden: geen punten.',
  'Challenge a friend': 'Daag iemand uit',
  'Link copied': 'Link gekopieerd',
  'You beat your friend': 'Je wint',
  'A draw with your friend': 'Gelijkspel',
  'Your friend wins this time': 'Deze keer wint de ander',
  'Quests': 'Speurtochten',
  'Easy': 'Makkelijk',
  'Medium': 'Gemiddeld',
  'Hard': 'Moeilijk',
  'Start': 'Begin',
  'Continue': 'Verder',
  'Play again': 'Opnieuw',
  
  'Find buildings from riddles and old photos, guess their age with the colours switched off. Every answer is worth three crosses; hints and wrong answers cost one.': 'Vind gebouwen aan de hand van raadsels en oude foto’s, raad hun leeftijd met de kleuren uit. Elk antwoord is drie kruisjes waard; hints en foute antwoorden kosten er een.',
  'Your crosses': 'Je kruisjes',
  'Look inside the red circle.': 'Kijk binnen de rode cirkel.',
  'Find it on the map and click it.': 'Zoek het op de kaart en klik erop.',
  'Hint': 'Hint',
  'Colour by floors': 'Kleur naar verdiepingen',
  'Colour by period': 'Kleur naar periode',
  'Show me': 'Laat zien',
  'Your guess': 'Jouw gok',
  'Guess': 'Raad',
  'A photo of the building to find': 'Een foto van het gebouw dat je zoekt',
  'Built': 'Gebouwd',
  'Exactly right.': 'Precies goed.',
  'year off': 'jaar ernaast',
  'years off': 'jaar ernaast',
  'Shown, not found: no crosses.': 'Getoond, niet gevonden: geen kruisjes.',
  'Full marks.': 'Alle kruisjes.',
  'See the result': 'Bekijk het resultaat',
  'Next': 'Volgende',
  'Open its card': 'Open de kaart van het gebouw',
  'Not that one.': 'Die niet.',
  'A true Amsterdammer.': 'Een echte Amsterdammer.',
  'You know your way around.': 'Je weet de weg.',
  'A good walk.': 'Een mooie wandeling.',
  'Time for a walk through town.': 'Tijd voor een wandeling door de stad.',
  'Copy result': 'Kopieer resultaat',
  'Copied': 'Gekopieerd',
  'More quests': 'Meer speurtochten',
  'Not this one, but right next to it.': 'Deze niet, maar het staat ernaast.',
  'Not this one. Very warm.': 'Deze niet. Heel warm.',
  'Not this one. A few streets away.': 'Deze niet. Een paar straten verderop.',
  'Not this one. Far off.': 'Deze niet. Ver weg.',
  'Warmer than before.': 'Warmer dan net.',
  'Colder than before.': 'Kouder dan net.',
  'Every building standing today, by age and historical context.': 'Elk gebouw dat er nu staat, naar leeftijd en historische context.',
  'About': 'Over', 'Did you know': 'Wist je dat', 'Today': 'Nu', 'Earlier': 'Eerder', 'Later': 'Later', 'This photo did not load.': 'Deze foto laadde niet.', 'Open it in the archive': 'Open hem in het archief', 'Add a layer on GitHub': 'Voeg een laag toe op GitHub',
  'Wikidata records this building as their residence.': 'Volgens Wikidata woonde deze persoon hier.',
  'Wikidata records this building as their place of work.': 'Volgens Wikidata werkte deze persoon hier.',
  'Wikidata records this building as their birthplace.': 'Volgens Wikidata werd deze persoon hier geboren.',
  'Wikidata records this building as the place where they died.': 'Volgens Wikidata overleed deze persoon hier.',
  'Period': 'Periode', 'Context layers': 'Contextlagen', 'Floors': 'Verdiepingen', 'Energy': 'Energie',
  'buildings': 'gebouwen', 'Building the city': 'De stad wordt gebouwd',
  'Drag to turn. Right-drag or Shift-drag to move. Scroll to zoom. Press / to search.': 'Sleep om te draaien. Rechts slepen of Shift-slepen om te verschuiven. Scroll om te zoomen. Druk op / om te zoeken.',
  'Show legend': 'Legenda tonen', 'Hide legend': 'Legenda verbergen',
  'Built in': 'Gebouwd in', 'Click a period to see it alone. Paler buildings have an approximate year.': 'Klik op een periode om alleen die te zien. Lichtere gebouwen hebben een geschat bouwjaar.',
  'Storeys': 'Verdiepingen', 'Energy label': 'Energielabel',
  'RVO energy labels, via Atlas Leefomgeving': 'Energielabels van RVO, via Atlas Leefomgeving',
  'All context layers': 'Alle contextlagen', 'Find a person': 'Zoek een persoon', 'Buildings and their stories': 'Gebouwen en hun verhalen',
  'Height': 'Hoogte', 'from the 3D BAG model': 'uit het 3D BAG-model', 'height ÷ 3.2 m': 'hoogte ÷ 3,2 m',
  'Architect': 'Architect', 'Architects': 'Architecten', 'Style': 'Stijl', 'National monument': 'Rijksmonument',
  'In layers': 'In lagen', 'Dating': 'Datering', 'Read more': 'Meer lezen', 'From the street': 'Vanaf de straat',
  'Lived or worked here': 'Woonde of werkte hier', 'Source': 'Bron', 'Photo': 'Foto', 'Street view': 'Straatbeeld',
  'Wikipedia': 'Wikipedia', 'Dutch Wikipedia': 'Nederlandstalige Wikipedia', 'Monument register': 'Monumentenregister',
  'BAG register': 'BAG-register', 'BAG gives': 'De BAG geeft',
  
  'Play the city\'s growth': 'Speel de groei van de stad af', 'Pause': 'Pauze', 'Close': 'Sluiten', 'Back one period': 'Een periode terug', 'Build the next period': 'Bouw de volgende periode', 'Speed': 'Snelheid',
  'Build it face by face': 'Bouw het vlak voor vlak', 'Build the block': 'Bouw het blok',
  'The register gives a round year here, more often than neighbouring years predict. Read it as “around then”.': 'Het register geeft hier een rond jaartal, vaker dan de omliggende jaren doen verwachten. Lees het als ‘rond die tijd’.',
  'The register has no real year (placeholder 1005, or one of the surplus 1905s of the old centre). Estimated from the nearest dated buildings.': 'Het register heeft geen echt jaartal (de plaatshouder 1005, of een van de overtollige 1905’s in het oude centrum). Geschat uit de dichtstbijzijnde gedateerde gebouwen.',
  'Year from the register of national monuments, which dates the building earlier than BAG does.': 'Jaartal uit het rijksmonumentenregister, dat het gebouw eerder dateert dan de BAG.',
  'Dated by the register of national monuments to a century or part of one; the map spreads it across that span.': 'Door het rijksmonumentenregister gedateerd op een eeuw of een deel daarvan; de kaart spreidt het over die periode.',
  'Year from Wikidata, which dates the building earlier than BAG does; the register of national monuments gives no date.': 'Jaartal uit Wikidata, dat het gebouw eerder dateert dan de BAG; het rijksmonumentenregister geeft geen datering.',
  'Before 1600': 'Vóór 1600', '1600–1665 Canal ring': '1600–1665 Grachtengordel', '1870–1913 Nineteenth-century belt': '1870–1913 Negentiende-eeuwse gordel',
  '1914–1940 Amsterdam School': '1914–1940 Amsterdamse School', '1941–1964 Garden cities': '1941–1964 Tuinsteden', '1965–1984 Bijlmer era': '1965–1984 Bijlmertijd',
  '1985–1999 Eastern docks': '1985–1999 Oostelijk Havengebied', '2000– IJburg, Zuidas, Noord': '2000– IJburg, Zuidas, Noord',
};
let LANG = (() => {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'nl' || q === 'en') return q;
  try { const s = localStorage.getItem('lang'); if (s === 'nl' || s === 'en') return s; } catch {}
  return navigator.language?.startsWith('nl') ? 'nl' : 'en';
})();
const t = s => (LANG === 'nl' && NL_UI[s]) || s;
const tr = (o, k) => (LANG === 'nl' && o?.[k + '_nl']) || o?.[k];
const fmtLocale = () => LANG === 'nl' ? 'nl-NL' : 'en';
const periods = config.periods;
THEME.periods?.forEach((c, i) => { periods[i].color = c; });

// ---------- Scene ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(SKY);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 5, 60000);
const controls = new MapControls(camera, canvas);
controls.enableDamping = true;
// Left drag turns and tilts the city; right drag, or Shift with the left, moves it.
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
controls.rotateSpeed = 0.6;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 60;
controls.maxDistance = 30000;

function goHome() {
  const h = config.home, az = THREE.MathUtils.degToRad(h.azimuth), el = THREE.MathUtils.degToRad(h.elevation);
  const d = h.span * 0.9;
  controls.target.set(h.x, 0, h.z);
  camera.position.set(h.x + d * Math.cos(el) * Math.sin(az), d * Math.sin(el), h.z + d * Math.cos(el) * Math.cos(az));
  controls.update();
}
goHome();

// Land and water: flat polygons in the local frame (see pipeline/s04_water.py).
async function loadPolygons(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  const [nPoly, nRing, nVert] = new Uint32Array(buf, 0, 3);
  const ringStart = new Uint32Array(buf, 12, nPoly + 1);
  const vertStart = new Uint32Array(buf, 12 + 4 * (nPoly + 1), nRing + 1);
  const xz = new Float32Array(buf, 12 + 4 * (nPoly + 1) + 4 * (nRing + 1), 2 * nVert);
  const ring = r => {
    const pts = [];
    for (let v = vertStart[r]; v < vertStart[r + 1]; v++) pts.push(new THREE.Vector2(xz[2 * v], -xz[2 * v + 1]));
    return pts;
  };
  const shapes = [];
  for (let p = 0; p < nPoly; p++) {
    const shape = new THREE.Shape(ring(ringStart[p]));
    for (let r = ringStart[p] + 1; r < ringStart[p + 1]; r++) shape.holes.push(new THREE.Path(ring(r)));
    shapes.push(shape);
  }
  const g = new THREE.ShapeGeometry(shapes);
  g.rotateX(-Math.PI / 2);
  return g;
}
const flat = new THREE.Group();
scene.add(flat);
const [landGeo, waterGeo] = await Promise.all([loadPolygons('data/land.bin'), loadPolygons('data/water.bin')]);
// Everything flat is painted in order, without depth: the camera never goes below ground, and from ten kilometres up
// the depth buffer cannot tell a lawn from the path across it. Buildings are drawn after and cover what they stand on.
const land = new THREE.Mesh(landGeo, new THREE.MeshBasicMaterial({ color: LAND, depthTest: false, depthWrite: false }));
const water = new THREE.Mesh(waterGeo, new THREE.MeshBasicMaterial({ color: WATER, depthTest: false, depthWrite: false }));
land.renderOrder = -10;
water.renderOrder = -9;
flat.add(land, water);

// ---------- Street and canal names ----------
// Flat on the ground, turned along the street (pipeline/s07_labels.py). Textures are drawn on first use.
const labelData = await fetch('data/labels.json').then(r => r.json());
const labelGroup = new THREE.Group();
scene.add(labelGroup);
const labelTex = new Map();
const LABEL_PX = 64;
function textureFor(L) {
  let t = labelTex.get(L.name + L.water);
  if (t) return t;
  const c = document.createElement('canvas'), ctx = c.getContext('2d');
  const font = `${L.water ? 'italic 500' : '500'} ${LABEL_PX * 0.62}px ${THEME.font}`;
  ctx.font = font;
  c.width = Math.ceil(ctx.measureText(L.name).width + LABEL_PX * 0.4);
  c.height = LABEL_PX;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = LABEL_PX * 0.12;
  ctx.strokeStyle = L.water ? THEME.label.waterHalo : THEME.label.halo;
  ctx.fillStyle = L.water ? THEME.label.water : THEME.label.ink;
  ctx.strokeText(L.name, LABEL_PX * 0.2, LABEL_PX / 2);
  ctx.fillText(L.name, LABEL_PX * 0.2, LABEL_PX / 2);
  t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  t.userData = { aspect: c.width / c.height };
  labelTex.set(L.name + L.water, t);
  return t;
}
const labelPlane = new THREE.PlaneGeometry(1, 1);
const labels = labelData.flatMap(L => L.pts.map(([x, z, ang, len, wid]) => ({ L, x, z, ang, len, wid: wid || 20, mesh: null })))
  .sort((a, b) => a.L.tier - b.L.tier || b.len - a.len);
function updateLabels(dist) {
  if (!document.fonts.check(`500 16px ${THEME.font}`)) return;
  // Label height in metres, roughly constant on screen; the canals and main streets read larger.
  const h1 = THREE.MathUtils.clamp(dist * 0.014, 4, 44), h2 = THREE.MathUtils.clamp(dist * 0.01, 3, 15);
  // Names appear only when the camera comes close: canals and main streets first, the rest closer still.
  const near = dist * 1.2, far = dist * 2;
  // Greedy collision: canals and main streets first, then the longest stretches; a label is dropped
  // when an accepted one already sits within a few label heights of it.
  const taken = new Map(), C = h1 * 5; // one grid, cells as wide as the largest separation
  const cellOf = (x, z) => `${Math.floor(x / C)},${Math.floor(z / C)}`;
  const clear = (l, sep) => {
    const cx = Math.floor(l.x / C), cz = Math.floor(l.z / C);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const q of taken.get(`${cx + i},${cz + j}`) || []) if ((q.x - l.x) ** 2 + (q.z - l.z) ** 2 < sep * sep) return false;
    }
    return true;
  };
  for (const l of labels) {
    const d = Math.hypot(l.x - camera.position.x, l.z - camera.position.z);
    let show = d < (l.L.tier === 1 ? far : near) && dist < (l.L.tier === 1 ? 3200 : 1300);
    const sep = (l.L.tier === 1 ? h1 : h2) * 5;
    if (show && !clear(l, sep)) show = false;
    if (show) {
      const key = cellOf(l.x, l.z);
      if (!taken.has(key)) taken.set(key, []);
      taken.get(key).push(l);
    }
    if (show && !l.mesh) {
      const tex = textureFor(l.L);
      l.mesh = new THREE.Mesh(labelPlane, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      // Turn about the vertical first, then lay the plane flat.
      l.mesh.rotation.set(-Math.PI / 2, THREE.MathUtils.degToRad(-l.ang), 0, "YXZ"); // ang is measured towards +z, Y turns towards -z
      l.mesh.position.set(l.x, l.L.water ? 0.4 : 0.6, l.z);
      l.mesh.renderOrder = 2;
      labelGroup.add(l.mesh);
    }
    if (l.mesh) {
      // Never taller than the street or canal is wide, so a name stays off the buildings.
      const h = Math.min(l.L.tier === 1 ? h1 : h2, l.wid * 0.55);
      const w = h * l.mesh.material.map.userData.aspect;
      // A name much longer than its stretch of street would spill over the buildings.
      if (show && (w > l.len * 1.1 || h < 2.5)) show = false;
      l.mesh.visible = show;
      if (show) l.mesh.scale.set(w, h, 1);
    }
  }
}

// ---------- Shared uniforms ----------
// The film's pace, which the shader and the timeline share: SLOW_FROM of it goes to the years from T0 to PIVOT.
const T0 = Math.floor(config.yearMin / 50) * 50, PIVOT = 1850, SLOW_FROM = 0.35;
const col = c => new THREE.Color(c);
const uniforms = {
  uYear: { value: config.yearMax },
  uYearFrom: { value: config.yearMin - 1 },
  uMode: { value: MODE.period },
  uPalette: { value: periods.map(p => col(p.color)) },
  uMask: { value: periods.map(() => 1) },
  uNow: { value: 0 },                              // seconds, for tiles dropping in as they load
  // Building up (see the vertex shader). uFilm: where the film is and the part of it one building takes, both as shares
  // of the whole; the second is 0 when no film runs. uSite: the same for a few buildings (build.js): the clock, the part
  // of it over which they start, the part each takes, 1 while it is on and up to 2 as the other houses sink; uNear's second byte holds their order.
  uFilm: { value: new THREE.Vector2(0, 0) },
  uSite: { value: new THREE.Vector4(0, 0, 1, 0) },
  uStage: { value: new THREE.Vector4(0.5, 0.2, 0.12, 0.08) }, // walls: the starts' spread and one wall's time; roof faces the same
  uLayerAt: { value: -10 },                        // seconds; when a context layer opened, its buildings rise
  uGroupBit: { value: Array(MAX_GROUPS).fill(-1) },
  uGroupColor: { value: GROUP_COLORS.map(col) },
  uMaquette: { value: col(MAQUETTE) },
  uEnergy: { value: ENERGY_COLORS.map(col) },
  uHover: { value: -1 },
  uSelected: { value: -1 },
  uBlind: { value: 0 },
  // Nearby (nearby.js): per building 0 or 1 + the colour it is lit in; while uNearOn is 1 the rest of the city fades.
  uNear: { value: new THREE.DataTexture(new Uint8Array(ATTR_W * Math.ceil(config.stats.buildings / ATTR_W) * 4), ATTR_W, Math.ceil(config.stats.buildings / ATTR_W)) },
  uNearOn: { value: 0 },
  uNearColor: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
  uFogColor: { value: col(SKY) },
  uFog: { value: new THREE.Vector2(9000, 26000) },
  uSun: { value: new THREE.Vector3(-0.55, 0.55, 0.62).normalize() },
  uDay: { value: 1 },                              // 1 by day, 0 at night
  ...THEME.uniforms?.(THREE),
};

const VERT = /* glsl */`
  in float bld;
  in float wall;
  in float face;   // the order of the building's faces: walls below 128, the roof from there (worker.js)
  uniform sampler2D uAttr;
  uniform float uYear, uYearFrom, uMode, uHover, uSelected, uBlind, uNow, uBorn, uLayerAt;
  uniform vec2 uFilm;
  uniform vec4 uSite, uStage;
  uniform vec3 uPalette[${periods.length}];
  uniform float uMask[${periods.length}];
  uniform int uGroupBit[${MAX_GROUPS}];
  uniform vec3 uGroupColor[${MAX_GROUPS}];
  uniform vec3 uMaquette;
  uniform vec3 uEnergy[13];
  uniform sampler2D uNear;
  uniform float uNearOn;
  uniform vec3 uNearColor[4];
  out vec3 vColor;
  out vec3 vWorld;
  out float vGid;
  out float vAlong;
  flat out vec3 vWall;   // the wall's length and height in metres (from its last vertex; length 0 on a roof), building seed

  vec3 floorsRamp(float f) {
    float t = clamp(log(f) / log(40.0), 0.0, 1.0);
    vec3 a = vec3(0.86, 0.89, 0.90), b = vec3(0.49, 0.66, 0.75), c = vec3(0.17, 0.36, 0.55), d = vec3(0.05, 0.10, 0.25);
    return t < 0.33 ? mix(a, b, t / 0.33) : t < 0.66 ? mix(b, c, (t - 0.33) / 0.33) : mix(c, d, (t - 0.66) / 0.34);
  }

  bool hasBit(vec4 words, int bit) {
    int w = bit / 16;
    float v = w == 0 ? words.x : w == 1 ? words.y : w == 2 ? words.z : words.w;
    return ((int(v + 0.5) >> (bit - w * 16)) & 1) == 1;
  }

  void main() {
    int i = int(bld + 0.5);
    ivec2 tc = ivec2(2 * (i % ${ATTR_W}), i / ${ATTR_W});
    vec4 a = texelFetch(uAttr, tc, 0);
    vec4 lay = texelFetch(uAttr, tc + ivec2(1, 0), 0);
    float year = a.x;
    int pf = int(a.y + 0.5);
    int period = pf % 16;
    int flag = pf / 16;
    vGid = a.w;
    float vis = uMode < 1.5 ? uMask[period] : 1.0;
    vec3 p = position;
    float seed = fract(sin(a.w * 12.9898) * 43758.5453);
    int me = int(vGid + 0.5);
    vec4 mark = texelFetch(uNear, ivec2(me % ${ATTR_W}, me / ${ATTR_W}), 0) * 255.0;
    // How far a building is built, 0 to 1. In the film it is finished in its own year, so it is begun before.
    float g = step(year, uYear), begun = 1.0;
    bool aside = uSite.w > 0.5 && mark.y < 0.5;
    if (uFilm.y > 0.0) {
      float y = year - seed, at = y < ${PIVOT}.0 ? ${SLOW_FROM} * (y - ${T0}.0) / ${PIVOT - T0}.0 : ${SLOW_FROM} + ${1 - SLOW_FROM} * (y - ${PIVOT}.0) / ${config.yearMax - PIVOT}.0;
      g = clamp(1.0 - (at - uFilm.x) / uFilm.y, 0.0, 1.0);
    }
    if (uSite.w > 0.5 && !aside) g = clamp((uSite.x - (mark.y - 1.0) / 254.0 * uSite.y) / uSite.z, 0.0, 1.0);
    if (g <= 0.001 || vis <= 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    if (aside) p.y *= 2.0 - uSite.w;        // the neighbours sink, so the walls behind them can be seen
    if (g < 1.0) {
      // Face by face: the floor comes out of the ground; the walls follow each other around it, each a storey at a time;
      // then the roof, which lay on the floor till now, goes up one face after another and folds into its slopes.
      float slab = mix(-6.0, 8.0, smoothstep(0.0, 0.1, g));
      if (face < 127.5) {
        float k = clamp((g - 0.1 - face / 128.0 * uStage.x) / uStage.y, 0.0, 1.0), n = max(1.0, floor(p.y / 32.0 + 0.4));
        p.y *= (floor(k * n) + smoothstep(0.0, 0.7, fract(k * n))) / n;
        begun = k;
      } else {
        begun = smoothstep(0.0, 1.0, (g - 0.8 - (face - 128.0) / 128.0 * uStage.z) / uStage.w);
        p.y = mix(slab, p.y, begun);
      }
    }

    // While tiles load a building drops in from its own side of the sky, the same side every time (seeded by its id).
    float arrive = clamp((uNow - uBorn) / 0.9 - seed * 0.35, 0.0, 1.0);
    float fly = 1.0 - arrive;
    if (fly > 0.0) {
      float e = fly * fly * fly;
      float ang = seed * 6.2831853;
      // positions are in decimetres: a few hundred metres sideways and up
      p += vec3(cos(ang), 0.0, sin(ang)) * (1800.0 + 1600.0 * fract(seed * 7.13)) * e;
      p.y += (2600.0 + 2400.0 * fract(seed * 3.71)) * e;
    }
    vec3 c;
    if (uMode < 0.5) {
      c = uPalette[period];
      if (flag == 1 || flag == 2 || flag == 4) c = mix(c, uMaquette, 0.45);
    } else if (uMode < 1.5) {
      c = floorsRamp(mod(a.z, 128.0));
    } else if (uMode < 2.5) {
      c = uEnergy[int(a.z / 128.0)];
    } else {
      c = uMaquette;
      for (int g = 0; g < ${MAX_GROUPS}; g++) {
        if (uGroupBit[g] >= 0 && hasBit(lay, uGroupBit[g])) {
          c = uGroupColor[g];
          // Opening a layer: its buildings rise out of the ground in a quick wave, overshoot a little, settle.
          float k = clamp((uNow - uLayerAt) / 0.55 - seed * 0.6, 0.0, 1.0);
          float q = k - 1.0;
          p.y *= 1.0 + 2.70158 * q * q * q + 1.70158 * q * q;
          break;
        }
      }
    }
    if (year <= uYearFrom) c = mix(c, uMaquette, 0.8);
    // A quest's question about one building turns it red; a year riddle also hides every other age.
    if (uBlind > 0.5 && vGid == uSelected) c = vec3(0.925, 0.0, 0.0);
    else if (uBlind > 0.5 && uBlind < 1.5) c = uMaquette;
    if (uNearOn > 0.5) {
      int k = int(mark.x + 0.5);
      c = k > 0 ? uNearColor[k - 1] : vGid == uSelected ? c : mix(c, uMaquette, 0.8);
    }
    c = mix(uMaquette, c, aside ? 0.2 : 0.3 + 0.7 * begun);   // bare until it stands
    if (vGid == uHover || (vGid == uSelected && uBlind < 0.5)) c = mix(c, vec3(0.0), 0.35);
    vColor = c;
    vAlong = wall / 10.0;
    vWall = vec3(wall / 10.0, position.y / 10.0, seed);
    vec4 w = modelMatrix * vec4(p, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FRAG = /* glsl */`
  precision highp float;
  uniform vec3 uFogColor;
  uniform vec2 uFog;
  uniform vec3 uSun;
  uniform float uDay, uNow, uMode;
  in vec3 vColor;
  in vec3 vWorld;
  in float vGid;
  in float vAlong;
  flat in vec3 vWall;
  out vec4 outColor;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  // Windows are drawn, not surveyed: bays of about 2.6 m centred on each wall, a row per 3.2 m of height.
  // x: glass, y: the frame around it, z: a number per window. Too small to see, they melt into their average tone.
  vec3 windows(float px) {
    float len = vWall.x, top = vWall.y;
    if (len < 1.8 || top < 2.6) return vec3(0.0);
    vec2 n = vec2(max(1.0, floor(len / 2.6)), max(1.0, floor(top / 3.2 + 0.4)));
    vec2 size = vec2(len, top) / n, at = vec2(vAlong, vWorld.y) / size, f = fract(at);
    vec2 row = floor(at);
    vec2 lo = row.y < 0.5 ? vec2(0.2, 0.1) : vec2(0.27, 0.24), hi = row.y < 0.5 ? vec2(0.8, 0.8) : vec2(0.73, 0.82);
    vec2 aa = vec2(px) / size + 0.001, rim = 0.16 / size;
    vec2 g = smoothstep(lo - aa, lo + aa, f) * (1.0 - smoothstep(hi - aa, hi + aa, f));
    vec2 o = smoothstep(lo - rim - aa, lo - rim + aa, f) * (1.0 - smoothstep(hi + rim - aa, hi + rim + aa, f));
    float glass = g.x * g.y, frame = o.x * o.y - glass;
    float far = smoothstep(0.35, 0.9, px), above = step(vWorld.y, top);
    return vec3(mix(glass, 0.27, far) * above, frame * (1.0 - far) * above, hash(row + vWall.z * 91.0));
  }
  ${THEME.shade}

  void main() {
    #ifdef PICK
      float id = vGid + 1.0;
      outColor = vec4(mod(id, 256.0), mod(floor(id / 256.0), 256.0), floor(id / 65536.0), 255.0) / 255.0;
    #else
      vec3 dx = dFdx(vWorld), dy = dFdy(vWorld);
      vec3 n = normalize(cross(dx, dy));
      float d = length(vWorld - cameraPosition);
      vec3 c = shade(vColor, n, max(length(dx), length(dy)), d);
      outColor = vec4(mix(c, uFogColor, smoothstep(uFog.x, uFog.y, d)), 1.0);
    #endif
  }
`;

function makeMaterial(tex, pick, born) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: { ...uniforms, uAttr: { value: tex }, uBorn: born },
    vertexShader: VERT,
    fragmentShader: FRAG,
    defines: pick ? { PICK: 1 } : {},
    side: THREE.DoubleSide,
  });
}

// ---------- Tiles ----------
const PICK_LAYER = 1; // the picking pass sees buildings only
const meshes = [];
let loaded = 0;
const queue = [...config.tiles];
const pool = Array.from({ length: WORKERS }, () => new Worker('worker.js', { type: 'module' }));

function addTile(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  g.setAttribute('bld', new THREE.BufferAttribute(m.bld, 1));
  g.setAttribute('wall', new THREE.BufferAttribute(m.wall, 1));
  g.setAttribute('face', new THREE.BufferAttribute(m.face, 1));
  g.setIndex(new THREE.BufferAttribute(m.idx, 1));
  const rows = Math.ceil(m.nB / ATTR_W);
  const data = new Float32Array(ATTR_W * 2 * rows * 4);
  data.set(m.attr);
  const tex = new THREE.DataTexture(data, ATTR_W * 2, rows, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  const born = { value: performance.now() / 1000 };
  const mesh = new THREE.Mesh(g, makeMaterial(tex, false, born));
  mesh.userData = { draw: mesh.material, pick: makeMaterial(tex, true, born) };
  mesh.scale.setScalar(0.1);
  mesh.position.set(m.origin[0], 0, m.origin[1]);
  mesh.layers.enable(PICK_LAYER);
  scene.add(mesh);
  meshes.push(mesh);
}

// Tiles come in packs (see pipeline/s03_tiles.py); a tile is ready once its pack has arrived.
const packs = Object.fromEntries(config.packs.map(name => [name, fetch(`data/${name}`).then(r => r.arrayBuffer())]));
for (const w of pool) {
  const next = async () => {
    const t = queue.shift();
    if (!t) return;
    const buf = (await packs[t.pack]).slice(t.offset, t.offset + t.length);
    w.postMessage({ buf, id: t.file }, [buf]);
  };
  w.onmessage = ({ data }) => {
    addTile(data);
    loaded++;
    document.getElementById('progress').textContent = Math.round(100 * loaded / config.tiles.length);
    if (loaded === config.tiles.length) { document.getElementById('loading').hidden = true; cityReady(); }
    next();
  };
  next();
}

// ---------- Picking ----------
const pickTarget = new THREE.WebGLRenderTarget(1, 1);
const pickPixel = new Uint8Array(4);
function pick(x, y) {
  const w = renderer.domElement.clientWidth, h = renderer.domElement.clientHeight;
  camera.setViewOffset(w, h, x, y, 1, 1);
  for (const m of meshes) m.material = m.userData.pick;
  camera.layers.set(PICK_LAYER);
  renderer.setRenderTarget(pickTarget);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.readRenderTargetPixels(pickTarget, 0, 0, 1, 1, pickPixel);
  renderer.setRenderTarget(null);
  renderer.setClearColor(uniforms.uFogColor.value, 1);
  camera.layers.set(0);
  for (const m of meshes) m.material = m.userData.draw;
  camera.clearViewOffset();
  return pickPixel[0] + pickPixel[1] * 256 + pickPixel[2] * 65536 - 1;
}

// ---------- Building lookup ----------
const DATE_NOTE = [
  null,
  'The register gives a round year here, more often than neighbouring years predict. Read it as “around then”.',
  'The register has no real year (placeholder 1005, or one of the surplus 1905s of the old centre). Estimated from the nearest dated buildings.',
  'Year from the register of national monuments, which dates the building earlier than BAG does.',
  'Dated by the register of national monuments to a century or part of one; the map spreads it across that span.',
  'Year from Wikidata, which dates the building earlier than BAG does; the register of national monuments gives no date.',
];
const residentsLayer = layers.find(L => L.id === 'residents');
const contextLayers = layers;
// The card shows residents in their own section, so they are left out of its list of layers.
const groupsByBit = layers.filter(L => L !== residentsLayer).flatMap(L => L.groups.map(g => ({ ...g, layer: L })));

function building(gid) {
  const o = gid * config.attrStride;
  const lay0 = attrs.getUint32(o + 20, true), lay1 = attrs.getUint32(o + 24, true);
  return {
    gid,
    bag: String(attrs.getFloat64(o, true)).padStart(16, '0'),
    height: attrs.getUint16(o + 8, true) / 10,
    fsrc: attrs.getUint8(o + 10),
    flag: attrs.getUint8(o + 11),
    year: attrs.getInt16(o + 12, true),
    orig: attrs.getInt16(o + 14, true),
    mon: attrs.getUint32(o + 16, true),
    wk: attrs.getInt32(o + 28, true),
    energy: attrs.getUint8(o + 32),
    x: attrs.getFloat32(o + 36, true),
    z: attrs.getFloat32(o + 40, true),
    groups: groupsByBit.filter(g => g.bit < 32 ? (lay0 >>> g.bit) & 1 : (lay1 >>> (g.bit - 32)) & 1),
  };
}

const periodOf = y => periods.find(p => y >= p.from && y <= p.to) || periods[0];

// ---------- Building card ----------
// What the full card says. Where it stands, and the preview on hover, are in cards.js.
let wiki = [], didYouKnow = {};
fetch('data/wiki.json').then(r => r.json()).then(w => { wiki = w; });
fetch('data/facts.json').then(r => r.json()).then(f => { didYouKnow = f; }); // 'Did you know', checked in s11_facts
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;

// Local metres → RD New → WGS84 (Schreutelkamp and Strang van Hees approximation, ~1 m).
function toLatLon(x, z) {
  const dX = (x + config.origin[0] - 155000) * 1e-5, dY = (config.origin[1] - z - 463000) * 1e-5;
  const lat = 52.15517440 + (3235.65389 * dY - 32.58297 * dX ** 2 - 0.2475 * dY ** 2 - 0.84978 * dX ** 2 * dY
    - 0.0655 * dY ** 3 - 0.01709 * dX ** 2 * dY ** 2 - 0.00738 * dX + 0.0053 * dX ** 4 - 0.00039 * dX ** 2 * dY ** 3
    + 0.00033 * dX ** 4 * dY - 0.00012 * dX * dY) / 3600;
  const lon = 5.38720621 + (5260.52916 * dX + 105.94684 * dX * dY + 2.45656 * dX * dY ** 2 - 0.81885 * dX ** 3
    + 0.05594 * dX * dY ** 3 - 0.05607 * dX ** 3 * dY + 0.01199 * dY - 0.00256 * dX ** 3 * dY ** 2
    + 0.00128 * dX * dY ** 4 + 0.00022 * dY ** 2 - 0.00022 * dX ** 2 + 0.00026 * dX ** 5) / 3600;
  return [lat, lon];
}
// The city's street panoramas (CC BY 4.0), turned towards the building from the nearest point on the street.
function streetView(b) {
  const [lat, lon] = toLatLon(b.x, b.z);
  return `https://api.data.amsterdam.nl/panorama/thumbnail/?lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}&width=640&radius=80`;
}
const svCredit = () => `${t('Street view')}: <a href="https://data.amsterdam.nl" target="_blank" rel="noopener">Gemeente Amsterdam</a>, CC BY 4.0`;

// The article in the reader's language when there is one.
const wikiOf = w => (LANG === 'nl' && w?.wiki_nl?.extract ? w.wiki_nl : w?.wiki) || w?.wiki_nl;

function groupColor(g) {
  return GROUP_COLORS[g.layer.groups.findIndex(x => x.bit === g.bit)] || GROUP_COLORS[0];
}

function residentsHtml(b) {
  const n = residentsLayer?.notes?.[b.bag];
  if (!n) return '';
  return `<section><h4>${t('Lived or worked here')}</h4><ul class="residents">${n.people.map(p => `<li>
    <b>${link(p.url, p.person)}</b>${p.born ? ` <span>${esc(p.born)}${p.died ? '–' + esc(p.died) : ''}</span>` : ''}
    ${p.desc ? `<div class="desc">${esc(p.desc)}</div>` : ''}
    ${p.quote.startsWith('Wikidata') ? `<p class="why">${esc(t(p.quote))}</p>` : `<blockquote lang="nl">${esc(p.quote)}</blockquote>`}
    ${p.died && b.year > +p.died + 5 ? `<p class="why">${LANG === 'nl' ? `Dit gebouw dateert uit ${b.year}, na de dood van ${esc(p.person.split(' ').slice(-1)[0])}; het staat op de plek van het huis.` : `This building dates from ${b.year}, after ${esc(p.person.split(' ').slice(-1)[0])} died; it stands where their house stood.`}</p>` : ''}</li>`).join('')}</ul></section>`;
}

// ---------- Photos through the years ----------
// Archive pictures from the Stadsarchief beeldbank (s12_archive), in 64 shards keyed by a CRC-32 of the BAG id.
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = s => { let c = ~0; for (const ch of s) c = CRC[(c ^ ch.charCodeAt(0)) & 255] ^ (c >>> 8); return (~c) >>> 0; };
const archiveShards = {};
function archiveOf(bag, then) {
  const n = String(crc32(bag) % 64).padStart(2, '0');
  if (archiveShards[n] === undefined) {
    archiveShards[n] = null;
    fetch(`data/archive/${n}.json`).then(r => r.json()).then(d => { archiveShards[n] = d; then(); }).catch(() => {});
  }
  return archiveShards[n]?.[bag] || [];
}
// The archive's thumbnails load straight from its image host. A proxy through the site's Worker does not work:
// the host answers data-centre requests with a bot challenge.
const SAA_IMG = 'https://images.memorix.nl/ams/thumb/';
const KIND_EN = { bouwtekening: 'building drawing', tekening: 'drawing', prent: 'print', prentbriefkaart: 'picture postcard' };
let slides = [], slide = 0;
// Oldest archive picture first, today's photo (Wikimedia, or the street panorama) last; the card opens on today.
function photosHtml(b, im, credit) {
  const archive = archiveOf(b.bag, () => refreshCard(b.gid));
  slides = [...archive.map(a => ({
    src: `${SAA_IMG}640x480/${a.t}.jpg`, label: String(a.y), page: `https://archief.amsterdam/beeldbank/detail/${a.r}`,
    credit: `${a.k ? esc(LANG === 'nl' ? a.k : KIND_EN[a.k] || a.k) + ', ' : ''}${a.y}${a.m ? ', ' + esc(a.m) : ''}, ${link(`https://archief.amsterdam/beeldbank/detail/${a.r}`, 'Stadsarchief Amsterdam')}`,
  })), im ? { src: im.thumb, label: t('Today'), credit: `${t('Photo')}: ${credit}` }
    : { sv: streetView(b), label: t('Today'), credit: svCredit() }];
  slide = slides.length - 1;
  const s = slides[slide];
  return `<figure class="photo${s.sv ? ' sv' : ''}"><div class="frame">${s.sv ? `<img data-sv="${esc(s.sv)}" alt="">` : `<img src="${esc(s.src)}" alt="">`}
    ${slides.length > 1 ? `<button class="prev" aria-label="${t('Earlier')}">‹</button><button class="next" aria-label="${t('Later')}">›</button>` : ''}
    ${slides.length > 1 ? `<span class="year">${s.label}</span>` : ''}</div>
    <figcaption>${s.credit}</figcaption>${slides.length > 1 ? '<nav class="years"></nav>' : ''}</figure>`;
}
function showSlide(i) {
  const fig = card.querySelector('.photo');
  if (!fig || !slides.length) return;
  slide = Math.max(0, Math.min(i, slides.length - 1));
  const s = slides[slide], img = fig.querySelector('img');
  img.removeAttribute('data-sv');
  img.src = s.sv || s.src;
  fig.classList.toggle('sv', !!s.sv);
  const year = fig.querySelector('.year');
  if (year) year.textContent = s.label;
  fig.querySelector('figcaption').innerHTML = s.credit;
  const nav = fig.querySelector('.years');
  if (nav) {
    nav.innerHTML = slides.map((x, k) => `<button data-slide="${k}"${k === slide ? ' aria-current="true"' : ''}>${x.label}</button>`).join('');
    nav.querySelectorAll('button').forEach(b => b.addEventListener('click', () => showSlide(+b.dataset.slide)));
  }
  fig.querySelector('.prev')?.toggleAttribute('disabled', slide === 0);
  fig.querySelector('.next')?.toggleAttribute('disabled', slide === slides.length - 1);
}
function wireSlides() {
  const fig = card.querySelector('.photo');
  if (!fig) return;
  // A picture that fails to load says so and links to the archive; with nothing else to show the frame goes.
  fig.querySelector('img').addEventListener('error', () => {
    if (slides.length < 2) { fig.remove(); return; }
    fig.classList.add('failed');
    fig.querySelector('.frame .gone')?.remove();
    fig.querySelector('.frame').insertAdjacentHTML('afterbegin', `<p class="gone">${t('This photo did not load.')}${
      slides[slide].page ? ` ${link(slides[slide].page, t('Open it in the archive'))}` : ''}</p>`);
  });
  fig.querySelector('img').addEventListener('load', () => { fig.classList.remove('failed'); fig.querySelector('.frame .gone')?.remove(); });
  fig.querySelector('.prev')?.addEventListener('click', () => showSlide(slide - 1));
  fig.querySelector('.next')?.addEventListener('click', () => showSlide(slide + 1));
  let x0 = null; // swipe on phones
  fig.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
  fig.addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) showSlide(slide + (dx < 0 ? 1 : -1)); });
  if (fig.querySelector('.years')) showSlide(slide);
}
// A shard that arrives after the card is drawn redraws the card, if it still shows that building.
function refreshCard(gid) {
  if (pinnedGid === gid && !card.hidden) pinCard(gid);
}

// The card reads top to bottom: photo, name and year; what the building is; the layers it belongs to and why;
// the facts; how its date was found; where to read more.
function cardHtml(gid) {
  const b = building(gid);
  const w = b.wk >= 0 ? wiki[b.wk] : null;
  const im = w?.image?.thumb ? w.image : null;
  const period = periodOf(b.year);
  const facts = [
    [t('Height'), `${b.height.toFixed(1)} m`],
    [t('Storeys'), b.fsrc === 0 ? t('from the 3D BAG model') : t('height ÷ 3.2 m')],
    w?.architects?.length && [t(w.architects.length > 1 ? 'Architects' : 'Architect'), w.architects.map(esc).join(', ')],
    w?.styles?.length && [t('Style'), w.styles.map(esc).join(', ')],
    b.mon && [t('National monument'), `${LANG === 'nl' ? 'nr.' : 'no.'} ${b.mon}`],
    b.energy && [t('Energy label'), `<span class="elabel" style="background:${ENERGY_COLORS[b.energy]}">${config.energy.labels[b.energy - 1]}</span>`],
  ].filter(Boolean);
  const credit = im && `${link(im.page || im.thumb, im.artist || 'Wikimedia Commons')}${im.license ? `, ${im.licenseUrl ? link(im.licenseUrl, im.license) : esc(im.license)}` : ''}`;
  const sources = [
    wikiOf(w)?.url && link(wikiOf(w).url, t(wikiOf(w).lang === 'nl' ? 'Dutch Wikipedia' : 'Wikipedia')),
    b.mon && link(`https://monumentenregister.cultureelerfgoed.nl/monumenten/${b.mon}`, t('Monument register')),
    link(`https://bagviewer.kadaster.nl/lvbag/bag-viewer/?objectId=${b.bag}`, t('BAG register')),
  ].filter(Boolean);
  const inLayers = b.groups.map(g => {
    const note = g.layer.notes?.[b.bag];
    return `<li><i style="background:${groupColor(g)}"></i><div><b>${esc(tr(g.layer, 'title'))}</b> <span>${esc(tr(g, 'label'))}</span>
      ${note ? `<p>${esc(tr(note, 'story'))}${note.source ? ` ${link(note.source, t('Source'))}` : ''}</p>` : ''}</div></li>`;
  }).join('');
  const dating = b.orig !== b.year ? `${t(DATE_NOTE[b.flag] || '')} ${t('BAG gives')} ${b.orig}.` : (DATE_NOTE[b.flag] && t(DATE_NOTE[b.flag]));
  return `
    ${photosHtml(b, im, credit)}
    <header class="card-head">
      ${w?.label ? `<h3>${esc(tr(w, 'label'))}</h3>` : ''}
      <div class="when"><span class="y">${[1, 2, 4].includes(b.flag) ? 'c. ' : ''}${b.year}</span>
        <span class="period"><i style="background:${period.color}"></i>${esc(t(period.label))}</span></div>
    </header>
    ${!cardsLocked() ? `<section class="build"><button data-build="one">${t('Build it face by face')}</button><button data-build="around">${t('Build the block')}</button></section><section class="near" data-near></section>` : ''}
    ${wikiOf(w)?.extract ? `<section><p class="extract">${esc(wikiOf(w).extract)}</p></section>` : ''}
    ${didYouKnow[b.bag] ? `<section class="fact"><h4>${t('Did you know')}</h4><p>${esc(LANG === 'nl' ? didYouKnow[b.bag].nl : didYouKnow[b.bag].en)} ${link(didYouKnow[b.bag].source, t('Source'))}</p></section>` : ''}
    ${residentsHtml(b)}
    ${inLayers ? `<section><h4>${t('In layers')}</h4><ul class="chips">${inLayers}</ul></section>` : ''}
    <section><dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></section>
    ${dating ? `<section><h4>${t('Dating')}</h4><p class="why">${dating}</p></section>` : ''}
    <section class="sources"><h4>${t('Read more')}</h4><p>${sources.join(', ')}</p></section>`;
}

const card = document.getElementById('card');
let builder = null;               // build.js, likewise
let cards = null;                 // cards.js, once the page is up
let pinnedGid = -1;
function loadStreetViews() { card.querySelectorAll('img[data-sv]').forEach(img => { img.src = img.dataset.sv; }); }
let pinnedPlace = null;
function showCard(gid) {
  if (gid < 0 || gid === pinnedGid || phone.matches || cardsLocked()) { cards.none(); return; }
  const b = building(gid), w = b.wk >= 0 ? wiki[b.wk] : null;
  cards.building(gid, { label: w?.label && tr(w, 'label'), picture: w?.image?.thumb || streetView(b) });
}
function pinCard(gid) {
  const same = gid >= 0 && gid === pinnedGid;
  pinnedGid = gid; pinnedPlace = null;
  uniforms.uSelected.value = gid;
  if (gid < 0) { cards?.close(); ctx.onPin.forEach(f => f(-1)); return; }
  cards.open(cardHtml(gid), { keep: same });
  wireSlides();
  collapsePanelOnPhone();
  loadStreetViews();
  if (!same) { const b = building(gid); cards.clear(b.x, b.z); }
  ctx.onPin.forEach(f => f(gid, card));
}
function pinPlace(p) {
  pinCard(-1);
  pinnedPlace = p;
  collapsePanelOnPhone();
  cards.open(cards.placeHtml(p), { place: true });
  cards.clear(p.x, p.z);
}
addEventListener('keydown', e => { if (e.key === 'Escape') pinCard(-1); });

// A click (not a drag) pins the building under the pointer, or clears the pin on empty ground.
let pointer = null, dragging = false, downAt = null;
// A finger does not hover: it would leave the preview behind where it was lifted.
canvas.addEventListener('pointermove', e => { pointer = e.pointerType === 'touch' ? null : [e.clientX, e.clientY]; });
canvas.addEventListener('pointerdown', e => {
  dragging = true; downAt = [e.clientX, e.clientY];
  cards.none();
});
canvas.addEventListener('pointerup', e => {
  dragging = false;
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
  const gid = pick(e.clientX, e.clientY);
  if (quest && !solved && qStep().kind === 'where') { whereClick(e.clientX, e.clientY); return; }
  if (quest && !solved && qStep().kind === 'find') { questClick(gid); return; }
  if (cardsLocked() || ctx.onTap?.(e, gid)) return;
  pinCard(gid === pinnedGid ? -1 : gid);
});
canvas.addEventListener('pointerleave', () => { pointer = null; cards.none(); uniforms.uHover.value = -1; });

// ---------- Flying to a building ----------
let bagIndex = null;
function gidOf(bag) {
  if (!bagIndex) {
    bagIndex = new Map();
    for (let g = 0; g < config.stats.buildings; g++) {
      bagIndex.set(String(attrs.getFloat64(g * config.attrStride, true)).padStart(16, '0'), g);
    }
  }
  return bagIndex.get(bag) ?? -1;
}
let flight = null;
function flyTo(x, z, done, distance = 520) {
  const dir = camera.position.clone().sub(controls.target).normalize();
  if (dir.y < 0.45) { dir.y = 0.45; dir.normalize(); }
  const target = new THREE.Vector3(x, 0, z);
  flight = { t0: performance.now(), dur: 1400, fromT: controls.target.clone(), toT: target,
    fromP: camera.position.clone(), toP: target.clone().add(dir.multiplyScalar(distance)), done };
}
function stepFlight(now) {
  if (!flight) return;
  const k = Math.min(1, (now - flight.t0) / flight.dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
  controls.target.lerpVectors(flight.fromT, flight.toT, e);
  camera.position.lerpVectors(flight.fromP, flight.toP, e);
  if (k >= 1) { const d = flight.done; flight = null; d?.(); }
}

// ---------- Quests ----------
// Short walks through the city as riddles (pipeline/quests.py, checked by s13_quests): find a building on the map,
// point to where a building stands, guess its year with the colours hidden, or pick one of three answers.
// Every answer is worth up to 100 points; hints and wrong answers cost points. A finished quest can be sent to a
// friend as a challenge: the link opens the same quest with the score to beat. Progress stays in this browser.
let quests = [];
fetch('data/quests.json').then(r => r.ok ? r.json() : []).then(q => { quests = q; challengeFromUrl(); }).catch(() => {});
const questEl = document.getElementById('quest');
const questsDlg = document.getElementById('quests');
const L10 = o => o?.[LANG] || o?.en || '';
const LEVEL = ['', 'Easy', 'Medium', 'Hard'];
const qStore = () => { try { return JSON.parse(localStorage.getItem('ams-quests2') || '{}'); } catch { return {}; } };
function qSave(id, patch) {
  try { const p = qStore(); p[id] = { ...(p[id] || {}), ...patch }; localStorage.setItem('ams-quests2', JSON.stringify(p)); } catch {}
}
const crosses = (n, of = 3) => `<span class="q-x" aria-hidden="true">${Array.from({ length: of }, (_, i) =>
  `<i class="${i < n ? 'on' : ''}">×</i>`).join('')}</span>`;
const levelMark = lv => `<span class="q-level">${crosses(lv)}${t(LEVEL[lv])}</span>`;
const fmtN = n => n.toLocaleString(fmtLocale());
const maxOf = q => q.steps.length * 100;
// A small seeded generator: the same circle offset and answer order every time a step is played.
function rng(seed) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; }

function renderQuestList() {
  const p = qStore();
  const total = quests.reduce((n, q) => n + (p[q.id]?.best || 0), 0), max = quests.reduce((n, q) => n + maxOf(q), 0);
  const tile = (q, st) => {
    const n = q.steps.length, done = Math.min(st.step || 0, n), complete = st.best !== undefined && !(st.step > 0 && st.step < n);
    return `<li class="q-tile l${q.level}${complete ? ' complete' : ''}">
      ${levelMark(q.level)}
      <h3>${esc(L10(q.title))}</h3><p>${esc(L10(q.intro))}</p>
      <footer><span class="q-progress">${complete ? `${t('Best')}: ${fmtN(st.best)}` : done ? `${done} / ${n}` : `${n} ${t('steps')}`}</span>
        <button class="q-start" data-q="${q.id}">${complete ? t('Play again') : done ? t('Continue') : t('Start')}</button></footer></li>`;
  };
  document.getElementById('quests-body').innerHTML = `
    <h2 id="quests-title">${t('Quests')}</h2>
    <p class="q-lede">${t('Find buildings from riddles and old photos, point to them on the map, guess their age with the colours switched off. Up to 100 points an answer; hints cost points.')}</p>
    <p class="q-score">${t('Your points')}: <b>${fmtN(total)}</b> / ${fmtN(max)}</p>
    <ul class="q-grid">${quests.map(q => tile(q, p[q.id] || {})).join('')}</ul>`;
  questsDlg.querySelectorAll('.q-start').forEach(b => b.onclick = () => {
    const q = quests.find(q => q.id === b.dataset.q), st = qStore()[q.id] || {};
    questsDlg.close();
    const resume = st.step > 0 && st.step < q.steps.length;
    rival = null;
    startQuest(q, resume ? st.step : 0, resume ? st.score || 0 : 0, resume ? st.marks || [] : []);
  });
}
function openQuests() { renderQuestList(); questsDlg.showModal(); }
document.querySelector('.quests-open').onclick = openQuests;
questsDlg.querySelector('.about-close').onclick = () => questsDlg.close();
questsDlg.addEventListener('click', e => { if (e.target === questsDlg) questsDlg.close(); });

// A friend's challenge: ?quest=<id>&beat=<points> opens that quest once the city has loaded.
let rival = null, cityLoaded = false, pendingQuest = null;
function challengeFromUrl() {
  const u = new URLSearchParams(location.search), q = quests.find(q => q.id === u.get('quest'));
  if (!q) return;
  rival = Number.isFinite(+u.get('beat')) && u.get('beat') !== null ? Math.max(0, Math.min(maxOf(q), +u.get('beat'))) : null;
  pendingQuest = q;
  if (cityLoaded) cityReady();
}
function cityReady() {
  cityLoaded = true;
  surroundings.load();
  if (pendingQuest) { const q = pendingQuest; pendingQuest = null; startQuest(q, 0, 0, []); }
}

// On the ground: the search circle (red ring around, not centred on, the answer), and for "where" steps the
// player's guess (a black dot), the answer (a red dot) and the line between them.
const groundMat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity });
const onGround = m => { m.rotation.x = -Math.PI / 2; m.renderOrder = 20; return m; };
const ring = new THREE.Group();
ring.add(onGround(new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 128), groundMat(0xec0000, 0.95))));
ring.add(onGround(new THREE.Mesh(new THREE.CircleGeometry(0.97, 128), groundMat(0xec0000, 0.06))));
ring.visible = false;
scene.add(ring);
const pins = new THREE.Group();
const guessDot = onGround(new THREE.Mesh(new THREE.CircleGeometry(1, 32), groundMat(0x000000)));
const answerDot = onGround(new THREE.Mesh(new THREE.RingGeometry(0.55, 1, 32), groundMat(0xec0000)));
const pinLine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), groundMat(0x000000, 0.8));
onGround(pinLine);
pins.add(pinLine, guessDot, answerDot);
pins.visible = false;
scene.add(pins);
function showPins(gx, gz, ax, az, d) {
  const s = Math.max(10, d / 30);
  guessDot.position.set(gx, 3, gz); guessDot.scale.setScalar(s * 0.8);
  answerDot.position.set(ax, 3, az); answerDot.scale.setScalar(s * 1.2);
  pinLine.position.set((gx + ax) / 2, 2.5, (gz + az) / 2);
  pinLine.scale.set(Math.max(1, d), s * 0.25, 1);
  pinLine.rotation.z = -Math.atan2(az - gz, ax - gx);
  pins.visible = true;
}

// "Show me": a red pin standing on the building, seen from anywhere above the city.
const marker = new THREE.Group();
const pinMat = new THREE.MeshBasicMaterial({ color: 0xec0000, depthTest: false, transparent: true });
const stem = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8), pinMat), head = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), pinMat);
stem.renderOrder = head.renderOrder = 21;
marker.add(stem, head);
marker.visible = false;
scene.add(marker);
function showMarker(b) {
  const top = b.height, len = 70;
  stem.scale.set(1.6, len, 1.6); stem.position.set(0, top + len / 2, 0);
  head.scale.setScalar(9); head.position.set(0, top + len, 0);
  marker.position.set(b.x, 0, b.z); marker.visible = true;
}

let quest = null, step = 0, score = 0, marks = [], hintsShown = 0, tries = 0, solved = false, revealed = false, lastDist = null;
let folded = false, guess = 1800, missed = null;
const qStep = () => quest.steps[step];
const stepGids = s => s.bags.map(gidOf).filter(g => g >= 0);
function centre(gids) {
  const bs = gids.map(building);
  return [bs.reduce((a, b) => a + b.x, 0) / bs.length, bs.reduce((a, b) => a + b.z, 0) / bs.length];
}
// The map's state while a step asks about one building: its card locked, its colours hidden for a year riddle.
let quizGid = -1;
function setQuiz(gid, blind) {
  quizGid = gid;
  uniforms.uSelected.value = gid;
  uniforms.uBlind.value = gid < 0 ? 0 : blind ? 1 : 2;
  if (gid >= 0) { pinCard(-1); uniforms.uSelected.value = gid; }
}
// Cards stay closed while they would give the answer away: a building asked about, or any name in a "where" step.
const cardsLocked = () => quest && !solved && (quizGid >= 0 || qStep().kind === 'where');

function startQuest(q, n, sc = 0, mk = []) {
  quest = q; step = n; score = sc; marks = mk;
  document.body.classList.add('questing');
  pinCard(-1);
  enterStep(true);
}
// The camera over the box around every building the quest visits.
function overview() {
  const bs = quest.steps.flatMap(stepGids).map(building);
  const x0 = Math.min(...bs.map(b => b.x)), x1 = Math.max(...bs.map(b => b.x)), z0 = Math.min(...bs.map(b => b.z)), z1 = Math.max(...bs.map(b => b.z));
  questFly((x0 + x1) / 2, (z0 + z1) / 2, Math.min(7000, Math.max(900, Math.hypot(x1 - x0, z1 - z0) * 1.5)));
}
function enterStep(first) {
  hintsShown = 0; tries = 0; solved = false; revealed = false; lastDist = null; folded = false; guess = 1800; missed = null;
  ring.visible = false; pins.visible = false; marker.visible = false;
  const s = qStep(), gids = stepGids(s);
  if (s.kind === 'find' || s.kind === 'where') {
    setQuiz(-1, false);
    // A find quest opens on all of its buildings; every "where" step goes back to the whole city.
    if (first || s.kind === 'where') overview();
  } else if (gids.length) {
    const b = building(gids[0]);
    setQuiz(gids[0], s.kind === 'year');
    questFly(b.x, b.z, s.kind === 'year' ? 300 : 380);
  }
  renderQuest();
}
// On a phone the quest sits over the top half of the map: aim past the building so it lands in the lower half.
function questFly(x, z, dist, done = null) {
  if (phone.matches) {
    const f = controls.target.clone().sub(camera.position).setY(0).normalize();
    x += f.x * dist * 0.2; z += f.z * dist * 0.2;
  }
  flyTo(x, z, done, dist);
}
function closeQuest() {
  document.body.classList.remove('questing');
  quest = null; questEl.hidden = true; ring.visible = false; pins.visible = false; marker.visible = false; setQuiz(-1, false);
}
function setModeNamed(name) {
  document.querySelector(`.modes button[data-mode="${MODE[name]}"]`)?.click();
}
function showRing() {
  const s = qStep(), [x, z] = centre(stepGids(s));
  const r = { 1: 220, 2: 300, 3: 380 }[quest.level] || 300;
  const k = rng(quest.id + step), a = k() * Math.PI * 2, d = r * 0.55 * Math.sqrt(k());
  const cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d;
  ring.position.set(cx, 2, cz); ring.scale.setScalar(r); ring.visible = true;
  questFly(cx, cz, r * 5);
}

function photoOf(s) {
  if (s.clue?.id) return { src: `${SAA_IMG}640x480/${s.clue.thumb}.jpg`, credit: `${link(`https://archief.amsterdam/beeldbank/detail/${s.clue.id}`, 'Stadsarchief Amsterdam')}, ${s.clue.year}`, year: s.clue.year };
  if (s.clue?.thumb) return { src: s.clue.thumb, credit: link(s.clue.page || s.clue.thumb, [s.clue.artist, s.clue.license].filter(Boolean).join(', ') || 'Wikimedia Commons') };
  return null;
}
const progress = () => `<div class="q-steps">${quest.steps.map((_, i) => `<i class="${i < step || (i === step && solved) ? 'done' : i === step ? 'now' : ''}"></i>`).join('')}
  <span>${fmtN(score)} ${t('pts')}</span></div>`;
// Points: a find loses 25 a hint (never below 25); a choice gives 100, 40, then nothing; a year guess and a
// "where" tap lose points smoothly with the distance.
const HINT_COST = 25;
const worth = () => {
  const s = qStep();
  if (s.kind === 'find') return revealed ? 0 : Math.max(25, 100 - HINT_COST * hintsShown);
  if (s.kind === 'choice') return [100, 40, 0][Math.min(tries, 2)];
  return 100;
};
const yearPoints = d => Math.round(100 * Math.exp(-d / 30));
const wherePoints = m => Math.round(100 * Math.exp(-m / 450));
const fmtDist = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString(fmtLocale(), { maximumFractionDigits: 1 })} km`;

function renderQuest() {
  if (!quest) return;
  const s = qStep(), ph = photoOf(s);
  questEl.className = `quest k-${s.kind}${solved ? ' solved' : ''}${folded ? ' folded' : ''}`;
  // Once answered, a "where" step drops its photo so the map shows the guess and the answer.
  const photo = ph && !(solved && (s.clue?.id || s.kind === 'where')) ? `<figure class="q-photo"><img src="${esc(ph.src)}" alt="${t('A photo of the building')}">${ph.year ? `<span class="year">${ph.year}</span>` : ''}</figure><p class="q-credit">${ph.credit}</p>` : '';
  let body = '';
  if (s.kind === 'find') {
    const hints = Array.from({ length: hintsShown }, (_, i) => i === 0 ? t('Look inside the red circle.') : L10(s.hints[i - 1]));
    const more = hintsShown < s.hints.length + 1;
    body = `${photo}
      <p class="q-riddle">${esc(L10(s.riddle))}</p>
      ${hints.length ? `<ul class="q-hints">${hints.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
      ${solved ? '' : `<p class="q-feedback">${t('Find it on the map and click it.')}</p>
      <div class="q-actions">
        ${s.mode ? `<button class="q-mode">${t(s.mode === 'floors' ? 'Colour by floors' : 'Colour by period')}</button>` : ''}
        <span class="q-quiet">${more ? `<button class="q-hint">${t('Hint')} −${HINT_COST}</button>` : ''}<button class="q-reveal">${t('Show me')}</button></span></div>`}`;
  } else if (s.kind === 'where') {
    body = `${photo}<p class="q-riddle">${esc(L10(s.riddle))}</p>
      ${solved ? '' : `<p class="q-feedback">${t('Tap the map where you think it stands.')}</p>`}`;
  } else if (s.kind === 'year') {
    body = `${photo}
      <p class="q-riddle">${esc(L10(s.ask))}</p>
      ${solved ? '' : `<div class="q-year"><output>${guess}</output>
        <input type="range" min="1250" max="2025" step="1" value="${guess}" aria-label="${t('Your guess')}">
        <div class="q-scale"><span>1250</span><span>1500</span><span>1750</span><span>2000</span></div></div>
        <div class="q-actions"><button class="primary q-guess">${t('Guess')}</button></div>`}`;
  } else {
    const order = s.options.map((o, i) => i).sort((a, b) => rng(quest.id + step + a)() - rng(quest.id + step + b)());
    body = `
      <p class="q-riddle">${esc(L10(s.ask))}</p>
      <div class="q-options">${order.map(i => `<button data-i="${i}" ${solved ? 'disabled' : ''} class="${solved && i === 0 ? 'right' : ''}">${esc(L10(s.options[i]))}</button>`).join('')}</div>
      ${solved ? '' : `<p class="q-feedback"></p>`}`;
  }
  questEl.innerHTML = `
    <button class="q-close" aria-label="${t('Close')}">×</button>
    <header><b>${esc(L10(quest.title))}</b>${levelMark(quest.level)}</header>
    ${progress()}${rival !== null && step === 0 && !solved ? `<p class="q-rival">${t('Score to beat')}: <b>${fmtN(rival)}</b></p>` : ''}${body}${solved ? revealHtml(s) : ''}`;
  questEl.hidden = false;
  wireQuest(s);
}
function revealHtml(s) {
  const got = marks[step] ?? 0, last = step === quest.steps.length - 1;
  const g = stepGids(s)[0], b = g >= 0 ? building(g) : null;
  const d = Math.abs(guess - (s.year || 0));
  const extra = s.kind === 'year' ? `<p class="q-yeardiff">${t('Your guess')}: <b>${guess}</b>. ${t('Built')}: <b>${s.year}</b>. ${d === 0 ? t('Exactly right.') : `${d} ${t(d === 1 ? 'year off' : 'years off')}.`}</p>`
    : s.kind === 'where' && missed !== null ? `<p class="q-yeardiff">${missed < 30 ? t('Spot on.') : `${fmtDist(missed)} ${t('off')}.`}</p>` : '';
  const then = s.clue?.id && b ? `<div class="q-then"><figure><img src="${esc(photoOf(s).src)}" alt=""><figcaption>${s.clue.year}</figcaption></figure>${
    b.wk >= 0 && wiki[b.wk]?.image?.thumb ? `<figure><img src="${esc(wiki[b.wk].image.thumb)}" alt=""><figcaption>${t('Today')}</figcaption></figure>` : ''}</div>` : '';
  return `<div class="q-found">
    <div class="q-stamp${got === 100 ? ' full' : ''}" aria-label="${got} ${t('pts')}">+${got}</div>
    ${then}${extra}
    <p>${esc(L10(s.reveal))}${s.sources?.length ? ' ' + s.sources.map((u, i) => link(u, s.sources.length > 1 ? `${t('Source')} ${i + 1}` : t('Source'))).join(', ') : ''}</p>
    ${revealed ? `<p class="q-earned">${t('Shown, not found: no points.')}</p>` : ''}</div>
    <div class="q-actions">${last ? `<button class="primary q-finish">${t('See the result')}</button>`
      : `<button class="primary q-next">${t('Next')}</button>`}<button class="q-card">${t('Open its card')}</button></div>`;
}
function wireQuest(s) {
  questEl.querySelector('header').onclick = () => { folded = !folded; questEl.classList.toggle('folded', folded); };
  questEl.querySelector('.q-close').onclick = closeQuest;
  const foldOnPhone = () => { if (phone.matches) { folded = true; questEl.classList.add('folded'); } };
  questEl.querySelector('.q-hint')?.addEventListener('click', () => { hintsShown++; if (hintsShown === 1) showRing(); renderQuest(); if (hintsShown === 1) foldOnPhone(); });
  questEl.querySelector('.q-mode')?.addEventListener('click', () => { setModeNamed(s.mode); foldOnPhone(); });
  questEl.querySelector('.q-reveal')?.addEventListener('click', () => {
    const g = stepGids(s)[0]; if (g === undefined) return;
    revealed = true; const b = building(g);
    questFly(b.x, b.z, 420, () => solve(g));
  });
  const range = questEl.querySelector('.q-year input');
  if (range) range.oninput = () => { guess = +range.value; questEl.querySelector('.q-year output').textContent = guess; };
  questEl.querySelector('.q-guess')?.addEventListener('click', () => solve(stepGids(s)[0], yearPoints(Math.abs(guess - s.year))));
  questEl.querySelectorAll('.q-options button').forEach(b => b.onclick = () => {
    if (+b.dataset.i === 0) { b.classList.add('right'); solve(stepGids(s)[0]); return; }
    tries++; b.classList.add('wrong'); b.disabled = true;
    const fb = questEl.querySelector('.q-feedback'); fb.textContent = `${t('Not that one.')} −${100 - worth()}`; fb.classList.remove('miss'); void fb.offsetWidth; fb.classList.add('miss');
  });
  questEl.querySelector('.q-next')?.addEventListener('click', () => { step++; qSave(quest.id, { step, score, marks }); enterStep(false); });
  questEl.querySelector('.q-finish')?.addEventListener('click', finished);
  questEl.querySelector('.q-card')?.addEventListener('click', () => { const g = stepGids(s)[0]; const b = building(g); quizGid = -1; uniforms.uBlind.value = 0; pins.visible = false; flyTo(b.x, b.z, () => pinCard(g, innerWidth * 0.3, 120), 380); });
}
function solve(gid, points) {
  solved = true; folded = false; ring.visible = false;
  const got = points ?? worth();
  marks[step] = got; score += got;
  quizGid = -1;
  // The answer stays marked: the building turns red in its own colours' city, and "Show me" also rings it.
  // Shown rather than found: the rest of the city goes grey, the building turns red, a pin and a ring mark it.
  uniforms.uBlind.value = gid < 0 ? 0 : revealed ? 1 : 2;
  if (gid >= 0) {
    pinCard(-1); uniforms.uSelected.value = gid;
    if (revealed) { const b = building(gid); ring.position.set(b.x, 2, b.z); ring.scale.setScalar(45); ring.visible = true; showMarker(b); }
  }
  const st = qStore()[quest.id] || {};
  const patch = { step: step + 1, score, marks };
  if (step === quest.steps.length - 1) patch.best = Math.max(st.best || 0, score);
  qSave(quest.id, patch);
  renderQuest();
}
// The result: the score, a bar per answer, and a challenge to send: a link that opens this quest with the score to beat.
function finished() {
  const max = maxOf(quest), share = Math.round(100 * score / max);
  const verdict = share >= 90 ? 'A true Amsterdammer.' : share >= 70 ? 'You know your way around.' : share >= 45 ? 'A good walk.' : 'Time for a walk through town.';
  const url = `${location.origin}${location.pathname}?quest=${quest.id}&beat=${score}${LANG === 'nl' ? '&lang=nl' : ''}`;
  const text = LANG === 'nl'
    ? `Ik haalde ${fmtN(score)} van de ${fmtN(max)} punten in '${L10(quest.title)}' op LAYRS: Amsterdam. Doe je beter?`
    : `I scored ${fmtN(score)} of ${fmtN(max)} in '${L10(quest.title)}' on LAYRS: Amsterdam. Can you beat it?`;
  const vs = rival === null ? '' : `<p class="q-vs">${score > rival ? t('You beat your friend') : score === rival ? t('A draw with your friend') : t('Your friend wins this time')}: ${fmtN(score)} – ${fmtN(rival)}</p>`;
  questEl.className = 'quest done';
  questEl.innerHTML = `
    <button class="q-close" aria-label="${t('Close')}">×</button>
    <header><b>${esc(L10(quest.title))}</b>${levelMark(quest.level)}</header>
    <div class="q-result"><p class="q-total"><b>${fmtN(score)}</b> / ${fmtN(max)}</p><p class="q-verdict">${t(verdict)}</p>${vs}
      <div class="q-bars" aria-hidden="true">${marks.map(m => `<i style="height:${Math.max(4, m)}%" class="${m === 100 ? 'full' : ''}"></i>`).join('')}</div></div>
    <div class="q-actions"><button class="primary q-share">${t('Challenge a friend')}</button><button class="q-list">${t('More quests')}</button></div>
    <p class="q-shared" hidden></p>`;
  questEl.hidden = false;
  ring.visible = false; pins.visible = false; marker.visible = false; setQuiz(-1, false);
  rival = null;
  questEl.querySelector('.q-close').onclick = closeQuest;
  questEl.querySelector('.q-list').onclick = () => { closeQuest(); openQuests(); };
  questEl.querySelector('.q-share').onclick = async e => {
    const note = questEl.querySelector('.q-shared');
    if (navigator.share && phone.matches) { try { await navigator.share({ title: 'LAYRS: Amsterdam', text, url }); return; } catch {} }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); e.target.textContent = t('Link copied'); }
    catch { note.hidden = false; note.textContent = `${text} ${url}`; }
  };
}
// Every click on the map while a find step is open.
function questClick(gid) {
  if (!quest || solved || gid < 0 || qStep().kind !== 'find') return;
  const s = qStep(), targets = stepGids(s);
  if (targets.includes(gid)) { solve(gid); return; }
  const fb = questEl.querySelector('.q-feedback');
  if (!fb) return;
  const b = building(gid);
  const d = Math.min(...targets.map(g => { const a = building(g); return Math.hypot(a.x - b.x, a.z - b.z); }));
  let msg = d < 40 ? t('Not this one, but right next to it.') : d < 200 ? t('Not this one. Very warm.')
    : d < 700 ? t('Not this one. A few streets away.') : t('Not this one. Far off.');
  if (lastDist !== null && d >= 40) msg += ' ' + t(d < lastDist - 20 ? 'Warmer than before.' : d > lastDist + 20 ? 'Colder than before.' : '');
  lastDist = d;
  fb.textContent = msg.trim();
  fb.className = `q-feedback ${d < 40 ? 'hot' : d < 200 ? 'warm' : 'cold'}`;
  void fb.offsetWidth; fb.classList.add('miss');
}
// A tap anywhere on the ground in a "where" step: the guess, scored by its distance from the building.
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), caster = new THREE.Raycaster();
function whereClick(cx, cy) {
  const r = canvas.getBoundingClientRect(), hit = new THREE.Vector3();
  caster.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
  if (!caster.ray.intersectPlane(groundPlane, hit)) return;
  const s = qStep(), gids = stepGids(s);
  const near = gids.map(g => building(g)).sort((a, b) => Math.hypot(a.x - hit.x, a.z - hit.z) - Math.hypot(b.x - hit.x, b.z - hit.z))[0];
  missed = Math.hypot(near.x - hit.x, near.z - hit.z);
  showPins(hit.x, hit.z, near.x, near.z, missed);
  questFly((hit.x + near.x) / 2, (hit.z + near.z) / 2, Math.min(7000, Math.max(500, missed * (phone.matches ? 4 : 2))));
  solve(gids[0], wherePoints(missed));
}
addEventListener('keydown', e => { if (e.key === 'Escape' && questsDlg.open) questsDlg.close(); });

// ---------- Panel ----------
const panelEl = document.getElementById('panel');
const panel = document.getElementById('panel-body');
const sheetHandle = panelEl.querySelector('.sheet-handle');
const phone = matchMedia('(max-width: 720px)');
// On a phone the panel is a sheet: folded to one line until opened, and folded again when the city is the point.
function setCollapsed(c) {
  panelEl.classList.toggle('collapsed', c);
  sheetHandle.setAttribute('aria-expanded', String(!c));
  sheetHandle.textContent = t(c ? 'Show legend' : 'Hide legend');
}
sheetHandle.onclick = () => setCollapsed(!panelEl.classList.contains('collapsed'));
function collapsePanelOnPhone() { if (phone.matches) setCollapsed(true); }
setCollapsed(phone.matches);
const totals = periods.map(() => 0);
for (const v of Object.values(config.histogram)) v.forEach((n, i) => totals[i] += n);
const fmt = n => n.toLocaleString(fmtLocale());
let activeLayer = null;
const SECTION_ORDER = ['Discover', 'Architecture', 'Trade and empire', 'Faith and community', 'Countries and communities',
  'The modern city', 'War and occupation'];
const groupOn = {};
let maskTarget = periods.map(() => 1);

const ICON = {
  'Discover': '<circle cx="8" cy="8" r="6.2"/><path d="M10.6 5.4 9 9 5.4 10.6 7 7z"/>',
  'Architecture': '<path d="M3 14.5V7l5-4.5L13 7v7.5z"/><path d="M6.5 14.5v-4h3v4"/>',
  'Trade and empire': '<path d="M2 11h12l-1.8 3H3.8z"/><path d="M8 2v9M8 3l4.5 6H8"/>',
  'Faith and community': '<path d="M8 1.5v4M6.2 3.3h3.6"/><path d="M4 14.5V8.5L8 5.5l4 3v6z"/><path d="M7 14.5v-3h2v3"/>',
  'The modern city': '<rect x="2.5" y="5" width="5" height="9.5"/><rect x="8.5" y="2" width="5" height="12.5"/><path d="M4.5 7.5h1M4.5 10h1M10.5 4.5h1M10.5 7h1M10.5 9.5h1"/>',
  'War and occupation': '<path d="M8 1.8 13 4v4c0 3.2-2.2 5.3-5 6.3-2.8-1-5-3.1-5-6.3V4z"/>',
};
const sectionIcon = sec => `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">${ICON[sec] || ''}</svg>`;

function renderPanel() {
  const mode = uniforms.uMode.value;
  if (mode === MODE.period) {
    panel.innerHTML = `<h2>${t('Built in')}</h2><div class="swatches">${periods.map((p, i) => `
      <button class="swatch" data-i="${i}" aria-pressed="${!!maskTarget[i]}">
        <i style="background:${p.color}"></i><span>${t(p.label)}</span><span class="n">${fmt(totals[i])}</span>
      </button>`).join('')}</div>
      <p class="note">${t('Click a period to see it alone. Paler buildings have an approximate year.')}</p>`;
    panel.querySelectorAll('.swatch').forEach(b => b.onclick = () => {
      const i = +b.dataset.i, m = maskTarget;
      const solo = m.every((v, j) => (j === i) === !!v);
      maskTarget = periods.map((_, j) => (solo || j === i) ? 1 : 0);
      renderPanel(); drawHist();
    });
  } else if (mode === MODE.floors) {
    panel.innerHTML = `<h2>${t('Storeys')}</h2>
      <div class="ramp" style="background:linear-gradient(90deg,#dbe3e6,#7da8bf,#2b5c8c,#0d1a40)"></div>
      <div class="ramp-scale"><span>1</span><span>3</span><span>8</span><span>20</span><span>40+</span></div>
      <p class="note">${LANG === 'nl' ? `${fmt(config.stats.floorsBag3d)} gebouwen krijgen hun verdiepingen uit het 3D BAG-model; de rest, ${fmt(config.stats.floorsHeight)}, uit hun hoogte gedeeld door 3,2 m.` : `${fmt(config.stats.floorsBag3d)} buildings take their storeys from the 3D BAG model; the rest, ${fmt(config.stats.floorsHeight)}, from their height divided by 3.2 m.`}</p>`;
  } else if (mode === MODE.energy) {
    const e = config.energy;
    panel.innerHTML = `<h2>${t('Energy label')}</h2><div class="energy-scale">${e.labels.map((l, i) => `
      <div><i style="background:${ENERGY_COLORS[i + 1]}"></i><span>${l}</span><span class="n">${fmt(e.counts[i + 1])}</span></div>`).reverse().join('')}</div>
      <p class="note">${LANG === 'nl' ? `Het label dat de meeste woningen in een gebouw hebben. ${fmt(e.counts[0])} gebouwen, wit op de kaart, hebben geen geregistreerd label.` : `The label most homes in a building carry. ${fmt(e.counts[0])} buildings, white on the map, have no registered label.`}</p>
      <a class="src" href="https://www.atlasleefomgeving.nl/energielabels-van-gebouwen" target="_blank" rel="noopener">${t('RVO energy labels, via Atlas Leefomgeving')}</a>`;
  } else if (activeLayer && activeLayer === residentsLayer) {
    const notes = Object.entries(residentsLayer?.notes || {});
    const people = notes.flatMap(([bag, n]) => n.people.map(p => ({ ...p, bag, at: n.at })))
      .sort((a, b) => b.links - a.links);
    panel.innerHTML = `<button class="back">${t('All context layers')}</button><h2 class="layer-title">${esc(tr(residentsLayer, 'title'))}</h2>
      <p class="layer-intro">${esc(tr(residentsLayer, 'text') || '')}</p>
      <input class="filter" type="search" placeholder="${t('Find a person')}" aria-label="${t('Find a person')}">
      <ul class="stories people">${people.map(p => `<li data-q="${esc((p.person + ' ' + (p.desc || '')).toLowerCase())}">
        <button class="story" data-bag="${p.bag}"><b>${esc(p.person)}</b>
        <span>${[p.born && p.died ? `${p.born}–${p.died}` : p.born, p.desc].filter(Boolean).map(esc).join(', ')}</span>
        <span class="addr">${esc(p.address)}</span></button></li>`).join('')}</ul>
      ${residentsLayer?.caveat ? `<p class="caveat">${esc(tr(residentsLayer, 'caveat'))}</p>` : ''}`;
    panel.querySelector('.back').onclick = () => setLayer(null);
    panel.querySelector('.filter').oninput = e => {
      const q = e.target.value.toLowerCase();
      panel.querySelectorAll('.people li').forEach(li => { li.hidden = q && !li.dataset.q.includes(q); });
    };
    panel.querySelectorAll('.story').forEach(b => b.onclick = () => {
      const n = residentsLayer.notes[b.dataset.bag];
      collapsePanelOnPhone();
      flyTo(n.at[0], n.at[1], () => { const gid = gidOf(b.dataset.bag); if (gid >= 0) pinCard(gid); });
    });
  } else if (!activeLayer) {
    const sections = [...new Set(contextLayers.map(L => L.section))].sort((a, b) => SECTION_ORDER.indexOf(a) - SECTION_ORDER.indexOf(b));
    const secTitle = sec => tr(contextLayers.find(L => L.section === sec), 'section');
    panel.innerHTML = `<nav class="jump" aria-label="${t('Context layers')}">${sections.map(sec => `
      <button data-sec="${esc(sec)}" title="${esc(secTitle(sec))}" aria-label="${esc(secTitle(sec))}">${sectionIcon(sec)}</button>`).join('')}</nav>` +
      sections.map(sec => `<h2 class="section" id="sec-${sec.replace(/\W+/g, '-')}">${sectionIcon(sec)}${esc(secTitle(sec))}</h2><div class="layers">${contextLayers.filter(L => L.section === sec).map(L => `
      <button class="layer" data-id="${L.id}">
        <b>${esc(tr(L, 'title'))}</b><span class="n">${fmt(L.count)}</span><span class="era">${esc(tr(L, 'era'))}</span>
      </button>`).join('')}</div>`).join('');
    panel.insertAdjacentHTML('beforeend', `<p class="contribute"><a href="https://github.com/alexbarakov/amsterdam-by-building/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener">${t('Add a layer on GitHub')}</a></p>`);
    panel.querySelectorAll('.jump button').forEach(b => b.onclick = () =>
      panel.querySelector(`#sec-${b.dataset.sec.replace(/\W+/g, '-')}`).scrollIntoView({ behavior: 'smooth', block: 'start' }));
    panel.querySelectorAll('.layer').forEach(b => b.onclick = () => setLayer(contextLayers.find(l => l.id === b.dataset.id)));
  } else {
    panel.innerHTML = `<button class="back">${t('All context layers')}</button>
      <h2 class="layer-title">${sectionIcon(activeLayer.section)}${esc(tr(activeLayer, 'title'))}</h2><p class="layer-era">${esc(tr(activeLayer, 'era'))}</p>${layerDetail(activeLayer)}`;
    panel.querySelector('.back').onclick = () => setLayer(null);
    panel.querySelectorAll('.story').forEach(b => b.onclick = () => {
      const n = activeLayer.notes[b.dataset.bag];
      collapsePanelOnPhone();
      flyTo(n.at[0], n.at[1], () => {
        const gid = gidOf(b.dataset.bag);
        if (gid >= 0) pinCard(gid);
      });
    });
    panel.querySelectorAll('.swatch').forEach(b => b.onclick = () => {
      groupOn[b.dataset.bit] = groupOn[b.dataset.bit] === false;
      setLayer(activeLayer);
    });
  }
}

function layerDetail(L) {
  const groups = L.groups.length > 1 ? `<div class="swatches">${L.groups.map((g, i) => `
    <button class="swatch" data-bit="${g.bit}" aria-pressed="${groupOn[g.bit] !== false}">
      <i style="background:${GROUP_COLORS[i]}"></i><span>${esc(tr(g, 'label'))}</span><span class="n">${fmt(g.count)}</span>
    </button>`).join('')}</div>` : '';
  // One line per story: a building made of several BAG parts carries the same note on each.
  const seenName = new Set();
  const named = Object.entries(L.notes || {}).filter(([, n]) => n.name && n.at && !seenName.has(n.name) && seenName.add(n.name));
  const stories = named.length ? `<h2 class="section">${t('Buildings and their stories')}</h2><ul class="stories">${named.map(([bag, n]) => `
    <li><button class="story" data-bag="${bag}"><b>${esc(tr(n, 'name'))}</b><span>${esc(tr(n, 'story'))}</span></button></li>`).join('')}</ul>` : '';
  return `<div class="layer-detail"><p>${esc(tr(L, 'text'))}</p>${groups}${stories}
    ${L.caveat ? `<p class="caveat">${esc(tr(L, 'caveat'))}</p>` : ''}
    <a href="${L.source.url}" target="_blank" rel="noopener">${esc(tr(L.source, 'label'))}</a></div>`;
}

function setLayer(L) {
  if (L) uniforms.uLayerAt.value = performance.now() / 1000;
  activeLayer = L;
  const bits = Array(MAX_GROUPS).fill(-1);
  if (L) L.groups.forEach((g, i) => { if (i < MAX_GROUPS && groupOn[g.bit] !== false) bits[i] = g.bit; });
  uniforms.uGroupBit.value = bits;
  renderPanel(); drawHist();
}

document.querySelectorAll('.modes button[data-mode]').forEach(b => b.onclick = () => {
  uniforms.uMode.value = +b.dataset.mode;
  document.querySelectorAll('.modes button[data-mode]').forEach(x => x.setAttribute('aria-pressed', x === b));
  const bits = Array(MAX_GROUPS).fill(-1);
  if (activeLayer) activeLayer.groups.forEach((g, i) => { if (groupOn[g.bit] !== false) bits[i] = g.bit; });
  uniforms.uGroupBit.value = bits;
  if (uniforms.uMode.value === MODE.layers && activeLayer) uniforms.uLayerAt.value = performance.now() / 1000;
  // On a phone the sheet opens only when there is a choice to make: a layer to pick.
  if (!phone.matches || (uniforms.uMode.value === MODE.layers && !activeLayer)) setCollapsed(false);
  renderPanel(); drawHist();
});

// ---------- Timeline ----------
const hist = document.getElementById('hist');
const hctx = hist.getContext('2d');
const T1 = config.yearMax + 1;
const years = Object.entries(config.histogram).map(([y, v]) => [+y, v]);
const yMax = Math.max(...years.map(([, v]) => v.reduce((a, b) => a + b, 0)));
const xOf = y => (y - T0) / (T1 - T0) * hist.clientWidth;
const yearOf = x => Math.round(T0 + x / hist.clientWidth * (T1 - T0));

function layerGroupsShown() {
  if (uniforms.uMode.value !== MODE.layers || !activeLayer) return [];
  return activeLayer.groups.map((g, i) => ({ ...g, color: GROUP_COLORS[i] })).filter(g => groupOn[g.bit] !== false);
}

function visibleCount() {
  const Y = uniforms.uYear.value;
  const shown = layerGroupsShown();
  if (shown.length) return shown.reduce((n, g) => n + Object.entries(g.years).reduce((m, [y, c]) => m + (+y <= Y ? c : 0), 0), 0);
  let n = 0;
  for (const [y, v] of years) if (y <= Y) v.forEach((c, i) => { if (uniforms.uMode.value !== MODE.period || maskTarget[i]) n += c; });
  return n;
}

function drawHist() {
  const w = hist.clientWidth, h = hist.clientHeight, dpr = devicePixelRatio;
  hist.width = w * dpr; hist.height = h * dpr;
  hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  hctx.clearRect(0, 0, w, h);
  const plotH = h - 20, bw = Math.max(1, w / (T1 - T0));
  const Y = uniforms.uYear.value, Yf = uniforms.uYearFrom.value;
  const shown = layerGroupsShown();
  const bar = (y, bh, top, color, on) => {
    hctx.fillStyle = color;
    hctx.globalAlpha = on ? (y <= Yf ? 0.3 : 1) : 0.18;
    hctx.fillRect(xOf(y), top - bh, bw, bh);
  };
  if (shown.length) {
    // Layer mode: the city in grey behind, the layer's own buildings in its colours.
    for (const [y, v] of years) {
      const bh = Math.sqrt(v.reduce((a, b) => a + b, 0) / yMax) * (plotH - 6);
      bar(y, bh, plotH, '#b9c0c4', false);
    }
    // Stack the groups per year; the stack's total height follows sqrt(total), split in proportion.
    const total = {};
    for (const g of shown) for (const [y, c] of Object.entries(g.years)) total[y] = (total[y] || 0) + c;
    const lMax = Math.max(1, ...Object.values(total));
    const stack = {};
    for (const g of shown) for (const [ys, c] of Object.entries(g.years)) {
      const y = +ys, full = Math.sqrt(total[ys] / lMax) * (plotH - 6) * 0.9, bh = full * c / total[ys];
      bar(y, bh, plotH - (stack[y] || 0), g.color, y <= Y);
      stack[y] = (stack[y] || 0) + bh;
    }
  } else {
    for (const [y, v] of years) {
      let top = plotH;
      v.forEach((c, i) => {
        if (!c) return;
        const bh = Math.sqrt(c / yMax) * (plotH - 6);
        const masked = uniforms.uMode.value === MODE.period && !maskTarget[i];
        bar(y, bh, top, periods[i].color, !masked && y <= Y);
        top -= bh;
      });
    }
  }
  hctx.globalAlpha = 1;
  hctx.fillStyle = '#5d6266';
  hctx.font = `500 11px ${THEME.font}`;
  const step = w < 500 ? 200 : 100;
  for (let y = Math.ceil(T0 / step) * step; y <= T1; y += step) hctx.fillText(y, Math.min(w - 28, Math.max(0, xOf(y) - 13)), h - 4);
  hctx.fillStyle = '#000';
  hctx.fillRect(xOf(Y) - 1, 0, 2, plotH);
  if (Yf >= T0) { hctx.fillStyle = '#5d6266'; hctx.fillRect(xOf(Yf) - 0.5, 0, 1, plotH); }
  // at the end of the timeline the map shows the city as it stands, not a year that reads like a date
  document.getElementById('year').textContent = Y >= config.yearMax ? t('Today') : Math.round(Y);
  document.getElementById('count').textContent = fmt(visibleCount());
}

let handle = null;
hist.addEventListener('pointerdown', e => {
  hist.setPointerCapture(e.pointerId);
  const x = e.offsetX;
  handle = Math.abs(x - xOf(uniforms.uYearFrom.value)) < Math.abs(x - xOf(uniforms.uYear.value)) ? 'uYearFrom' : 'uYear';
  moveHandle(x);
  stopPlay();
});
hist.addEventListener('pointermove', e => handle && moveHandle(e.offsetX));
hist.addEventListener('pointerup', () => handle = null);
function moveHandle(x) {
  const y = Math.max(T0, Math.min(config.yearMax, yearOf(x)));
  if (handle === 'uYear') uniforms.uYear.value = Math.max(y, uniforms.uYearFrom.value + 1);
  else uniforms.uYearFrom.value = Math.min(y, uniforms.uYear.value - 1);
  drawHist();
}

// The film: quickly through the sparse centuries, then slowly through the dense ones. A pause leaves the houses that
// were being built half done; stopPlay ends the film and shows the year as it stood.
let playing = false, filmAt = 0, filmFrom = 0, filmTo = 1, speed = 1;
const playBtn = document.getElementById('play');
const playIcon = document.getElementById('play-icon');
const DURATION = (+new URLSearchParams(location.search).get('film') || 30) * 1000; // ?film=6 for a short film
const SPEEDS = [1, 2, 0.25, 0.5];
const playYear = f => f < SLOW_FROM ? T0 + (PIVOT - T0) * (f / SLOW_FROM) : PIVOT + (config.yearMax - PIVOT) * ((f - SLOW_FROM) / (1 - SLOW_FROM));
const filmOf = y => y < PIVOT ? SLOW_FROM * (y - T0) / (PIVOT - T0) : SLOW_FROM + (1 - SLOW_FROM) * (y - PIVOT) / (config.yearMax - PIVOT);
// Where a step stops: at the end of every period.
const STOPS = [T0, ...periods.map(p => p.to).filter(y => y > T0 && y < config.yearMax), config.yearMax];
function playLook() {
  playIcon.setAttribute('d', playing ? 'M4 2.5h3v11H4zM9 2.5h3v11H9z' : 'M4 2.5v11l9-5.5z');
  playBtn.setAttribute('aria-label', t(playing ? 'Pause' : "Play the city's growth"));
  const label = (sel, text) => { const b = document.querySelector(sel); b.setAttribute('aria-label', text); b.title = text; };
  label('#film-back', t('Back one period')); label('#film-on', t('Build the next period')); label('#film-speed', `${t('Speed')}: ${speed}×`);
  document.getElementById('film-speed').textContent = `${{ 0.25: '¼', 0.5: '½' }[speed] || speed}×`;
}
function startPlay(until = config.yearMax) {
  builder?.end();
  if (!uniforms.uFilm.value.y) {     // not a pause: from the year on show, or from the start
    if (uniforms.uYear.value >= config.yearMax) uniforms.uYear.value = T0;
    filmAt = filmFrom = filmOf(uniforms.uYear.value);
  }
  playing = true; filmTo = filmOf(until);
  playLook();
}
function pausePlay() { playing = false; playLook(); }
function stopPlay() {
  builder?.end();
  playing = false;
  uniforms.uFilm.value.y = 0;
  uniforms.uYear.value = Math.round(uniforms.uYear.value);
  playLook();
}
function stepFilm(ms) {
  filmAt = Math.min(filmTo, filmAt + ms * speed / DURATION);
  uniforms.uYear.value = playYear(filmAt);
  // A house takes about 2.4 s on screen, longer in a slow film. At the start of a film that grows from nothing, or the
  // houses of the next years would stand half built at once.
  uniforms.uFilm.value.set(filmAt, Math.max(1e-5, Math.min(2400 * Math.sqrt(speed) / DURATION, filmAt - filmFrom)));
  if (filmAt >= filmTo) stopPlay();
  drawHist();
}
playBtn.onclick = () => playing ? pausePlay() : startPlay();
document.getElementById('film-on').onclick = () => {
  const Y = uniforms.uYear.value >= config.yearMax ? T0 : uniforms.uYear.value;
  startPlay(STOPS.find(y => y > Y + 0.5));
};
document.getElementById('film-back').onclick = () => {
  stopPlay();
  uniforms.uYear.value = STOPS.findLast(y => y < uniforms.uYear.value) ?? T0;
  drawHist();
};
document.getElementById('film-speed').onclick = () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; playLook(); };

// ---------- Loop ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  drawHist();
}
addEventListener('resize', resize);
function applyStaticText() {
  document.documentElement.lang = LANG;
  document.querySelector('.dek').textContent = t('Every building standing today, by age and historical context.');
  document.querySelector('.about-open').textContent = t('About');
  document.querySelectorAll('[data-lang-block]').forEach(a => { a.hidden = a.dataset.langBlock !== LANG; });
  document.querySelectorAll('.modes button[data-mode]').forEach(b => { b.textContent = t(b.dataset.label); });
  document.querySelector('.quests-open span').textContent = t('Quests');
  document.querySelector('.tally-count').childNodes[1].textContent = ' ' + t('buildings');
  document.querySelector('.howto').textContent = t('Drag to turn. Right-drag or Shift-drag to move. Scroll to zoom. Press / to search.');
  const ld = document.getElementById('loading'); if (ld.firstChild) ld.firstChild.textContent = t('Building the city') + ' ';
  playLook();
  document.querySelectorAll('.lang [data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === LANG));
  sheetHandle.textContent = t(panelEl.classList.contains('collapsed') ? 'Show legend' : 'Hide legend');
}
document.querySelectorAll('.modes button[data-mode]').forEach(b => { b.dataset.label = b.textContent.trim(); });
const about = document.getElementById('about');
document.querySelector('.about-open').onclick = () => about.showModal();
about.querySelector('.about-close').onclick = () => about.close();
about.addEventListener('click', e => { if (e.target === about) about.close(); });

function setLang(l) {
  LANG = l;
  try { localStorage.setItem('lang', l); } catch {}
  const u = new URL(location.href); u.searchParams.set('lang', l); try { history.replaceState(null, '', u); } catch {}   // refused in a sandboxed frame
  applyStaticText(); renderPanel(); drawHist();
  ctx.languageChanged.forEach(f => f());
  if (pinnedGid >= 0) pinCard(pinnedGid); else if (pinnedPlace) pinPlace(pinnedPlace);
  if (quest && !questEl.hidden && !questEl.classList.contains('done')) renderQuest();
  if (questsDlg.open) renderQuestList();
}
document.querySelectorAll('.lang [data-lang]').forEach(b => b.onclick = () => setLang(b.dataset.lang));
applyStaticText();
renderPanel();
resize();
document.fonts?.ready.then(drawHist);

// ---------- Surroundings and the way of moving around ----------
// What this page shares with the modules: surroundings.js draws what stands between the buildings, navigate.js adds the
// keyboard and the search, experience.js is the part that differs from one design of this page to another.
const ctx = {
  THREE, THEME, scene, camera, controls, renderer, canvas, uniforms, config, periods, phone, meshes, water, land, attrs,
  t, tr, esc, fmt, link, L10, lang: () => LANG, addText: nl => Object.assign(NL_UI, nl),
  building, periodOf, flyTo, goHome, pinCard, pick, gidOf, setModeNamed, collapsePanelOnPhone, wikiOf: gid => wiki[building(gid).wk], nameOf: gid => { const w = wiki[building(gid).wk]; return w?.label ? tr(w, 'label') : ''; }, pinned: () => pinnedGid,
  startPlay, stopPlay, questing: () => !!quest, cardsLocked,
  toLatLon, labels, frames: [], languageChanged: [], onPin: [], pinPlace, cardSize: s => cards.size(s), held: false, noHover: false, viewDistance: null,
};
const surroundings = ctx.surroundings = createSurroundings(ctx);
ctx.nearby = createNearby(ctx);
cards = createCards(ctx, card);
builder = createBuilder(ctx, card);
ctx.navigator = createNavigator(ctx);
startExperience(ctx);
if (config.demo) document.body.insertAdjacentHTML('beforeend', `<p class="demo-note">${t('Stand-in data: construction years and energy labels are invented.')}</p>`);

let frame = 0, before = performance.now(), last = before;
renderer.setAnimationLoop(now => {
  frame++;
  const dt = Math.min(0.1, Math.max(0, (now - before) / 1000)); before = now;
  if (!ctx.held) stepFlight(now);
  uniforms.uNow.value = now / 1000;
  uniforms.uMask.value = maskTarget;
  if (!ctx.held) controls.update();
  for (const f of ctx.frames) f(now, dt);
  // How far one looks: fog and street names follow it. Down in the street that is more than the distance to the target.
  const dist = ctx.viewDistance ?? camera.position.distanceTo(controls.target);
  uniforms.uFog.value.set(dist * 1.6, dist * 4);
  if (frame % 6 === 0) updateLabels(dist);
  if (playing) stepFilm(Math.min(500, now - last));
  last = now;
  if (pointer && !dragging && !ctx.held && !ctx.noHover && frame % 3 === 0) {
    const gid = pick(pointer[0], pointer[1]);
    uniforms.uHover.value = gid;
    showCard(gid);
  }
  renderer.render(scene, camera);
});


window.__dbg = { ctx, builder, pausePlay, stepFilm, get film() { return { playing, filmAt, filmTo, speed }; }, surroundings, pick, uniforms, camera, controls, setLayer, layers, pinCard, showCard, building, labelGroup, labels, flyTo, startPlay, gidOf, questClick, startQuest, get quests() { return quests; } };
