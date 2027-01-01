// Bicicleta y corredor articulado, hechos con formas simples y color por vértice.
import * as THREE from '../vendor/three.js';
const { Vector3: V } = THREE, UP = new V(0, 1, 0);
const a = new V(), b = new V(), c = new V(), e = new V(), q = new THREE.Quaternion();
export function paint(g, color) { g = g.index ? g.toNonIndexed() : g; const C = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3); for (let i = 0; i < n; i++) C.toArray(arr, i * 3); g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); g.deleteAttribute('uv'); return g; }
export const merge = list => THREE.mergeGeometries(list);
function tube(p, r, t, color, seg = 7) { const A = new V(...p), B = new V(...t), g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), seg); g.applyQuaternion(q.setFromUnitVectors(UP, B.clone().sub(A).normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); return paint(g, color); }
function ball(p, s, color, w = 12, h = 9) { const g = new THREE.SphereGeometry(1, w, h); g.scale(...(Array.isArray(s) ? s : [s, s, s])); g.translate(...p); return paint(g, color); }
function box(p, s, color, rx = 0) { const g = new THREE.BoxGeometry(...s); g.rotateX(rx); g.translate(...p); return paint(g, color); }
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .08 });
const M = (g, sh = true) => { const m = new THREE.Mesh(g, mat); m.castShadow = sh; return m; };
const limb = (r1, r2, color) => { const g = new THREE.CylinderGeometry(r2, r1, 1, 9, 1); return M(merge([paint(g, color), ball([0, .5, 0], [r2, r2, r2], color, 9, 6), ball([0, -.5, 0], [r1, r1, r1], color, 9, 6)])); };
function setLimb(m, p, t) { e.subVectors(t, p); const l = e.length(); m.position.addVectors(p, t).multiplyScalar(.5); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(UP, e.divideScalar(l || 1)); }
function joint(p, t, l1, l2, bend, out) { c.subVectors(t, p); const d = Math.min(c.length(), l1 + l2 - .002), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)); c.normalize(); e.copy(bend).addScaledVector(c, -bend.dot(c)).normalize(); return out.copy(p).addScaledVector(c, k).addScaledVector(e, h); }

const wheelGeo = (() => { const P = [], t = new THREE.TorusGeometry(.335, .042, 7, 26); t.rotateY(Math.PI / 2); P.push(paint(t, '#15161a')); const r = new THREE.TorusGeometry(.292, .014, 5, 24); r.rotateY(Math.PI / 2); P.push(paint(r, '#3c4048'));
  for (let i = 0; i < 9; i++) { const t = i / 9 * Math.PI * 2; P.push(tube([(i % 2 ? .03 : -.03), 0, 0], .004, [0, Math.cos(t) * .29, Math.sin(t) * .29], '#b9bec6', 3)); }
  const h = new THREE.CylinderGeometry(.035, .035, .1, 8); h.rotateZ(Math.PI / 2); P.push(paint(h, '#2b2d33')); const d = new THREE.CylinderGeometry(.085, .085, .008, 14); d.rotateZ(Math.PI / 2); d.translate(-.045, 0, 0); P.push(paint(d, '#8d939c')); return merge(P); })();

