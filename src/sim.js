// Física arcade, trucos, golpes y rivales. No dibuja nada: así se puede probar sin navegador.
import { S0, FINISH, GAPS, BRIDGE_W, PATHS, RAMPS, ROCKS, LLAMAS, PICKUPS, clamp, lerp, kappa, ground, gapAt, pathD, pathInside, rng, baseY } from './track.js';
// Valores para ajustar el manejo
export const TUNE = { gravity: 14, pedal: 4.2, pedalTop: 19, sprint: 7.5, sprintTop: 31, drag: .006, roll: .25, grass: .11, brake: 11, jump: 3.6, jumpCharge: 3, sprintCost: 20, energyRegen: 2, turnSlow: 2, turnFast: .95, assist: .5 };
export const TRICKS = {
  nohands: { name: 'Sin manos', dur: .65, pts: 100, en: 16 }, superman: { name: 'Superman', dur: .85, pts: 200, en: 24 }, backflip: { name: 'Mortal atrás', dur: 1.05, pts: 350, en: 36 },
  whip: { name: 'Tailwhip', dur: .8, pts: 220, en: 26 }, spin: { name: 'Giro 360', dur: .95, pts: 300, en: 32 } };
export const WEAPONS = ['Puño', 'Patada', 'Palo', 'Botella'];
const SOLID = ROCKS.filter(o => o.r >= .5).sort((a, b) => a.s - b.s);
const REACH = [2.1, 2.5, 3.1, 4];

export class Rider {
  constructor(id, s, d) {
    Object.assign(this, { id, s, d, psi: 0, v: 0, y: ground(s, d), vy: 0, air: false, airT: 0, slope: 0, energy: 60, atk: 0, trick: null, combo: 0, state: 'ride', stT: 0, steer: 0, inv: 0, charge: 0, held: false,
      hit: null, hitCd: 0, stag: 0, boost: 0, regen: 0, time: 0, score: 0, crank: 0, grass: false, brake: false, sprinting: false, ai: null, finish: 0, tricks: 0, kos: 0, spun: 0, landed: 1 });
  }
}
export class Race {
  constructor(opts = {}) {
    this.rand = rng(opts.seed ?? 5); this.t = 0; this.go = false; this.events = [];
    this.pick = PICKUPS.map(p => ({ ...p, off: 0 })); this.llamas = LLAMAS.map(l => ({ ...l }));
    this.riders = [];
    for (let i = 0; i < 6; i++) this.riders.push(new Rider(i, i ? -2 - ((i - 1) % 2) * 5 : -12, i ? [-2, -1.2, 0, 1.2, 2.1][i - 1] : 0));
    this.player = this.riders[0];
    const skill = { facil: .9, normal: .965, dificil: 1.02 }[opts.level || 'normal'];
    this.riders.slice(1).forEach((r, i) => r.ai = { skill: skill + (i - 2) * .018, risk: [.35, .75, .5, .9, .6][i], lane: (i - 2) * .5, path: null, hitWait: 2 + i, tell: 0, aim: 0, trickAt: 0 });
    if (opts.autoplay) this.player.ai = { skill: 1, risk: opts.risk ?? .6, lane: 0, path: null, hitWait: 3, tell: 0, aim: 0, trickAt: 0 };
  }
  emit(type, r, x) { this.events.push({ type, r, ...x }); }
  step(dt, input) {
    if (this.go) this.t += dt;
    for (const l of this.llamas) { const a = this.t * .45 + l.ph, prev = l.d; l.d = l.d0 + l.amp * Math.sin(a); l.dir = l.d >= prev ? 1 : -1; }
    for (const p of this.pick) if (p.off > 0) p.off -= dt;
    for (const r of this.riders) this.stepRider(r, r.ai ? this.think(r, dt) : r.state === 'done' ? {} : input, dt);
    this.contacts(dt);
  }
  place(r) { let n = 1; for (const o of this.riders) if (o !== r && (r.finish ? o.finish && o.finish < r.finish : o.finish || o.s > r.s)) n++; return n; }

