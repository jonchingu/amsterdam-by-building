// The hour of the day: where the sun stands, the colour of the air, the shadows on the ground and the street lamps.
export function createDaylight(ctx) {
  const { THREE, THEME, scene, camera, controls, renderer, uniforms, meshes, surroundings: S } = ctx;
  const CAST = 2;                                   // the layer of everything that throws a shadow
  const D = { hour: 15, layer: CAST };
  const size = ctx.phone.matches ? 1024 : 2048;
  const target = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size, THREE.UnsignedIntType) });
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  uniforms.uShadow.value = blank;
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 5000);
  eye.layers.set(CAST);
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  // ---------- Sky ----------
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.BackSide, depthTest: false, depthWrite: false,
    uniforms: { ...uniforms, uTop: { value: new THREE.Color('#5fb4e6') } },
    vertexShader: 'out vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * viewMatrix * vec4(position * 100.0 + cameraPosition, 1.0); }',
    fragmentShader: `precision highp float; uniform vec3 uTop, uFogColor, uSun; uniform float uDay, uWarm, uNow; in vec3 vDir; out vec4 outColor;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec3 d = normalize(vDir); float y = max(d.y, 0.0);
        vec3 c = mix(uFogColor, uTop, pow(y, 0.55));
        float s = max(dot(d, uSun), 0.0);
        c = mix(c, mix(vec3(0.95, 0.96, 1.0), vec3(1.0, 0.93, 0.72), uDay), smoothstep(0.9990, 0.9994, s) + 0.35 * pow(s, 60.0) * uDay);
        vec2 q = d.xz / (y + 0.12) * 1.6 + uNow * 0.004;
        float cloud = smoothstep(0.56, 0.74, n(q) * 0.65 + n(q * 2.3) * 0.35) * smoothstep(0.03, 0.2, y);
        c = mix(c, mix(vec3(0.20, 0.25, 0.42), mix(vec3(1.0), vec3(1.0, 0.82, 0.70), uWarm), uDay), cloud * 0.85);
        c += step(0.9975, h(floor(d.xz / (y + 0.3) * 160.0))) * (1.0 - uDay) * (1.0 - cloud) * step(0.1, y);
        outColor = vec4(c, 1.0);
      }`,
  }));
  dome.renderOrder = -20; dome.frustumCulled = false; scene.add(dome);

  // ---------- Street lamps, lit after dark ----------
  let lamps = null;
  S.ready(() => {
    const p = S.data.props.lamp || [], pos = new Float32Array(p.length / 2 * 3);
    for (let i = 0; i < p.length; i += 2) { pos[i * 1.5] = p[i]; pos[i * 1.5 + 1] = 4.5; pos[i * 1.5 + 2] = p[i + 1]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    lamps = new THREE.Points(g, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform vec2 uFog; out float vA; void main() { vec4 v = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(5200.0 / -v.z, 3.0, 90.0); vA = 1.0 - smoothstep(uFog.x, uFog.y, -v.z); }',
      fragmentShader: 'precision highp float; uniform float uDay; in float vA; out vec4 outColor; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; outColor = vec4(vec3(1.0, 0.78, 0.45) * (pow(1.0 - r, 2.5) + smoothstep(0.22, 0.12, r)) * vA * (1.0 - uDay), 1.0); }',
    }));
    lamps.frustumCulled = false; lamps.renderOrder = 5; lamps.visible = uniforms.uDay.value < 0.95; scene.add(lamps);
  });

  // ---------- The hour ----------
  const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let dirty = true;
  D.set = hour => {
    D.hour = hour;
    // A midsummer day, simplified: up at five, in the south at half past one, down at ten.
    const swing = (hour - 13.5) / 8.5, high = Math.cos(swing * Math.PI / 2) * 58, deg = Math.PI / 180;
    const day = smooth(-3, 8, high), warm = 1 - smooth(6, 34, high);
    const el = Math.max(day > 0.3 ? 7 : 35, high) * deg, az = day > 0.3 ? swing * 105 * deg : -50 * deg;   // az: 0 south, + west
    uniforms.uSun.value.set(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    uniforms.uDay.value = day; uniforms.uWarm.value = warm;
    uniforms.uFogColor.value.copy(mix('#1b2747', mix(THEME.sky, '#ffd2a3', warm * 0.85), day));
    dome.material.uniforms.uTop.value.copy(mix('#0a1230', mix('#5fb4e6', '#7f8fd0', warm), day));
    renderer.setClearColor(uniforms.uFogColor.value, 1);
    if (lamps) lamps.visible = day < 0.95;
    dirty = true;
  };

  // ---------- Shadows ----------
  // One shadow map around the middle of the view, redrawn when the view, the hour or the year has moved enough.
  const at = new THREE.Vector3(1e9, 0, 0), centre = new THREE.Vector3(), m = new THREE.Matrix4();
  let span = 0, year = 0, idle = 0, tiles = 0;
  D.moving = [];                                    // things that throw a shadow as they move
  D.cast = o => o.traverse(c => c.layers.enable(CAST));
  D.update = (focus, dist) => {
    const want = Math.min(1500, Math.max(110, dist * 0.95));
    if (dist > 4200) { uniforms.uShadowOn.value = 0; return; }
    const y = uniforms.uYear.value;
    idle++;
    if (!(dirty || Math.abs(want - span) > span * 0.12 || at.distanceTo(focus) > span * 0.12 || (y !== year && idle > 3) || (tiles !== meshes.length && idle > 20) || (D.moving.length && idle > 1) || idle > 90)) return;
    dirty = false; idle = 0; year = y; span = Math.abs(want - span) > span * 0.12 ? want : span; at.copy(focus);
    if (tiles !== meshes.length) { tiles = meshes.length; meshes.forEach(o => o.layers.enable(CAST)); }
    S.treeGroup.children.forEach(o => o.layers.enable(CAST));
    eye.left = eye.bottom = -span; eye.right = eye.top = span; eye.updateProjectionMatrix();
    eye.up.set(0, 1, 0); centre.copy(focus); centre.y = 0;
    eye.position.copy(uniforms.uSun.value).multiplyScalar(2200).add(centre); eye.lookAt(centre); eye.updateMatrixWorld();
    // Step by whole texels, so that edges do not crawl while the view glides.
    const step = 2 * span / size; m.copy(eye.matrixWorldInverse); const o = new THREE.Vector3().applyMatrix4(m);
    eye.translateX(((o.x % step) + step) % step * -1); eye.translateY(((o.y % step) + step) % step * -1); eye.updateMatrixWorld();
    uniforms.uShadow.value = blank; uniforms.uShadowOn.value = 0;
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, eye); renderer.setRenderTarget(null);
    uniforms.uShadowM.value.copy(bias).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    uniforms.uShadow.value = target.depthTexture; uniforms.uShadowOn.value = 1;
  };
  D.set(D.hour);
  return D;
}
