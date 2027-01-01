// Dibuja la montaña: islas, caminos, puentes, pasto, rocas, nubes y cielo.
import * as THREE from '../vendor/three.js';
import { S0, S1, FINISH, GAPS, BRIDGE_W, RAMPS, ROCKS, ROLLERS, LLAMAS, PICKUPS, PATHS, place, heading, baseY, terrain, ground, edge, pathInside, pathD, gapAt, fbm, noise, rng, clamp, lerp, smooth } from './track.js';
import { paint, merge } from './rider.js';
const HORIZON = new THREE.Color('#bcd2e4'), V = THREE.Vector3;
export const SUN = new V(-.55, .62, -.42).normalize();
const time = { value: 0 }, eye = { value: new V() };

function noiseTexture() {
  const n = 256, d = new Uint8Array(n * n * 4), R = rng(3);
  const layer = f => { const g = Array.from({ length: f * f }, R); return (x, y) => { x = x / n * f; y = y / n * f; const i = x | 0, j = y | 0; let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const G = (a, b) => g[(b % f) * f + a % f]; return lerp(lerp(G(i, j), G(i + 1, j), u), lerp(G(i, j + 1), G(i + 1, j + 1), u), v); }; };
  const A = [4, 8, 16, 32, 64].map(layer), B = [32, 64, 128].map(layer), C = [6, 12, 24, 48].map(layer);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4; let a = 0, w = .5; for (const f of A) { a += f(x, y) * w; w *= .5; } let c = 0; w = .55; for (const f of C) { c += (1 - Math.abs(f(x, y) * 2 - 1)) * w; w *= .5; }
    d[i] = clamp((a - .2) * 1.65, 0, 1) * 255; d[i + 1] = (B[0](x, y) * .45 + B[1](x, y) * .33 + B[2](x, y) * .22) * 255; d[i + 2] = clamp(c, 0, 1) * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

function groundMaterial(tex) {
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = s => {
    s.uniforms.uN = { value: tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aInfo; attribute vec2 aUv; varying vec2 vI; varying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvI=aInfo; vU=aUv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uN; varying vec2 vI; varying vec2 vU;')
      .replace('#include <color_fragment>', `
        vec3 a=texture2D(uN,vU*.021).rgb, b=texture2D(uN,vU*.17).rgb, c=texture2D(uN,vU*.61).rgb;
        vec3 grass=mix(vec3(.10,.17,.035),vec3(.36,.31,.10),smoothstep(.25,.8,a.r*.7+b.r*.35))*(.55+.75*b.g)*(.75+.5*c.g);
        grass=mix(grass,vec3(.27,.20,.12)*(.6+.7*c.g),smoothstep(.62,.85,b.b*a.g*1.55));
        vec3 dirt=mix(vec3(.30,.19,.115),vec3(.56,.41,.27),b.r)*(.68+.55*c.r);
        dirt=mix(dirt,vec3(.40,.37,.34)*(.7+.6*c.g),smoothstep(.70,.95,c.b*(.55+.6*b.g))*.4);
        float e=vI.x+(b.r-.5)*1.1+(c.g-.5)*.9;
        float rut=smoothstep(.9,1.9,vI.x); dirt*=mix(.78,1.,smoothstep(-.1,.9,e)); dirt*=mix(1.,1.1,rut);
        vec3 col=mix(grass,dirt,smoothstep(-.12,.3,e));
        vec3 rb=texture2D(uN,vU*vec2(.035,.012)).rgb, rc=texture2D(uN,vU*vec2(.16,.05)).rgb;
        vec3 rock=mix(vec3(.17,.155,.145),vec3(.47,.43,.385),rb.r*.6+rc.b*.45)*(.55+.7*rc.g);
        rock=mix(rock,vec3(.16,.20,.07),smoothstep(.55,.8,rb.g+.25-vI.y*.25)*.6*step(vI.y,1.6));
        diffuseColor.rgb*=mix(col,rock,clamp(vI.y,0.,1.));`);
  };
  return m;
}

// Isla continua: superficie, acantilados y parte inferior
function buildIslands(scene, mat) {
  const bounds = [S0, ...GAPS.flatMap(g => [g.a, g.b]), S1], TOP = 88, SK = [[1.03, 2.5], [1.0, 9], [.9, 22], [.66, 42], [.34, 66], [.06, 92]], W = TOP + 1 + SK.length * 2, P = {};
  const depthAt = f => { const t = clamp(f, 0, 1); for (let i = SK.length - 1; i > 0; i--) if (t <= SK[i - 1][0]) return lerp(SK[i][1], SK[i - 1][1], clamp((t - SK[i][0]) / (SK[i - 1][0] - SK[i][0] || 1), 0, 1)); return 2.5; };
  for (let k = 0; k < bounds.length; k += 2) {
    const a = bounds[k], b = bounds[k + 1], rows = Math.round((b - a) / 2.4), st = (b - a) / rows, pos = new Float32Array((rows + 1) * W * 3), info = new Float32Array((rows + 1) * W * 2), uv = new Float32Array((rows + 1) * W * 2);
    for (let r = 0; r <= rows; r++) {
      const s = a + r * st, es = clamp(s, a + .05, b - .05), eL = edge(es, -1), eR = edge(es, 1);
      const put = (j, d, y, i0, i1, u, v) => { place(s, d, P); const n = r * W + j; pos[n * 3] = P.x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = P.z; info[n * 2] = i0; info[n * 2 + 1] = i1; uv[n * 2] = u; uv[n * 2 + 1] = v; };
      for (let j = 0; j <= TOP; j++) { const d = lerp(-eL, eR, j / TOP), e = Math.min(d + eL, eR - d); put(SK.length + j, d, terrain(es, d) - smooth(2.4, 0, e) * 1.0, pathInside(es, d), smooth(2.6, .3, e + (noise(s / 2, d / 2) - .5) * 2), s, d); }
      for (let q = 0; q < SK.length; q++) for (const side of [-1, 1]) {
        const e = side < 0 ? eL : eR, [f, dep] = SK[q], n1 = fbm(s / 9 + side * 40, dep / 14) - .5, n2 = noise(s / 3.1, dep / 6 + side * 7) - .5, dd = side * (e * f + (n1 * 7 + n2 * 2.4) * Math.min(1, dep / 9));
        const j = side < 0 ? SK.length - 1 - q : SK.length + TOP + 1 + q; put(j, dd, terrain(es, side * e) - dep * (.75 + .5 * noise(s / 24, side * 3 + 1)) , -9, 1 + dep / 30, s * 1.0, dep + side * 300);
      }
    }
    // normales sobre toda la isla para que no se noten los cortes
    const nor = new Float32Array(pos.length), A = new V(), B = new V(), g3 = (r, j, t) => t.fromArray(pos, (clamp(r, 0, rows) * W + clamp(j, 0, W - 1)) * 3), t1 = new V(), t2 = new V();
    for (let r = 0; r <= rows; r++) for (let j = 0; j < W; j++) { A.subVectors(g3(r + 1, j, t1), g3(r - 1, j, t2)); B.subVectors(g3(r, j + 1, t1), g3(r, j - 1, t2)); B.cross(A).normalize().toArray(nor, (r * W + j) * 3); }
    for (let r0 = 0; r0 < rows; r0 += 40) {
      const r1 = Math.min(rows, r0 + 40), cnt = (r1 - r0 + 1) * W, idx = [], sl = (ar, n) => new THREE.BufferAttribute(ar.slice(r0 * W * n, (r0 * W + cnt) * n), n);
      for (let r = 0; r < r1 - r0; r++) for (let j = 0; j < W - 1; j++) { const p = r * W + j; idx.push(p, p + 1, p + W, p + 1, p + W + 1, p + W); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', sl(pos, 3)); g.setAttribute('normal', sl(nor, 3)); g.setAttribute('aInfo', sl(info, 2)); g.setAttribute('aUv', sl(uv, 2)); g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m);
    }
    // tapas de roca en los extremos
    for (const end of [0, 1]) {
      const s = end ? b : a, dir = end ? 1 : -1, es = clamp(s, a + .05, b - .05), eL = edge(es, -1), eR = edge(es, 1), H = 7, cp = [], ci = [], cu = [], ix = [];
      for (let j = 0; j <= TOP; j++) { const d = lerp(-eL, eR, j / TOP), f = Math.abs(d) / (d < 0 ? eL : eR), top = terrain(es, d), dep = depthAt(f) * .8; for (let h = 0; h <= H; h++) { const y = dep * h / H, out = h === 0 ? 0 : (fbm(d / 6 + k * 9, y / 9 + end * 5) - .42) * 4 * Math.min(1, y / 6) * (1 - h / H); place(s + dir * out, d, P); cp.push(P.x, top - y, P.z); ci.push(h ? -9 : pathInside(es, d), h ? 1 + y / 30 : .6); cu.push(d * 1.3 + 77, y); } }
      for (let j = 0; j < TOP; j++) for (let h = 0; h < H; h++) { const p = j * (H + 1) + h, q = p + H + 1; if (end) ix.push(p, p + 1, q, q, p + 1, q + 1); else ix.push(p, q, p + 1, q, q + 1, p + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(ci, 2)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(cu, 2)); g.setIndex(ix); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); mat.side = THREE.DoubleSide; scene.add(m);
    }
  }
}

const vmat = () => new THREE.MeshLambertMaterial({ vertexColors: true });
const obj = new THREE.Object3D(), pt = {};
function at(s, d, y, yaw = 0, o = obj) { place(s, d, pt); o.position.set(pt.x, y, pt.z); o.rotation.set(0, -heading(s) + yaw, 0); o.scale.set(1, 1, 1); return o; }
function beam(A, B, r, color, seg = 5) { const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), seg), d = B.clone().sub(A).normalize(); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d)); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return paint(g, color); }
const wp = (s, d, y) => { place(s, d, pt); return new V(pt.x, y, pt.z); };
const FLAG = ['#e23b32', '#f6c12d', '#2f9e4f', '#2f6fd6', '#f4f1e8', '#ef7d22', '#7a3fb0'];
function flagLine(list, A, B, sag, n) {
  const p = new V(), q = new V(), L = A.distanceTo(B); n = n || Math.round(L / .75); const P = t => new V().lerpVectors(A, B, t).add(new V(0, -Math.sin(t * Math.PI) * sag, 0));
  for (let i = 0; i < 10; i++) list.push(beam(P(i / 10), P((i + 1) / 10), .012, '#3a322a', 3));
  for (let i = 1; i < n; i++) { const a = P((i - .28) / n), b = P((i + .28) / n), g = new THREE.BufferGeometry(), h = .36, j = Math.sin(i * 2.3) * .09; p.copy(b).sub(a); q.set(-p.z, 0, p.x).normalize().multiplyScalar(j); const w = [a.x, a.y, a.z, b.x, b.y, b.z, b.x + q.x, b.y - h, b.z + q.z, a.x, a.y, a.z, b.x + q.x, b.y - h, b.z + q.z, a.x + q.x, a.y - h, a.z + q.z]; g.setAttribute('position', new THREE.Float32BufferAttribute(w, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); g.computeVertexNormals(); list.push(paint(g, FLAG[i % FLAG.length])); }
}
function banner(text, bg, fg) { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 512, 96); for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 16, j * 8, 16, 8); x.fillRect(i * 16, 80 + j * 8, 16, 8); } x.fillStyle = fg; x.font = 'italic 900 56px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 50); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

