// The bicycle and the boat, built from a few simple shapes, and the one who rides them.
export function createVehicle(ctx) {
  const { THREE, uniforms, surroundings: S } = ctx;
  const mats = {};
  const mat = c => mats[c] ||= new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uC: { value: new THREE.Color(c) } },
    vertexShader: 'uniform vec3 uC; uniform float uDay; out vec3 vC; out vec3 vN; out vec3 vWorld; void main() { vC = uC * mix(2.4, 1.0, uDay); vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: S.standMat.fragmentShader,
  });
  const add = (parent, g, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(g, mat(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.frustumCulled = false; parent.add(m); return m; };
  // A bar between two points (x sideways, y up, z forward).
  const bar = (parent, a, b, r, c) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), m = add(parent, new THREE.CylinderGeometry(r, r, A.distanceTo(B), 7), c);
    m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); return m;
  };
  const root = new THREE.Group(), lean = new THREE.Group(), bike = new THREE.Group(), boat = new THREE.Group(), rider = new THREE.Group();
  root.add(lean); lean.add(bike, boat, rider);
  const BLACK = '#23262d', RED = '#d8202a', SKIN = '#e8b48c', COAT = '#f2a21b', JEANS = '#2f5d95', WOOD = '#9a6330';

  // An omafiets: upright, black, with a crate in front.
  const wheels = [-0.56, 0.56].map(z => { const w = new THREE.Group(); w.position.set(0, 0.36, z); bike.add(w);
    add(w, new THREE.TorusGeometry(0.33, 0.035, 6, 22), BLACK, 0, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 4; i++) add(w, new THREE.BoxGeometry(0.012, 0.64, 0.012), '#b8bec6', 0, 0, 0, i * Math.PI / 4); return w; });
  bar(bike, [0, 0.36, -0.56], [0, 0.34, -0.05], 0.022, BLACK); bar(bike, [0, 0.34, -0.05], [0, 0.95, -0.24], 0.024, BLACK);
  bar(bike, [0, 0.34, -0.05], [0, 0.88, 0.42], 0.026, BLACK); bar(bike, [0, 0.36, -0.56], [0, 0.82, -0.2], 0.018, BLACK);
  bar(bike, [0, 0.36, 0.56], [0, 1.1, 0.36], 0.024, BLACK); bar(bike, [-0.27, 1.14, 0.2], [0.27, 1.14, 0.2], 0.018, BLACK); bar(bike, [0, 1.1, 0.36], [0, 1.14, 0.2], 0.018, BLACK);
  add(bike, new THREE.BoxGeometry(0.2, 0.07, 0.28), WOOD, 0, 0.98, -0.25);
  add(bike, new THREE.BoxGeometry(0.42, 0.26, 0.32), RED, 0, 0.98, 0.62);
  add(bike, new THREE.BoxGeometry(0.05, 0.05, 0.04), RED, 0, 0.62, -0.9);
  // The headlight throws a pool of light on the road after dark.
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(7, 15).rotateX(-Math.PI / 2).translate(0, 0, 8.2), new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'out vec2 vP; void main() { vP = vec2(position.x / 3.5, (position.z - 0.7) / 15.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uDay; in vec2 vP; out vec4 o; void main() { float w = 0.22 + 0.75 * vP.y; float a = smoothstep(1.0, 0.0, abs(vP.x) / w) * smoothstep(0.0, 0.12, vP.y) * pow(1.0 - vP.y, 0.8); o = vec4(vec3(1.0, 0.86, 0.55) * a * 0.75 * (1.0 - uDay), 1.0); }',
  }));
  beam.frustumCulled = false; beam.renderOrder = -1; beam.position.y = 0.05; root.add(beam);
  const crank = new THREE.Group(); crank.position.set(0, 0.34, -0.05); bike.add(crank);
  add(crank, new THREE.BoxGeometry(0.03, 0.34, 0.03), '#b8bec6');

  // A sloop with its bow forward.
  const hull = new THREE.Shape(); hull.moveTo(-0.8, -2.2); hull.lineTo(0.8, -2.2); hull.quadraticCurveTo(1.15, 0.6, 0, 2.7); hull.quadraticCurveTo(-1.15, 0.6, -0.8, -2.2);
  const up = g => { g.rotateX(Math.PI / 2); return g; };
  add(boat, up(new THREE.ExtrudeGeometry(hull, { depth: 0.75, bevelEnabled: false })), '#0b4ea2', 0, 0.62);
  add(boat, up(new THREE.ExtrudeGeometry(hull, { depth: 0.08, bevelEnabled: false })), '#f7f3ea', 0, 0.7).scale.set(1.04, 1, 1.02);
  const deck = add(boat, up(new THREE.ExtrudeGeometry(hull, { depth: 0.02, bevelEnabled: false })), WOOD, 0, 0.72); deck.scale.set(0.8, 1, 0.82);
  add(boat, new THREE.BoxGeometry(1.3, 0.2, 0.4), '#f7f3ea', 0, 0.86, -0.55); add(boat, new THREE.BoxGeometry(1.1, 0.2, 0.4), '#f7f3ea', 0, 0.86, 0.6);
  add(boat, new THREE.BoxGeometry(0.34, 0.6, 0.28), BLACK, 0, 0.75, -2.3);

  // The rider: an orange coat, seen from Zuid to Noord.
  const body = new THREE.Group(); rider.add(body);
  add(body, new THREE.CapsuleGeometry(0.17, 0.36, 4, 10), COAT, 0, 0.36, 0.03, 0.1); add(body, new THREE.SphereGeometry(0.135, 14, 10), SKIN, 0, 0.82, 0.07);
  add(body, new THREE.SphereGeometry(0.145, 14, 8, 0, 6.3, 0, 1.75), '#5a3a22', 0, 0.845, 0.045);
  const scarf = add(body, new THREE.BoxGeometry(0.1, 0.05, 0.6), RED, 0.05, 0.63, -0.36); add(body, new THREE.TorusGeometry(0.12, 0.045, 6, 12), RED, 0, 0.65, 0.05, Math.PI / 2);
  for (const s of [-1, 1]) { const a = new THREE.Group(); body.add(a); bar(a, [0.19 * s, 0.54, 0.05], [0.25 * s, 0.24, 0.43], 0.055, COAT); add(a, new THREE.SphereGeometry(0.06, 8, 6), SKIN, 0.25 * s, 0.23, 0.45); }
  const legs = [-1, 1].map(s => { const thigh = bar(rider, [0, 0, 0], [0, 0.42, 0], 0.075, JEANS), shin = bar(rider, [0, 0, 0], [0, 0.42, 0], 0.06, JEANS), shoe = add(rider, new THREE.BoxGeometry(0.09, 0.07, 0.24), '#ffffff'); return { s, thigh, shin, shoe }; });
  const UP = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const place = (m, p, q) => { m.position.copy(p).add(q).multiplyScalar(0.5); m.scale.y = p.distanceTo(q) / 0.42; m.quaternion.setFromUnitVectors(UP, c.copy(q).sub(p).normalize()); };

  // Foam behind the boat and rings where it lands.
  const rings = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 28), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; m.userData.age = 9; m.renderOrder = 1; ctx.scene.add(m); return m; });
  let next = 0, foam = 0, spin = 0, pedal = 0, hop = 0;
  const splash = (x, z, size) => { const r = rings[next++ % rings.length]; r.position.set(x, 0.25, z); r.userData = { age: 0, size }; r.visible = true; };
  root.visible = false; ctx.scene.add(root);
  return {
    root,
    launch(x, z) { hop = 1; for (let i = 0; i < 4; i++) splash(x + Math.sin(i * 1.6) * 1.2, z + Math.cos(i * 1.6) * 1.2, 3 + i * 1.4); },
    land() { hop = 1; },
    update(R, dt, now) {
      root.position.set(R.x, 0, R.z); root.rotation.y = R.heading;
      bike.visible = !R.boat; boat.visible = R.boat;
      hop = Math.max(0, hop - dt * 2.2);
      const bob = R.boat ? Math.sin(now / 420) * 0.06 - 0.12 : 0;
      lean.position.y = bob + Math.sin(hop * Math.PI) * 0.9;
      lean.rotation.z = -R.steer * Math.min(1, Math.abs(R.speed) / 8) * (R.boat ? -0.12 : 0.3);
      lean.rotation.x = R.boat ? -Math.min(0.12, Math.abs(R.speed) * 0.009) : 0;
      spin += R.speed * dt / 0.36; wheels.forEach(w => { w.rotation.x = spin; });
      pedal += R.speed * dt * 0.85; crank.rotation.x = pedal;
      rider.position.set(0, R.boat ? 0.97 : 1.03, R.boat ? -0.55 : -0.25);
      scarf.rotation.x = 0.35 - Math.min(0.4, Math.abs(R.speed) * 0.03) + Math.sin(now / 70) * 0.07;
      legs.forEach(l => {
        a.set(0.1 * l.s, 0.03, 0.03);
        if (R.boat) b.set(0.13 * l.s, -0.24, 0.52); else { const t = pedal + (l.s > 0 ? Math.PI : 0); b.set(0.1 * l.s, -0.69 + Math.cos(t) * 0.17 + 0.05, 0.2 + Math.sin(t) * 0.17); }
        l.shoe.position.copy(b).add(c.set(0, -0.02, 0.05));
        const knee = new THREE.Vector3(0.12 * l.s, (a.y + b.y) / 2 + 0.12, Math.max(a.z, b.z) + 0.2);
        place(l.thigh, a, knee); place(l.shin, knee, b);
      });
      if (R.boat && Math.abs(R.speed) > 2 && (foam += dt * Math.abs(R.speed)) > 3.4) { foam = 0; splash(R.x - Math.sin(R.heading) * 2.4, R.z - Math.cos(R.heading) * 2.4, 2.2); }
      for (const r of rings) { if (!r.visible) continue; const u = r.userData; u.age += dt / 1.5; if (u.age >= 1) { r.visible = false; continue; } r.scale.setScalar(0.4 + u.size * u.age); r.material.opacity = 0.6 * (1 - u.age); }
    },
  };
}
