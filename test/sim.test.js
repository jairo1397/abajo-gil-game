// Comprueba sin navegador que la pista se puede terminar y que las tres rutas funcionan.
import assert from 'node:assert/strict';
import { Race } from '../src/sim.js';
import { GAPS, PATHS, pathD, ground, S0, S1, gapAt } from '../src/track.js';
for (const p of PATHS) for (let s = p.pts[0][0] + 1; s < p.pts.at(-1)[0]; s++) { const g = gapAt(s), d = pathD(p, s); if (!g) assert(ground(s, d) > -1e3, `ruta ${p.name} sin suelo en ${s}`); }
assert(GAPS.every(g => ground((g.a + g.b) / 2, g.bridge) > -1e3), 'puente sin suelo');
function run(opts, control) { const g = new Race(opts), falls = []; g.go = true; while (g.t < 400 && !g.player.finish) { g.step(1 / 60, control ? control(g.player) : {}); for (const e of g.events) { assert(Number.isFinite(e.r.s + e.r.d + e.r.y)); if (e.type === 'fall' && e.r.ai) falls.push(e.r.s); } g.events.length = 0; } assert(g.player.finish > 100 && g.player.finish < 300, 'la carrera no termina'); return { t: g.player.finish, falls }; }
for (const risk of [0, .5, 1]) for (const seed of [1, 2]) { const r = run({ seed, autoplay: true, risk }); assert(r.falls.length <= 2, 'demasiadas caídas al vacío: ' + r.falls); console.log(`riesgo ${risk}: ${r.t.toFixed(1)} s`); }
const casual = run({ seed: 3 }, p => { const d = pathD(PATHS[0], p.s + 18) - p.d; return { pedal: true, steer: Math.abs(d) > 1 ? Math.sign(d) * .7 : 0 }; }); console.log(`jugador casual: ${casual.t.toFixed(1)} s`);
// saltar y completar un truco suma energía
{ const g = new Race({ seed: 1 }), p = g.player; g.go = true; g.riders.length = 1; p.v = 15; p.y += 7; p.air = true; p.energy = 10; for (let i = 0; i < 90 && !p.tricks; i++) g.step(1 / 60, { jump: i > 10 }); assert.equal(p.tricks, 1); assert(p.energy > 20); }
console.log('todo bien');