function buildWood(scene) {
  const L = [], W = ['#7b5836', '#8c6742', '#6b4b2e', '#94704a'], planks = [];
  const plank = (A, yaw, w, l, pitch, c) => { const g = new THREE.BoxGeometry(w, .09, l); g.rotateX(pitch); g.rotateY(yaw); g.translate(A.x, A.y, A.z); planks.push(paint(g, c)); };
  for (const g of GAPS) {
    for (let s = g.a - .6; s < g.b + .6; s += .52) { const q = clamp(s, g.a + .02, g.b - .02), y = ground(q, g.bridge), y2 = ground(Math.min(g.b - .01, q + .2), g.bridge), pitch = Math.atan2(y2 - y, .2); plank(wp(s, g.bridge, y - .05), -heading(s), BRIDGE_W * 2, .46, Math.abs(pitch) < 1 ? pitch : -.25, W[(s * 7 | 0) % 4]); }
    for (const side of [-1, 1]) {
      const d = g.bridge + side * (BRIDGE_W + .1), yA = ground(g.a - .5, d), yB = ground(g.b + .5, d), n = 14;
      for (const [s, y] of [[g.a - .8, yA], [g.b + .8, yB]]) L.push(beam(wp(s, d, y - 1), wp(s, d, y + 3.4), .16, '#5d4127', 7));
      for (const h of [.55, 1.15]) for (let i = 0; i < n; i++) { const P = t => wp(lerp(g.a - .8, g.b + .8, t), d, baseY(lerp(g.a, g.b, t)) + h - .7 * Math.sin(t * Math.PI) + (h > 1 ? 1.3 * Math.pow(Math.abs(t * 2 - 1), 3) : 0)); L.push(beam(P(i / n), P((i + 1) / n), .035, '#c9a871', 4)); if (h > 1) L.push(beam(P(i / n), P(i / n).add(new V(0, -1.2, 0)), .018, '#b8965f', 3)); }
    }
    for (const s of [g.a - .8, g.b + .8]) { const y = ground(s, g.bridge) + 3.3; L.push(beam(wp(s, g.bridge - BRIDGE_W - .6, y), wp(s, g.bridge + BRIDGE_W + .6, y), .15, '#5d4127', 7)); for (const e of [-1, 1]) flagLine(L, wp(s, g.bridge + e * BRIDGE_W, y), wp(s - 1, g.bridge + e * (BRIDGE_W + 13), terrain(clamp(s, g.a - 2, g.a - 1), g.bridge + e * (BRIDGE_W + 13)) + 4.6), .8, 12); }
    for (const j of g.jumps) for (const e of [-4.7, 4.7]) { const y = terrain(g.a - 1, j + e); L.push(beam(wp(g.a - 1, j + e, y - .5), wp(g.a - 1, j + e, y + 4.4), .1, '#d8d2c4', 6)); const q = new THREE.PlaneGeometry(.9, 2.6); q.rotateY(-heading(g.a)); const P = wp(g.a - 1, j + e * 1.12, y + 2.9); q.translate(P.x, P.y, P.z); L.push(paint(q, '#f0542d')); }
  }
  for (const r of RAMPS) {
    const n = Math.round(r.len / .5), y0 = s => terrain(s, r.d);
    for (let i = 0; i < n; i++) { const a = r.s + i / n * r.len, b = r.s + (i + 1) / n * r.len, ya = ground(a + .01, r.d), yb = ground(b - .01, r.d); plank(wp((a + b) / 2, r.d, (ya + yb) / 2 - .04), -heading(a), r.w * 2, .5, Math.atan2(yb - ya, b - a), W[(i * 3 + (r.s | 0)) % 4]); }
    for (const e of [-1, 1]) for (const f of [.45, .72, .98]) { const s = r.s + r.len * f, y = ground(Math.min(s, r.s + r.len - .02), r.d); L.push(beam(wp(s, r.d + e * (r.w - .15), y0(s) - .4), wp(s, r.d + e * (r.w - .15), y), .09, '#4f3721', 5)); }
    L.push(beam(wp(r.s + r.len - .1, r.d - r.w, ground(r.s + r.len - .1, r.d) - .1), wp(r.s + r.len - .1, r.d + r.w, ground(r.s + r.len - .1, r.d) - .1), .1, '#f2c230', 6));
  }
  // banderas de colores que cruzan las rutas
  for (let s = 180; s < FINISH; s += 145) { if (GAPS.some(g => s > g.a - 25 && s < g.b + 25)) continue; for (const p of PATHS.slice(0, 3)) { const c = pathD(p, s); if (c === null) continue; const q = p.w + 3, A = wp(s, c - q, terrain(s, c - q) + 5), B = wp(s + 2, c + q, terrain(s + 2, c + q) + 5); for (const m of [A, B]) L.push(beam(m.clone().add(new V(0, -6.5, 0)), m, .09, '#5d4127', 6)); flagLine(L, A, B, .6); } }
  // postes que marcan cada ruta: verde segura, naranja rápida, rojo extrema
  const TAG = { segura: '#3fae55', rápida: '#ff9a1f', extrema: '#f0342a', enlace: '#e9e4d6' };
  for (const p of PATHS) { if (!TAG[p.name]) continue; const s0 = Math.max(160, p.pts[0][0] + 22), s1 = Math.min(3260, p.pts[p.pts.length - 1][0] - 15); for (let s = s0; s < s1; s += s < s0 + 30 ? 10 : 42) { if (gapAt(s) || GAPS.some(g => Math.abs(s - g.a) < 6)) continue; for (const e of [-1, 1]) { const d = pathD(p, s) + e * (p.w + .5); if (pathInside(s, d) > -.2) continue; const y = terrain(s, d); L.push(beam(wp(s, d, y - .3), wp(s, d, y + 1.1), .06, '#efeadc', 5), beam(wp(s, d, y + .75), wp(s, d, y + 1.1), .085, TAG[p.name], 5)); } } }
  // salida y meta
  for (const [s, txt, bg, w] of [[4, 'SALIDA', '#d8231f', 8.4], [FINISH, 'META', '#12532b', 8.4]]) {
    const y = terrain(s, 0); for (const e of [-w, w]) { L.push(beam(wp(s, e, y - 1), wp(s, e, y + 6.9), .2, '#30343c', 8)); for (let i = 0; i < 6; i++) L.push(beam(wp(s, e, y + i * 1.1), wp(s, e, y + i * 1.1 + .5), .215, '#f2c230', 8)); }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, 2.5), new THREE.MeshLambertMaterial({ map: banner(txt, bg, '#fff'), side: THREE.DoubleSide })); at(s, 0, y + 5.8, 0, m); scene.add(m);
  }
  const mt = vmat(); mt.side = THREE.DoubleSide; const wood = new THREE.Mesh(merge([...planks, ...L]), mt); wood.castShadow = wood.receiveShadow = true; scene.add(wood);
}