export const COLORS = [['#d8231f', '#ffc22e', '#f39a12'], ['#1c5fd6', '#dfe9ff', '#1f9fe0'], ['#1e9a4a', '#f2f2ea', '#2fd06d'], ['#8a35c9', '#ffd7f4', '#c45bff'], ['#e8e4da', '#1b1c20', '#e3452f'], ['#f07a13', '#20242c', '#20c7c0'], ['#12b5b0', '#fff36b', '#ff5d8f'], ['#2a2d36', '#ff3d6e', '#b6ff3a']];
export class RiderModel {
  constructor(idx, skinTone = ['#c98e66', '#8a5a3c', '#e0ac85', '#6f452e', '#d7a07a', '#a87048', '#8a5a3c', '#e0ac85'][idx]) {
    const [main, acc, bike] = COLORS[idx], dark = '#1d1f25';
    this.root = new THREE.Group(); this.pivot = new THREE.Group(); this.pivot.position.y = .9; this.root.add(this.pivot);
    this.rig = new THREE.Group(); this.rig.position.y = -.9; this.pivot.add(this.rig);
    this.bike = new THREE.Group(); this.rig.add(this.bike); this.body = new THREE.Group(); this.rig.add(this.body);
    // cuadro
    const HT = [0, .9, -.42], HB = [0, .74, -.47], BB = [0, .36, .02], SD = [0, .76, .2], AX = [.06, .36, .6], AX2 = [-.06, .36, .6];
    this.bike.add(M(merge([tube(HT, .026, SD, bike), tube(HB, .036, BB, bike), tube(SD, .024, BB, bike), tube(HT, .036, HB, bike), tube([.05, .74, .2], .016, AX, bike), tube([-.05, .74, .2], .016, AX2, bike), tube([.05, .36, .05], .018, AX, '#25272d'), tube([-.05, .36, .05], .018, AX2, '#25272d'),
      tube([0, .5, .2], .03, [0, .74, .02], '#e9482e'), tube(SD, .014, [0, .92, .25], '#111'), box([0, .94, .27], [.13, .045, .27], '#17181c', .06), box([0, .74, .66], [.11, .012, .34], '#1a1b20', -.35)])));
    this.rw = M(wheelGeo); this.rw.position.set(0, .36, .6); this.bike.add(this.rw);
    // horquilla y manubrio giran juntos
    this.fork = new THREE.Group(); this.fork.position.set(0, .82, -.445); this.bike.add(this.fork);
    const F = (x, y, z) => [x, y - .82, z + .445];
    this.fork.add(M(merge([tube(F(.07, .78, -.47), .023, F(.07, .36, -.62), '#25272d'), tube(F(-.07, .78, -.47), .023, F(-.07, .36, -.62), '#25272d'), box(F(0, .78, -.47), [.19, .05, .07], bike), box(F(0, .93, -.42), [.17, .035, .07], bike), tube(F(0, .92, -.42), .024, F(0, 1, -.48), dark),
      tube(F(-.17, 1.0, -.48), .017, F(.17, 1.0, -.48), dark), tube(F(.17, 1.0, -.48), .016, F(.4, 1.05, -.43), dark), tube(F(-.17, 1.0, -.48), .016, F(-.4, 1.05, -.43), dark), tube(F(.28, 1.025, -.456), .024, F(.41, 1.053, -.428), '#111214'), tube(F(-.28, 1.025, -.456), .024, F(-.41, 1.053, -.428), '#111214'),
      box(F(0, 1.035, -.47), [.075, .025, .1], '#101216', .35), box(F(0, 1.05, -.465), [.06, .006, .075], '#7fd0c4', .35), tube(F(.24, 1.02, -.47), .007, F(.36, 1.0, -.54), '#9aa0a8', 4), tube(F(-.24, 1.02, -.47), .007, F(-.36, 1.0, -.54), '#9aa0a8', 4), box([0, .36 - .82 + .42, -.17], [.1, .012, .3], bike, .2)])));
    this.fw = M(wheelGeo); this.fw.position.set(...F(0, .36, -.62)); this.fork.add(this.fw);
    this.crank = new THREE.Group(); this.crank.position.set(...BB); const chain = new THREE.CylinderGeometry(.09, .09, .012, 16); chain.rotateZ(Math.PI / 2); chain.translate(.06, 0, 0);
    this.crank.add(M(merge([paint(chain, '#30333a'), tube([.085, 0, 0], .013, [.085, -.17, 0], '#4a4e57'), tube([-.085, 0, 0], .013, [-.085, .17, 0], '#4a4e57')]), false)); this.bike.add(this.crank);
    // cuerpo
    this.torso = M(merge([ball([0, .02, 0], [.165, .15, .15], dark), ball([0, .2, .01], [.165, .2, .13], main), ball([0, .4, .01], [.205, .18, .145], main), ball([0, .5, .035], [.15, .075, .1], acc), box([0, .3, .125], [.05, .3, .03], acc), ball([0, .58, 0], [.06, .09, .06], skinTone)]));
    this.head = M(merge([ball([0, .1, 0], [.13, .145, .155], main, 16, 12), box([0, .12, .01], [.05, .28, .3], acc), box([0, .15, -.2], [.2, .018, .14], acc, .25), ball([0, .07, -.075], [.105, .055, .1], '#10141c'), ball([0, 0, -.1], [.085, .065, .1], main), ball([0, .02, .0], [.1, .09, .11], skinTone)]));
    this.body.add(this.torso, this.head);
    const L = (r1, r2, col) => { const m = limb(r1, r2, col); this.body.add(m); return m; };
    this.arm = [-1, 1].map(() => ({ up: L(.058, .05, main), lo: L(.045, .034, skinTone), hand: this.addTo(merge([ball([0, 0, 0], [.05, .038, .052], '#22242a'), ball([.012, -.012, -.035], [.042, .03, .03], '#22242a'), box([0, .034, .005], [.06, .012, .06], acc)])) }));
    this.pad = [0, 1].map(() => { const m = M(ball([0, 0, 0], [.055, .055, .055], acc, 8, 6)); this.body.add(m); return m; });
    this.leg = [-1, 1].map(() => ({ up: L(.085, .066, dark), lo: L(.062, .045, dark), foot: this.addTo(merge([box([0, 0, -.04], [.09, .07, .25], '#f2f2f2'), box([0, -.04, -.04], [.1, .025, .27], '#111')])) }));
    this.stick = M(merge([tube([0, 0, .08], .022, [0, 0, -.7], '#9a6b3c')])); this.bottle = M(merge([tube([0, 0, .05], .04, [0, 0, -.16], '#2f9e58'), tube([0, 0, -.16], .016, [0, 0, -.25], '#2f9e58')])); this.arm.push(0); this.arm.pop(); this.arm[1].hand.add(this.stick, this.bottle);
    this.spin = 0; this.lean = 0; this.pitch = 0; this.bob = 0; this.fp = false;
  }
  addTo(g) { const m = M(g); this.body.add(m); return m; }
  // solo los corredores cercanos proyectan sombra
  setShadow(on) { if (this.sh !== on) { this.sh = on; this.root.traverse(o => { if (o.isMesh) o.castShadow = on; }); } }
  // primera persona: se ocultan cabeza y torso, quedan brazos y bici
  setFirst(on) { this.fp = on; this.head.visible = this.torso.visible = !on; for (const l of this.leg) l.up.visible = !on; }
  update(r, dt, yaw, pos, t) {
    const root = this.root, air = r.air, crash = r.state === 'crash' || r.state === 'fall';
    root.position.set(pos.x, r.y, pos.z); root.rotation.set(0, yaw, 0);
    const k = 1 - Math.exp(-10 * dt);
    this.lean += ((crash ? 0 : -r.steer * (r.brake ? .72 : .5) * Math.min(1, r.v / 9)) + (r.wob > 0 && !crash ? Math.sin(r.wob * 19) * r.wob * .32 : 0) - this.lean) * k;
    const pt = air ? Math.atan2(r.vy, Math.max(7, r.v)) * .55 : Math.atan(r.slope); this.pitch += (pt - this.pitch) * (1 - Math.exp(-(air ? 4 : 13) * dt));
    this.spin += r.v * dt / .36; this.rw.rotation.x = this.fw.rotation.x = -this.spin; this.crank.rotation.x = -r.crank;
    this.fork.rotation.y = crash ? .7 : -r.steer * .3;
    const T = r.trick, u = T ? Math.min(1, T.t / T.def.dur) : 0, ease = u * u * (3 - 2 * u), hump = Math.sin(u * Math.PI), is = n => T && T.k === n;
    this.pivot.rotation.set(0, 0, 0); this.bike.rotation.set(0, 0, 0); this.bike.position.set(0, 0, 0); this.body.rotation.set(0, 0, 0); this.body.position.set(0, 0, 0);
    this.pivot.rotation.order = 'YXZ'; this.pivot.rotation.set(this.pitch + (is('backflip') ? ease * Math.PI * 2 : 0), is('spin') ? -ease * Math.PI * 2 : 0, this.lean);
    const rough = !air && !crash ? Math.sin(t * 31 + r.id) * .5 + Math.sin(t * 47) * .5 : 0; this.bob += ((r.landed < .22 && !air ? -.16 : air ? .05 : 0) - this.bob) * (1 - Math.exp(-16 * dt));
    const jolt = this.bob + rough * Math.min(.014, r.v * .0008) * (r.grass ? 2 : 1) - r.charge * .13, sprint = r.sprinting ? 1 : 0, sway = Math.sin(r.crank) * (sprint ? .06 : .02);
    if (is('whip')) { this.bike.rotation.y = ease * Math.PI * 2; this.bike.position.y = hump * .1; }
    const ext = is('superman') ? hump : 0;
    const hip = a.set(sway * .5, .98 + jolt + ext * .35, .34 + ext * .35), ch = b.set(-this.lean * .18 + sway, 1.33 + jolt * .8 + (is('nohands') ? hump * .2 : 0) + ext * .12, -.07 + (is('nohands') ? hump * .2 : 0));
    // torso de cadera a pecho
    const dir = new V().subVectors(ch, hip).normalize(); this.torso.position.copy(hip); this.torso.quaternion.setFromUnitVectors(UP, dir);
    const neck = new V().copy(hip).addScaledVector(dir, .6); this.head.position.copy(neck).y += .02; this.head.position.z -= .05; this.head.rotation.set(-this.pitch * .5 - .05, -r.steer * .25, -this.lean * .6);
    const sh = new V().copy(hip).addScaledVector(dir, .46), cs = Math.cos(this.fork.rotation.y), sn = Math.sin(this.fork.rotation.y);
    const J = new V(), H = new V(), P0 = new V(), B = new V();
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, A = this.arm[i]; P0.set(sh.x + s * .2, sh.y, sh.z + .01);
      if (this.fp) P0.set(s * .27, 1.3, .12);
      const hx = s * .35, hz = .005; H.set(hx * cs + hz * sn, 1.055, -.445 - hx * sn + hz * cs);
      if (is('nohands')) H.lerp(new V(s * .75, 1.75, 0), hump); if (is('whip') && hump > 0) H.lerp(new V(s * .2, 1.1, -.4), hump);
      let swing = 0; if (r.hit && (r.hit.side === s) && !(Math.floor(r.atk) === 1)) { swing = Math.sin(Math.min(1, r.hit.t / .34) * Math.PI); H.lerp(new V(s * .95, 1.35, -.3), swing); }
      if (crash) H.set(s * (.5 + .15 * Math.sin(t * 9 + i)), 1.5 + .2 * Math.sin(t * 11 + i * 2), -.3);
      B.set(s * .9, -.35, .35); joint(P0, H, .3, .29, B, J); if (H.distanceTo(P0) > .585) H.sub(P0).setLength(.585).add(P0);
      setLimb(A.up, P0, J); setLimb(A.lo, J, H); A.hand.position.copy(H); A.hand.rotation.set(.3, -s * .25, swing ? s * 1.2 : 0); if (swing) A.hand.rotation.y = -s * 1.3 * swing; this.pad[i].position.copy(J);
      const G = this.leg[i], cr = -r.crank + (i ? 0 : Math.PI), kick = r.hit && r.hit.side === s && Math.floor(r.atk) === 1 ? Math.sin(Math.min(1, r.hit.t / .34) * Math.PI) : 0;
      P0.set(hip.x + s * .09, hip.y - .02, hip.z); H.set(s * .15, .36 - Math.cos(cr) * .17 + .07, .02 - Math.sin(cr) * .17);
      if (kick) H.lerp(new V(s * .95, .8, -.1), kick); if (ext) H.lerp(new V(s * .12, 1.25, 1.3), ext); if (is('whip')) H.lerp(new V(s * .2, .7, .15), hump);
      if (crash) H.set(s * .35, .45 + .2 * Math.sin(t * 8 + i * 3), .5);
      B.set(s * .28, .25, -1); joint(P0, H, .45, .46, B, J); setLimb(G.up, P0, J); setLimb(G.lo, J, H); G.foot.position.copy(H); G.foot.rotation.set(ext * 1.2, -s * .1, kick * s);
    }
    const lv = Math.floor(r.atk); this.stick.visible = lv === 2 && !this.fpHide; this.bottle.visible = lv === 3;
    if (r.state === 'crash') { // el corredor sale volando y la bici da vueltas
      const c = r.crashT, h = Math.max(0, Math.sin(Math.min(1, c / .8) * Math.PI)), f = Math.min(1, c / .8);
      this.body.position.set(.5 * f, h * 1.1 - f * .55, -1.6 * f); this.body.rotation.set(0, 0, 0); this.body.rotation.x = -f * 1.35 - h * 1.2;
      if (f >= 1) this.body.position.y = .62; else this.body.position.y = lerpN(0, .62, f) + h; 
      this.bike.rotation.set(-h * .8, f * 1.3, f * 1.45); this.bike.position.set(-.5 * f, h * .5 + .05 * f, .3 * f);
    } else if (r.state === 'fall') { this.pivot.rotation.x -= (1.5 - r.stT) * 2.4; }
    root.visible = !(r.inv > 0 && r.state === 'ride' && Math.floor(t * 12) % 2 === 0 && !this.fp);
  }
}
const lerpN = (a, b, t) => a + (b - a) * t;