  stepRider(r, i, dt) {
    r.inv = Math.max(0, r.inv - dt); r.stag = Math.max(0, r.stag - dt); r.boost = Math.max(0, r.boost - dt); r.hitCd = Math.max(0, r.hitCd - dt); r.regen = Math.max(0, r.regen - dt);
    const T = TUNE;
    if (r.state === 'crash' || r.state === 'fall') return this.stepDown(r, i, dt);
    if (!this.go) { r.y = ground(r.s, r.d); return; }
    const done = r.state === 'done';
    const turn = lerp(T.turnSlow, T.turnFast, clamp(r.v / 22, 0, 1));
    r.steer += clamp((i.steer || 0) - r.steer, -9 * dt, 9 * dt);
    r.brake = !!i.brake && !r.air; r.sprinting = false;
    // --- velocidad ---
    if (!r.air) {
      let a = -9.8 * clamp(r.slope, -.5, .6);
      const skill = r.ai ? r.ai.pace : 1;
      if (done) a -= r.v * .9;
      else if (r.brake) a -= T.brake * Math.min(1, r.v / 3);
      else if (i.sprint && r.energy > 1) { r.sprinting = true; r.energy -= T.sprintCost * dt; a += T.sprint * Math.max(0, 1 - r.v / (T.sprintTop * skill)); }
      else if (i.pedal) a += T.pedal * Math.max(0, 1 - r.v / (T.pedalTop * skill));
      if (r.boost > 0) a += 13 * Math.max(0, 1 - r.v / 33);
      r.grass = pathInside(r.s, r.d) < -.3 && !gapAt(r.s);
      a -= T.drag * r.v * r.v / (skill * skill) + Math.min(T.roll, r.v) + (r.grass ? T.grass * r.v : 0);
      r.v = Math.max(0, r.v + a * dt);
      if (!r.sprinting) r.energy = Math.min(100, r.energy + (T.energyRegen + (r.regen > 0 ? 9 : 0)) * dt);
      if (i.pedal || r.sprinting) r.crank += dt * (3 + r.v * .35) * (r.sprinting ? 1.5 : 1);
    }
    // --- dirección: en el aire la trayectoria es recta ---
    const k = kappa(r.s), sd = r.v * Math.cos(r.psi) / Math.max(.35, 1 - k * r.d);
    const control = r.air ? .25 : (r.brake ? 1.65 : 1) * (r.v < 2 ? r.v / 2 : 1);
    const assist = r.air || r.ai ? 0 : T.assist;
    r.psi += (r.steer * turn * control - k * sd * (1 - assist)) * dt;
    if (!r.ai && !r.air) r.psi -= r.psi * (Math.abs(r.steer) < .15 ? 1.5 : .35) * dt;
    r.psi = clamp(r.psi, -1.1, 1.1);
    const os = r.s, od = r.d, gOld = ground(os, od);
    r.s = Math.max(S0 + 3, r.s + sd * dt); r.d += r.v * Math.sin(r.psi) * dt;
    const gap = gapAt(r.s);
    if (gap && !r.air && Math.abs(od - gap.bridge) < BRIDGE_W) { const m = BRIDGE_W - .35; if (Math.abs(r.d - gap.bridge) > m) { r.d = gap.bridge + clamp(r.d - gap.bridge, -m, m); r.psi *= .5; } r.v = Math.min(r.v, lerp(r.v, 17, dt * 2)); }
    // --- altura ---
    const g = ground(r.s, r.d), dist = Math.max(1e-4, r.v * dt);
    if (g - r.y > .9 && r.y > baseY(r.s) - 4) { if (r.v > 7) return this.crash(r, 'choque'); r.s = os; r.d = od; r.v *= .3; return; }
    if (i.jump) { if (!r.held && r.air && r.airT > .12 && !r.trick) this.startTrick(r, i); if (!r.air) r.charge = Math.min(1, r.charge + dt * 2.2); }
    const release = r.held && !i.jump; r.held = !!i.jump;
    if (i.trick && r.air && !r.trick) this.startTrick(r, i);
    r.vy -= T.gravity * dt; let y = r.y + r.vy * dt;
    if (!r.air) {
      const vg = gOld > -1e3 && g > -1e3 ? (g - gOld) / dt : 0;
      const jump = release && r.charge > 0;
      if (jump) { r.vy = Math.max(r.vy, vg) + T.jump + T.jumpCharge * r.charge; r.y += .02; this.takeoff(r); this.emit('jump', r); r.y += r.vy * dt; }
      else if (g > -1e3 && (y <= g || y - g < .14)) { r.y = g; r.vy = clamp(vg, -14, 11); r.slope = lerp(r.slope, clamp((g - gOld) / dist, -.9, .9), Math.min(1, dt * 14)); if (r.v < .5) r.slope *= .9; }
      else { if (r.held && r.charge > 0) { r.vy += T.jump + T.jumpCharge * r.charge; this.emit('jump', r); } this.takeoff(r); r.y = y; }
    } else {
      r.airT += dt; r.y = y; r.charge = 0;
      if (r.trick) { const t = r.trick; t.t += dt; if (t.t >= t.def.dur) { r.trick = null; r.combo++; r.tricks++; const m = r.combo; r.score += t.def.pts * m; r.energy = Math.min(100, r.energy + t.def.en); this.addAtk(r, .34); this.emit('trick', r, { name: t.def.name, pts: t.def.pts * m, combo: m }); } }
      if (y <= g) {
        const g2 = ground(r.s + sd * .03, r.d + r.v * Math.sin(r.psi) * .03), vg = g2 > -1e3 ? (g2 - g) / .03 : 0, impact = vg - r.vy;
        r.y = g; r.vy = vg; r.air = false; r.slope = clamp(vg / Math.max(4, r.v), -.6, .6); r.landed = 0;
        if (r.trick && r.trick.t < r.trick.def.dur * .86) { r.trick = null; return this.crash(r, 'truco'); }
        r.trick = null; r.combo = 0;
        if (impact > 20) return this.crash(r, 'caída');
        if (impact > 3) { r.v *= 1 - clamp((impact - 8) * .02, 0, .2); this.emit('land', r, { impact }); }
      }
    }
    r.landed += dt;
    if (r.y < baseY(r.s) - 16) return this.fall(r);
    // --- golpes ---
    if (!done && r.hitCd <= 0 && (i.hitL || i.hitR) && !r.trick) { r.hit = { side: i.hitL ? -1 : 1, t: 0, done: false }; r.hitCd = .55; this.emit('swing', r); }
    if (r.hit) { r.hit.t += dt; if (!r.hit.done && r.hit.t > .12) { r.hit.done = true; this.strike(r); } if (r.hit.t > .4) r.hit = null; }
    this.objects(r);
    if (r.s >= FINISH && !r.finish) { r.finish = this.t; r.state = 'done'; this.emit('finish', r); }
  }
  takeoff(r) { r.air = true; r.airT = 0; r.charge = 0; r.combo = 0; }
  startTrick(r, i) {
    const x = i.steer || 0, y = i.up || 0; let k = 'nohands';
    if (Math.max(Math.abs(x), Math.abs(y)) > .4) k = Math.abs(x) > Math.abs(y) ? (x < 0 ? 'whip' : 'spin') : y > 0 ? 'superman' : 'backflip';
    r.trick = { k, t: 0, def: TRICKS[k] }; this.emit('trickStart', r);
  }
  addAtk(r, n) { const a = Math.floor(r.atk); r.atk = Math.min(3, r.atk + n); if (Math.floor(r.atk) > a) this.emit('level', r, { name: WEAPONS[Math.floor(r.atk)] }); }
  crash(r, why, by) {
    if (r.inv > 0 || r.state !== 'ride') { if (r.state === 'ride') { r.v *= .6; } return; }
    r.state = 'crash'; r.stT = 2.3; r.trick = null; r.hit = null; r.charge = 0; r.atk = Math.max(0, r.atk - 1); r.crashV = Math.min(r.v, 16); r.crashY = r.y; r.crashT = 0; r.combo = 0; this.emit('crash', r, { why, by });
  }
  fall(r) { r.state = 'fall'; r.stT = 1.5; r.trick = null; r.hit = null; r.atk = Math.max(0, r.atk - 1); this.emit('fall', r); }
  stepDown(r, i, dt) {
    r.stT -= dt * (r.regen > 0 ? 1.7 : 1); if (i.jump && !r.held) r.stT -= .16; r.held = !!i.jump;
    if (r.ai) r.stT -= dt * .15;
    if (r.state === 'crash') {
      r.crashT += dt; r.crashV *= Math.exp(-2.2 * dt); const ns = r.s + r.crashV * dt, g = ground(ns, r.d);
      if (g > -1e3 && g - r.y < 1.6) { r.s = ns; r.vy -= 14 * dt; r.y = Math.max(g, r.y + r.vy * dt); if (r.y === g) r.vy = 0; }
    } else { r.vy -= 14 * dt; r.y += r.vy * dt; }
    if (r.stT <= 0) this.respawn(r);
  }
  respawn(r) {
    let s = r.s; const g = GAPS.find(q => s > q.a - 9 && s < q.b + 4); if (g) s = g.b + 5;
    let best = 0, bd = 1e9; for (const p of PATHS) { const q = pathD(p, s); if (q !== null && Math.abs(q - r.d) < bd) { bd = Math.abs(q - r.d); best = q; } }
    for (const q of RAMPS) if (s > q.s - 4 && s < q.s + q.len + 1 && Math.abs(best - q.d) < q.w) s = q.s + q.len + 2;
    if (gapAt(s)) s = gapAt(s).b + 5;
    Object.assign(r, { s, d: best, psi: 0, v: 8, vy: 0, y: ground(s, best), air: false, state: 'ride', slope: 0, inv: 2.2, held: true, charge: 0, steer: 0, stag: 0 });
    if (r.ai) r.ai.path = null; this.emit('respawn', r);
  }
  strike(r) {
    const lv = Math.floor(r.atk), reach = REACH[lv]; let best = null, bd = 99;
    for (const o of this.riders) {
      if (o === r || o.state !== 'ride' || o.inv > 0 || Math.abs(o.y - r.y) > 1.5) continue;
      const ds = o.s - r.s, dd = (o.d - r.d) * r.hit.side;
      if (ds < -2.3 || ds > (lv === 3 ? 10 : 2.6) || dd < -.25 || dd > reach) continue;
      const m = Math.abs(ds) + dd; if (m < bd) { bd = m; best = o; }
    }
    if (!best) return;
    best.psi += r.hit.side * .18; this.addAtk(r, .5); r.energy = Math.min(100, r.energy + 14); r.score += 150;
    const ko = lv > 0 || best.stag > 0; this.emit('hit', r, { target: best, ko, lv });
    if (ko) { r.kos++; this.crash(best, 'golpe', r); } else { best.stag = 5; best.v *= .82; }
  }
  objects(r) {
    if (r.state !== 'ride') return;
    const gy = ground(r.s, r.d), h = r.y - (gy > -1e3 ? gy : r.y);
    for (const o of SOLID) { const a = o.s - r.s; if (a < -2) continue; if (a > 2) break; const b = o.d - r.d; if (a * a + b * b < (o.r * .8 + .25) ** 2 && h < o.r * .75) { if (r.v > 7) return this.crash(r, 'roca'); r.v *= .5; r.d -= Math.sign(b) * .1; } }
    for (const l of this.llamas) { const a = l.s - r.s, b = l.d - r.d; if (Math.abs(a) < .8 && Math.abs(b) < 1 && h < 1.3) return this.crash(r, 'llama'); }
    for (const p of this.pick) if (p.off <= 0 && Math.abs(p.s - r.s) < 1.2 && Math.abs(p.d - r.d) < 1.3 && h < 2.5) {
      p.off = 6; if (p.t === 'e') r.energy = Math.min(100, r.energy + 35); else if (p.t === 'b') r.boost = 1.6; else r.regen = 12; this.emit('pickup', r, { t: p.t });
    }
  }
  contacts() {
    const a = this.riders; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
      const p = a[i], q = a[j]; if (p.state !== 'ride' || q.state !== 'ride' || Math.abs(p.s - q.s) > 1.5 || Math.abs(p.y - q.y) > 1.2) continue;
      const dd = q.d - p.d, m = .75 - Math.abs(dd); if (m > 0) { const k = (dd >= 0 ? 1 : -1) * m * .5; if (!gapAt(p.s)) p.d -= k; if (!gapAt(q.s)) q.d += k; }
    }
  }
  // --- rivales ---
  think(r, dt) {
    const A = r.ai, P = this.player, diff = P.s - r.s;
    A.pace = A.skill * (P.ai ? 1 : 1 + clamp(diff / 900, -.07, .07));
    const look = r.s + 4 + r.v * .75;
    let d = A.path ? pathD(A.path, look) : null;
    if (d === null) {
      const opts = PATHS.map(p => [p, pathD(p, look + 4)]).filter(o => o[1] !== null && Math.abs(o[1] - r.d) < 6);
      const wantFast = this.rand() < A.risk; A.path = (opts.find(o => (o[0].name === 'rápida') === wantFast) || opts[0] || [PATHS[0]])[0];
      d = pathD(A.path, look) ?? 0; 
    }
    // en cada bifurcación vuelve a elegir
    if (A.path.name === 'segura' || A.path.name === 'rápida') for (const p of PATHS) if (p !== A.path && p !== A.last && look >= p.pts[0][0] && look < p.pts[0][0] + 12 && Math.abs(p.pts[0][1] - r.d) < 4) { A.last = p; if (this.rand() < A.risk * (p.name === 'extrema' ? .5 : 1)) { A.path = p; d = pathD(p, look); } }
    const g = gapAt(look) || gapAt(look + 14), ramp = RAMPS.find(q => q.s + q.len > r.s && q.s < r.s + 30 && Math.abs(q.d - d) < 2.5);
    let lane = g || ramp ? 0 : A.lane;
    for (const o of ROCKS) if (o.onPath && o.s > r.s && o.s < r.s + 28 && Math.abs(o.d - (d + lane)) < 1.6) lane = o.d - d + (o.d > d ? -1.9 : 1.9);
    for (const l of this.llamas) if (l.s > r.s && l.s < r.s + 26 && Math.abs(l.d - (d + lane)) < 2) lane = l.d - d + (l.d > d ? -2.4 : 2.4);
    const turn = lerp(TUNE.turnSlow, TUNE.turnFast, clamp(r.v / 22, 0, 1));
    const want = clamp((d + lane - r.d) / Math.max(6, r.v * .8), -.6, .6);
    const k = kappa(r.s); const steer = clamp(((want - r.psi) * 3.2 + k * r.v) / turn, -1, 1);
    const i = { steer: r.air ? 0 : steer, pedal: true, up: 0 };
    const jumpGap = ramp && ramp.gap;
    i.sprint = r.energy > (A.sp ? 5 : 45) || (jumpGap && r.energy > 3); A.sp = i.sprint;
    if (ramp && r.s > ramp.s && !r.air) { if (jumpGap || this.rand() < .5 || r.held) i.jump = true; }
    else if (r.held && !r.air) i.jump = false;
    if (r.air && r.airT > .15 && !r.trick && !A.tried) { A.tried = true; const gy = ground(r.s + r.v * .7, r.d); if (r.vy > 2.5 && gy > -1e3 && this.rand() < .6) { i.trick = true; i.steer = this.rand() < .5 ? -1 : 1; } }
    if (!r.air) A.tried = false;
    // golpear al vecino, con aviso previo
    A.hitWait -= dt;
    if (A.tell > 0) { A.tell -= dt; if (A.tell <= 0) { if (A.aim < 0) i.hitL = true; else i.hitR = true; A.hitWait = 4 + this.rand() * 5; } }
    else if (A.hitWait <= 0 && this.t > 8 && !r.air) for (const o of this.riders) if (o !== r && o.state === 'ride' && o.inv <= 0 && Math.abs(o.s - r.s) < 2.2 && Math.abs(o.d - r.d) < 2.3) { if (o === P || this.rand() < .02) { A.aim = Math.sign(o.d - r.d) || 1; A.tell = .6; if (o === P) this.emit('warn', r, { side: -A.aim }); break; } }
    return i;
  }
}