function rockGeo(seed, det = 2) { const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, v = new V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = .72 + .55 * fbm(v.x * 1.3 + seed * 5 + 9, v.y * 1.3 + v.z * 1.7 + seed); v.multiplyScalar(k); v.y *= .78; p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; }
function buildRocks(scene) {
  const gs = [rockGeo(1, 1), rockGeo(2, 1), rockGeo(3, 2)], mt = new THREE.MeshLambertMaterial(), C = new THREE.Color(), A = new THREE.Color('#77706a'), B = new THREE.Color('#a89e90');
  const chunks = {}; ROCKS.forEach((r, i) => (chunks[(r.s / 150 | 0) * 3 + (r.r > .95 ? 2 : i % 2)] ||= []).push(r));
  for (const k in chunks) { const list = chunks[k], m = new THREE.InstancedMesh(gs[k % 3], mt, list.length); list.forEach((r, i) => { at(r.s, r.d, terrain(r.s, r.d) + r.r * .12, r.rot); obj.scale.set(r.r * 1.12, r.r * (.9 + r.k * .35), r.r); obj.updateMatrix(); m.setMatrixAt(i, obj.matrix); m.setColorAt(i, C.lerpColors(A, B, r.k)); }); m.castShadow = k % 3 === 2; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); }
  // piedritas del camino
  const R = rng(9), small = new THREE.IcosahedronGeometry(1, 0), n = 4200, mid = (c, s) => { const p = PATHS[R() * PATHS.length | 0]; return pathD(p, s) ?? pathD(PATHS[R() * 3 | 0], s) ?? 0; };
  for (let c = 0; c < 12; c++) { const m = new THREE.InstancedMesh(small, mt, n / 12 | 0); for (let i = 0; i < m.count; i++) { let s, d; do { s = lerp(c, c + 1, R()) * 280 + 5; d = mid(c, s) + (R() * 2 - 1) * 5; } while (gapAt(s)); const k = .03 + R() * R() * .1; at(s, d, terrain(s, d) + k * .2, R() * 6); obj.scale.set(k * 1.3, k, k); obj.updateMatrix(); m.setMatrixAt(i, obj.matrix); m.setColorAt(i, C.lerpColors(A, B, R())); } m.computeBoundingSphere(); scene.add(m); }
}

function buildGrass(scene) {
  const R = rng(21), pos = [], col = [], nor = [];
  for (let i = 0; i < 10; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * .3, h = .22 + R() * .36, w = .009 + R() * .009, x = Math.cos(a) * r, z = Math.sin(a) * r, lx = Math.cos(a) * h * .42, lz = Math.sin(a) * h * .42, px = -Math.sin(a) * w, pz = Math.cos(a) * w; const m = [x + lx * .35, h * .6, z + lz * .35]; const P = [[x - px, 0, z - pz], [x + px, 0, z + pz], [m[0] + px * .8, m[1], m[2] + pz * .8], [m[0] - px * .8, m[1], m[2] - pz * .8], [x + lx, h, z + lz]]; for (const k of [0, 1, 2, 0, 2, 3, 3, 2, 4]) { pos.push(...P[k]); nor.push(0, 1, 0); const t = P[k][1] / h; col.push(.35 + .75 * t, .35 + .75 * t, .35 + .6 * t); } }
  const mt = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mt.onBeforeCompile = s => { s.uniforms.uT = time; s.uniforms.uEye = eye; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; uniform vec3 uEye;').replace('#include <begin_vertex>', `vec3 transformed=position; vec3 ip=instanceMatrix[3].xyz; float ds=distance(ip.xz,uEye.xz); transformed*=1.-smoothstep(55.,92.,ds); float w=sin(uT*2.3+ip.x*.35+ip.z*.22)+.5*sin(uT*5.1+ip.x); transformed.xz+=vec2(.07,.04)*w*position.y;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal=vec3(0.,1.,0.);'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;'); };
  const C = new THREE.Color(), G = new THREE.Color('#5f7a22'), Y = new THREE.Color('#c2a244'), D = new THREE.Color('#8f8436'), out = [];
  for (let c0 = S0; c0 < S1; c0 += 45) {
    const M = [], K = [];
    for (let i = 0; i < 5600; i++) { const s = c0 + R() * 45; if (gapAt(s) || s > S1 - 2) continue; const side = R() < .5 ? -1 : 1; let d;
      if (R() < .55) { const q = PATHS[R() < .6 ? R() * 3 | 0 : R() * PATHS.length | 0], p = pathD(q, s); if (p === null) continue; d = p + side * (q.w + R() * R() * 8); } else d = side * R() * 72;
      const ins = pathInside(s, d); if (ins > -.15 || Math.abs(d) > edge(s, Math.sign(d)) - 1.2) continue; const patch = fbm(s / 9 + 3, d / 9); if (patch < .3 && ins < -1.5) continue;
      at(s, d, terrain(s, d) - .03, R() * 6); const k = (.7 + R() * .8) * (ins > -1 ? .75 : 1 + patch * .5); obj.scale.set(k * 1.25, k, k * 1.25); obj.updateMatrix(); M.push(obj.matrix.clone()); K.push(C.lerpColors(ins > -1.6 ? G : D, patch > .55 ? Y : D, R()).clone()); }
    if (!M.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.InstancedMesh(g, mt, M.length); M.forEach((x, i) => { m.setMatrixAt(i, x); m.setColorAt(i, K[i]); }); m.computeBoundingSphere(); m.receiveShadow = true; m.userData = { s: c0 + 22, n: M.length }; scene.add(m); out.push(m);
  }
  return out;
}

// Islas gigantes del fondo
function islandGeo(seed) {
  const SEG = 72, P = [], C = [], I = [], rk = new THREE.Color('#6f6a66'), rk2 = new THREE.Color('#948b80'), gr = new THREE.Color('#5f7440'), sn = new THREE.Color('#f4f8fc'), c = new THREE.Color();
  const rings = []; for (let i = 0; i <= 15; i++) rings.push([i / 15, 0]); for (const [f, y] of [[1.01, -.03], [.99, -.1], [.93, -.22], [.84, -.38], [.7, -.58], [.54, -.8], [.38, -1.05], [.24, -1.3], [.12, -1.55], [0, -1.75]]) rings.push([f, y]);
  rings.forEach(([f, y0], ri) => { for (let j = 0; j <= SEG; j++) { const a = (j % SEG) / SEG * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), rim = .74 + .42 * fbm(ca * 1.6 + seed * 9 + 5, sa * 1.6 + 5), x = ca * f * rim, z = sa * f * rim; let y;
    if (ri <= 15) { const rg = 1 - Math.abs(noise(x * 3.2 + seed * 7 + 20, z * 3.2 + 20) * 2 - 1), rd = 1 - Math.abs(noise(x * 7 + seed + 40, z * 7 + 9) * 2 - 1); y = Math.pow(1 - f, 1.25) * (.35 + 1.0 * rg * rg + .32 * rd) + .03 * noise(x * 14 + 50, z * 14 + 50); c.copy(gr).lerp(rk, smooth(.1, .24, y + .08 * (noise(x * 18 + 60, z * 18 + 60) - .5))).lerp(sn, smooth(.34, .44, y + .22 * (noise(x * 11 + 60, z * 11 + 60) - .5))); }
    else { const n = fbm(ca * 5 + seed * 3 + 30, sa * 5 + y0 * .8 + 30); y = y0 * (.72 + .7 * n); const k = 1 + (fbm(ca * 9 + 30, sa * 9 + y0 * 2.2 + 30) - .5) * .34; P.push(x * k, y, z * k); c.copy(rk).lerp(rk2, noise(ca * 14 + 30, sa * 14 + y0 * 5 + 30)).multiplyScalar(.82 + .3 * n); C.push(c.r, c.g, c.b); continue; }
    P.push(x, y, z); C.push(c.r, c.g, c.b); } });
  const W = SEG + 1; for (let r = 0; r < rings.length - 1; r++) for (let j = 0; j < SEG; j++) { const p = r * W + j; I.push(p, p + 1, p + W, p + 1, p + W + 1, p + W); }
  return [P, C, I];
}
function buildBackdrop(scene, tex) {
  const geos = [1, 2, 3, 4].map(seed => {
    const r = islandGeo(seed), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(r[0], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(r[1], 3)); g.setIndex(r[2]); g.computeVertexNormals(); return g; });
  const mt = vmat(); mt.side = THREE.DoubleSide;
  mt.onBeforeCompile = s => { s.uniforms.uN = { value: tex }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ; varying float vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position; vF=abs(normal.y);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uN; varying vec3 vQ; varying float vF;').replace('#include <color_fragment>', '#include <color_fragment>\n vec3 q1=texture2D(uN,vec2((vQ.x+vQ.z)*1.5,vQ.y*.55)).rgb, q2=texture2D(uN,vec2((vQ.x-vQ.z)*4.,vQ.y*1.6)).rgb, q3=texture2D(uN,vQ.xz*2.3).rgb; float k=mix(.45+.55*q1.b+.5*q2.g, .6+.45*q3.r+.4*q3.g, smoothstep(.55,.85,vF)); diffuseColor.rgb*=k*1.05;'); };
  const R = rng(41), line = []; for (let s = S0; s <= S1; s += 20) line.push({ ...place(s, 0), y: baseY(s), s });
  const falls = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: time, n: { value: null }, fog: { value: HORIZON } }, vertexShader: 'varying vec2 u; varying float z; void main(){u=uv; vec4 p=modelViewMatrix*vec4(position,1.); z=-p.z; gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform float t; uniform sampler2D n; uniform vec3 fog; varying vec2 u; varying float z; void main(){ float a=texture2D(n,vec2(u.x*.5,u.y*1.5+t*.16)).r, b=texture2D(n,vec2(u.x*1.1,u.y*.7+t*.23)).g; float e=smoothstep(0.,.28,u.x)*smoothstep(1.,.72,u.x); vec3 c=mix(vec3(.72,.85,.95),vec3(1.),a); float f=1.-exp(-pow(z*.00105,2.)); gl_FragColor=vec4(mix(c,fog,f*.8),e*(.45+.6*a*b*1.6)*smoothstep(0.,.3,u.y)); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const list = []; let tries = 0;
  while (list.length < 30 && tries++ < 4000) { const s = 60 + R() * (S1 + 500), ss = Math.min(s, S1), side = R() < .5 ? -1 : 1, size = 55 + R() * R() * 130, d = s > S1 ? (R() - .5) * 500 : side * (size + 120 + R() * 330); const p = place(ss, d); if (s > S1) p.z -= s - S1 + 150; const y = baseY(ss) + (-.1 + R() * 1.05) * size * .9 - 10; if (line.some(q => Math.hypot(q.x - p.x, q.z - p.z) < size * 1.18 + 88) || list.some(q => Math.hypot(q.x - p.x, q.z - p.z) < (q.size + size) * .85)) continue; list.push({ ...p, y, size }); const m = new THREE.Mesh(geos[list.length % 4], mt); m.position.set(p.x, y, p.z); m.scale.set(size, size * (.85 + R() * .4), size); m.rotation.y = R() * 6.28; scene.add(m);
    // cascada en la cara que mira a la pista
    let q = line.reduce((a, b) => Math.hypot(b.x - p.x, b.z - p.z + 120) < Math.hypot(a.x - p.x, a.z - p.z + 120) ? b : a), dx = q.x - p.x, dz = q.z - p.z + 60, l = Math.hypot(dx, dz); dx /= l; dz /= l; const ang = Math.atan2(dz, dx) + m.rotation.y; const rim = .74 + .42 * fbm(Math.cos(ang) * 1.6 + (list.length % 4 + 1) * 9 + 5, Math.sin(ang) * 1.6 + 5); const w = new THREE.Mesh(new THREE.PlaneGeometry(size * .1, size * 1.7), falls); w.position.set(p.x + dx * size * rim * 1.045, y - size * .83, p.z + dz * size * rim * 1.045); w.rotation.y = Math.atan2(dx, dz); scene.add(w); }
  return falls;
}

function buildSky(scene, tex) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { h: { value: HORIZON }, sun: { value: SUN }, n: { value: tex }, t: time }, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: `uniform vec3 h,sun; uniform sampler2D n; uniform float t; varying vec3 d; void main(){ vec3 r=normalize(d); float y=max(r.y,0.); vec3 c=mix(h,vec3(.20,.43,.78),pow(smoothstep(0.,.75,y),.62)); float s=max(dot(r,sun),0.); c+=vec3(1.,.85,.6)*(pow(s,9.)*.16+pow(s,220.)*.7+smoothstep(.9991,.9996,s)*4.); vec2 u=r.xz/(r.y+.16); float a=texture2D(n,u*.045+t*.0008).r, b=texture2D(n,u*vec2(.16,.07)+t*.0014).r; float k=smoothstep(.45,.95,a*.65+b*.55)*smoothstep(.02,.22,r.y); c=mix(c,vec3(1.02,1.,.98),k*.72); gl_FragColor=vec4(c,1.); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  const sea = new THREE.Mesh(new THREE.CircleGeometry(2600, 64), new THREE.ShaderMaterial({ uniforms: { h: { value: HORIZON }, n: { value: tex }, t: time, sun: { value: SUN } }, vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: `uniform vec3 h,sun; uniform sampler2D n; uniform float t; varying vec3 w;
    float H(vec2 p){ return texture2D(n,p*.0011+t*.0006).r*.62+texture2D(n,p*.0041-t*.0009).r*.27+texture2D(n,p*.016).r*.11; }
    void main(){ vec3 v=normalize(w-cameraPosition); float D=distance(w,cameraPosition); vec2 p=w.xz; float a=H(p); p+=v.xz/max(.12,-v.y)*(a-.5)*34.; a=H(p); float l=a-H(p+sun.xz*26.); vec3 c=mix(vec3(.50,.60,.74),vec3(1.,.985,.96),smoothstep(.25,.72,a)); c+=vec3(1.,.9,.74)*l*2.1; float f=1.-exp(-pow(D*.00115,2.)); gl_FragColor=vec4(mix(c,h,f),1.); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
  sea.rotation.x = -Math.PI / 2; sea.frustumCulled = false; scene.add(sea);
  // nubes sueltas
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), R = rng(8); for (let i = 0; i < 46; i++) { const a = R() * 6.28, r = R() * 34, px = 64 + Math.cos(a) * r * 1.15, py = 70 + Math.sin(a) * r * .6, q = 12 + R() * 16, g = x.createRadialGradient(px, py - 3, 0, px, py, q), k = 205 + (1 - py / 128) * 90 | 0; g.addColorStop(0, `rgba(${Math.min(255, k)},${Math.min(255, k + 4)},${Math.min(255, k + 12)},.34)`); g.addColorStop(1, 'rgba(235,242,250,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const ct = new THREE.CanvasTexture(c); ct.colorSpace = THREE.SRGBColorSpace; const N = 90, g = new THREE.PlaneGeometry(1, 1), cm = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { m: { value: ct }, h: { value: HORIZON } }, vertexShader: 'varying vec2 u; varying float z; void main(){ u=uv; vec4 p=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.); vec2 s=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz)); p.xy+=position.xy*s; z=-p.z; gl_Position=projectionMatrix*p; }', fragmentShader: 'uniform sampler2D m; uniform vec3 h; varying vec2 u; varying float z; void main(){ vec4 c=texture2D(m,u); float f=1.-exp(-pow(z*.0011,2.)); gl_FragColor=vec4(mix(c.rgb,h,f),c.a*.9*smoothstep(25.,90.,z)); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }), N);
  for (let i = 0; i < N; i++) { const s = R() * (S1 + 300), ss = Math.min(s, S1), side = R() < .5 ? -1 : 1, p = place(ss, side * (120 + R() * 330)), q = 60 + R() * 110; obj.position.set(p.x, baseY(ss) - 62 - R() * 30 + (R() < .15 ? 90 : 0), p.z - (s - ss)); obj.rotation.set(0, 0, 0); obj.scale.set(q * 1.5, q * .75, 1); obj.updateMatrix(); cm.setMatrixAt(i, obj.matrix); }
  cm.frustumCulled = false; scene.add(cm);
  return { sky, sea };
}

function llamaGeo() {
  const w = '#e9dfcd', d = '#b98e62', G = [], el = (x, y, z, a, b, c, col) => { const g = new THREE.SphereGeometry(1, 12, 9); g.scale(a, b, c); g.translate(x, y, z); G.push(paint(g, col)); };
  el(0, 1.02, 0, .29, .3, .52, w); el(0, 1.06, .34, .26, .28, .24, w); el(0, 1.14, -.02, .305, .2, .26, '#c9312c'); el(0, 1.14, -.02, .31, .2, .1, '#f6c12d'); el(0, 1.34, -.46, .13, .34, .15, w); el(0, 1.72, -.52, .12, .13, .15, w); el(0, 1.68, -.68, .065, .06, .1, d); el(.07, 1.88, -.47, .028, .1, .03, d); el(-.07, 1.88, -.47, .028, .1, .03, d); el(0, 1.2, .56, .08, .1, .08, w);
  for (const [x, z] of [[.15, -.3], [-.15, -.3], [.15, .32], [-.15, .32]]) G.push(beam(new V(x, 0, z), new V(x, .85, z), .055, w, 7));
  return merge(G);
}
export function buildWorld(scene) {
  scene.fog = new THREE.FogExp2(HORIZON, .00115); const tex = noiseTexture(), gm = groundMaterial(tex);
  buildIslands(scene, gm); buildWood(scene); buildRocks(scene); const grass = buildGrass(scene), falls = buildBackdrop(scene, tex); falls.uniforms.n.value = tex; const { sky, sea } = buildSky(scene, tex);
  // apachetas y muros de piedra junto al camino
  const R = rng(5), cairns = [], g0 = new THREE.IcosahedronGeometry(1, 1); for (const s of [60, 215, 540, 690, 790, 1195, 1320, 1500, 1835, 1995, 2120, 2455, 2700, 2920, 3150]) { const d = (R() < .5 ? -1 : 1) * 6; let dd = d; while (pathInside(s, dd) > -1.2) dd += Math.sign(d); let y = terrain(s, dd); for (let i = 0; i < 6; i++) { const r = .52 - i * .075; at(s + (R() - .5) * .1, dd + (R() - .5) * .1, y + r * .45, R() * 6); obj.scale.set(r, r * .55, r * .9); obj.updateMatrix(); const g = g0.clone().applyMatrix4(obj.matrix); cairns.push(paint(g, ['#8d857b', '#a29a8c', '#756e66'][i % 3])); y += r * .85; } }
  const cm = new THREE.Mesh(merge(cairns), vmat()); cm.castShadow = true; scene.add(cm);
  const lg = llamaGeo(), lm = vmat(), llamas = LLAMAS.map(() => { const m = new THREE.Mesh(lg, lm); m.castShadow = true; scene.add(m); return m; });
  const still = []; for (const s of [180, 480, 760, 1120, 1390, 1900, 2170, 2600, 2950, 3150]) for (let i = 0; i < 3; i++) { const ss = s + R() * 14, d = (s % 20 ? 1 : -1) * (14 + R() * 7); if (pathInside(ss, d) > -2 || gapAt(ss)) continue; const g = lg.clone(); at(ss, d, terrain(ss, d), R() * 6); obj.updateMatrix(); still.push(g.applyMatrix4(obj.matrix)); } const sm = new THREE.Mesh(merge(still), lm); sm.castShadow = true; scene.add(sm);
  const rollers = ROLLERS.map((l, i) => { const m = new THREE.Mesh(rockGeo(i + 4), new THREE.MeshLambertMaterial({ color: '#a8795a' })); m.castShadow = true; scene.add(m); return m; });
  // objetos: energía, velocidad y recuperación
  const bolt = (() => { const P = [[.1, .5], [-.28, -.06], [-.03, -.06], [-.12, -.5], [.28, .1], [.03, .1]], z = .07, v = [], tri = [[0, 1, 2], [0, 2, 5], [5, 2, 3], [5, 3, 4]]; for (const t of tri) { for (const i of t) v.push(...P[i], z); for (const i of [...t].reverse()) v.push(...P[i], -z); } for (let i = 0; i < 6; i++) { const a = P[i], b = P[(i + 1) % 6]; v.push(...a, z, ...a, -z, ...b, z, ...b, z, ...a, -z, ...b, -z); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.computeVertexNormals(); return g; })();
  const arrow = (() => { const g = []; for (const z of [-.22, .2]) for (const e of [-1, 1]) { const b = new THREE.BoxGeometry(.5, .14, .14); b.rotateZ(-e * .8); b.translate(e * .17, z, 0); g.push(b.toNonIndexed()); } return merge(g); })(), cross = merge([new THREE.BoxGeometry(.75, .24, .2), new THREE.BoxGeometry(.24, .75, .2)]);
  const K = { e: [bolt, '#ffc21f'], b: [arrow, '#35c8ff'], r: [cross, '#54e37a'] }, ms = {}; for (const k in K) ms[k] = new THREE.MeshStandardMaterial({ color: K[k][1], emissive: K[k][1], emissiveIntensity: .75, roughness: .35, side: THREE.DoubleSide });
  const ring = new THREE.TorusGeometry(.62, .035, 6, 28), items = PICKUPS.map(p => { const g = new THREE.Group(); g.add(new THREE.Mesh(K[p.t][0], ms[p.t]), new THREE.Mesh(ring, ms[p.t])); at(p.s, p.d, ground(p.s, p.d) + 1.05, 0, g); g.userData.y = g.position.y; scene.add(g); return g; });
  const hemi = new THREE.HemisphereLight('#cfe2ff', '#7c6a4a', 1.5), sun = new THREE.DirectionalLight('#fff0d2', 3.3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 130 }); sun.shadow.bias = -.0012; sun.shadow.normalBias = .04; scene.add(hemi, sun, sun.target);
  const ux = new V().crossVectors(new V(0, 1, 0), SUN).normalize(), uy = new V().crossVectors(SUN, ux), f = new V(); let seaY = null;
  return { sun, grass, density: 1,
    update(t, race, cam, focus, dt) {
      time.value = t; eye.value.copy(cam.position); sky.position.copy(cam.position);
      const y = focus.y - 86; seaY = seaY === null || Math.abs(seaY - y) > 30 ? y : lerp(seaY, y, Math.min(1, dt * .8)); sea.position.set(cam.position.x, seaY, cam.position.z);
      const st = 48 / 1024, a = Math.round(focus.dot(ux) / st) * st, b = Math.round(focus.dot(uy) / st) * st, c = focus.dot(SUN); f.copy(ux).multiplyScalar(a).addScaledVector(uy, b).addScaledVector(SUN, c); sun.target.position.copy(f); sun.position.copy(f).addScaledVector(SUN, 65);
      const ps = race.player.s, far = this.density < .9 ? 88 : 112; for (const g of grass) { g.visible = Math.abs(g.userData.s - ps) < far; g.count = g.userData.n * this.density | 0; }
      race.llamas.forEach((l, i) => { const m = llamas[i]; m.visible = Math.abs(l.s - ps) < 200; if (m.visible) { at(l.s, l.d, ground(l.s, l.d) + Math.abs(Math.sin(t * 5 + i)) * .05, -l.dir * Math.PI / 2, m); } });
      race.rollers.forEach((l, i) => { const m = rollers[i]; m.visible = l.on && Math.abs(l.s - ps) < 190; if (m.visible) { at(l.s, l.d, terrain(l.s, l.d) + l.r * .75 + Math.abs(Math.sin(l.u * 19)) * .35, 0, m); m.scale.setScalar(l.r * 1.3); m.rotation.order = 'YXZ'; m.rotation.z = l.side * l.u * 24; } });
      race.pick.forEach((p, i) => { const g = items[i]; g.visible = p.off <= 0 && Math.abs(p.s - ps) < 160; if (g.visible) { g.rotation.y = t * 2.2 + i; g.position.y = g.userData.y + Math.sin(t * 2.6 + i) * .12; } });
    } };
}
