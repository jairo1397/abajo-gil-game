// Forma de la montaña: eje de la pista, rutas, rampas, huecos y altura del suelo.
// Todo se calcula en coordenadas de pista: s = metros recorridos, d = metros a la derecha del eje.
export const S0 = -40, S1 = 3500, FINISH = 3360;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h2 = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v);
}
export const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 7, y * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 3) * .15;

// [inicio, largo, grados]; positivo = derecha. Curvas amplias: el mapa mide unos 130 m de ancho
const CURVES = [[70, 230, 50], [310, 260, -70], [690, 240, 65], [940, 260, -70], [1200, 210, 50], [1490, 240, -65], [1740, 260, 70], [2010, 170, -30], [2250, 240, 60], [2500, 280, -75], [2890, 230, -45], [3130, 210, 55]];
// Huecos entre islas: el puente es la ruta segura, las rampas son las rápidas
export const GAPS = [{ a: 640, b: 668, bridge: -4, jumps: [-32, 32] }, { a: 1440, b: 1470, bridge: 2, jumps: [-32, 32] }, { a: 2200, b: 2230, bridge: 0, jumps: [-32, 32] }, { a: 2840, b: 2872, bridge: -2, jumps: [-32, 32] }];
export const BRIDGE_W = 3.3;
// Rutas: puntos [metros, desvío lateral, altura extra sobre la ladera]
const seg = (pts, i, s) => smooth(pts[i - 1][0], pts[i][0], s);
function pathAt(p, s, k) { const a = p.pts; if (s < a[0][0] || s > a[a.length - 1][0]) return null; let i = 1; while (a[i][0] < s) i++; return lerp(a[i - 1][k] || 0, a[i][k] || 0, seg(a, i, s)); }
export const pathD = (p, s) => pathAt(p, s, 1), pathE = (p, s) => pathAt(p, s, 2);
const A = { name: 'segura', w: 5, pts: [[-40, 0], [120, 0], [230, -10, 1], [380, 6, 1], [520, -6], [610, -4], [700, -4], [800, 10, -1], [950, -8, -1], [1100, 8, 1], [1280, -6, 1], [1410, 2], [1500, 2], [1600, -10, 1], [1760, 8, 2], [1930, -6], [2080, 6, 1], [2170, 0], [2260, 0], [2380, 10, -1], [2540, -8], [2700, 8, 1], [2810, -2], [2900, -2], [3000, 8, 1], [3130, -4], [3260, 0], [3500, 0]] };
const L = { name: 'rápida', w: 4.2, pts: [[110, -4], [230, -34, 3], [380, -26, 5], [520, -38, 2], [605, -32], [705, -32], [820, -40, -4], [960, -30, -6], [1120, -42, -3], [1280, -30, 3], [1405, -32], [1505, -32], [1620, -42, 5], [1780, -28, 7], [1940, -40, 3], [2090, -30, 1], [2165, -32], [2265, -32], [2400, -42, -5], [2560, -28, -6], [2700, -38, -2], [2805, -32], [2905, -32], [3020, -36, 4], [3140, -24, 3], [3270, -2]] };
const Rr = { name: 'rápida', w: 4.2, pts: [[110, 4], [230, 32, -4], [380, 42, -6], [520, 30, -3], [605, 32], [705, 32], [820, 42, 4], [980, 30, 6], [1120, 40, 3], [1280, 32, -3], [1405, 32], [1505, 32], [1640, 28, -6], [1780, 42, -4], [1940, 30, -2], [2090, 38], [2165, 32], [2265, 32], [2400, 30, 5], [2560, 42, 7], [2700, 32, 3], [2805, 32], [2905, 32], [3020, 30, -5], [3140, 26, -3], [3270, 2]] };
const on = (p, s) => [s, pathD(p, s), pathE(p, s)];
const ext = (p, s0, mid, s1) => ({ name: 'extrema', w: 2.9, pts: [on(p, s0), ...mid, on(p, s1)] }), link = (p, s0, q, s1) => ({ name: 'enlace', w: 3.4, pts: [on(p, s0), on(q, s1)] });
const X = [ext(Rr, 390, [[455, 55, -3], [530, 53, 1]], 608), ext(L, 830, [[900, -56, 1], [1050, -56, 3]], 1135), ext(Rr, 1540, [[1620, 52, 2], [1710, 56, 3]], 1800), ext(L, 1800, [[1870, -55, 9], [2010, -55, 5]], 2100), ext(Rr, 2290, [[2360, 54, 8], [2480, 57, 9]], 2590), ext(L, 2430, [[2500, -55, -1], [2630, -56, 1]], 2740)];
const LINKS = [link(A, 250, Rr, 355), link(L, 400, A, 505), link(A, 780, L, 900), link(Rr, 1000, A, 1110), link(L, 1150, A, 1260), link(A, 1580, Rr, 1690), link(Rr, 1850, A, 1960), link(A, 2270, L, 2380), link(L, 2560, A, 2670), link(A, 2590, Rr, 2700), link(Rr, 2930, A, 3040), link(A, 2920, L, 3020)];
export const PATHS = [A, L, Rr, { name: 'salida', w: 8, pts: [[-40, 0], [150, 0]] }, { name: 'salida', w: 8, pts: [[3230, 0], [3500, 0]] }, ...X, ...LINKS];
const ramp = (p, s, len, h, w, gap) => ({ s, len, h, d: pathD(p, s + len * .6), w, gap });
export const RAMPS = [ramp(A, 92, 8, 1.3, 4), ramp(L, 290, 8, 1.9, 3.3), ramp(L, 470, 8, 1.9, 3.3), ramp(Rr, 300, 8, 1.8, 3.3), ramp(Rr, 450, 8, 1.8, 3.3), ramp(A, 430, 7, 1.1, 3.6), ramp(X[0], 490, 9, 2.8, 2.6),
  ramp(L, 760, 8, 1.7, 3.3), ramp(Rr, 780, 8, 1.9, 3.3), ramp(Rr, 1080, 8, 2, 3.3), ramp(A, 880, 7, 1.2, 3.6), ramp(X[1], 940, 9, 2.9, 2.6), ramp(X[1], 1030, 9, 2.6, 2.6), ramp(L, 1230, 8, 2, 3.3), ramp(Rr, 1330, 8, 1.8, 3.3), ramp(A, 1180, 7, 1.3, 3.6),
  ramp(L, 1590, 8, 1.8, 3.3), ramp(L, 1730, 8, 2.1, 3.3), ramp(Rr, 1740, 8, 1.8, 3.3), ramp(A, 1690, 7, 1.3, 3.6), ramp(X[2], 1660, 9, 2.8, 2.6), ramp(X[3], 1900, 9, 3, 2.6), ramp(X[3], 1985, 9, 2.6, 2.6), ramp(Rr, 2020, 8, 2, 3.3), ramp(A, 2030, 7, 1.3, 3.6),
  ramp(L, 2330, 8, 1.8, 3.3), ramp(L, 2660, 8, 2, 3.3), ramp(Rr, 2460, 8, 2.1, 3.3), ramp(Rr, 2650, 8, 1.9, 3.3), ramp(A, 2470, 7, 1.3, 3.6), ramp(X[4], 2400, 9, 3, 2.6), ramp(X[5], 2560, 9, 2.8, 2.6), ramp(L, 3070, 8, 2, 3.3), ramp(Rr, 3070, 8, 2, 3.3), ramp(A, 3180, 8, 1.7, 4), ramp(A, 3300, 9, 2.2, 5)];
for (const g of GAPS) for (const d of g.jumps) RAMPS.push({ s: g.a - 12, len: 12, h: 2.7, d, w: 4, gap: 1 });

const N = S1 - S0 + 1, cx = new Float64Array(N), cz = new Float64Array(N), cy = new Float64Array(N), th = new Float64Array(N), ka = new Float64Array(N);
{
  let x = 0, z = 0, t = 0, y = 0;
  for (let i = 0; i < N; i++) {
    const s = S0 + i; let k = 0;
    for (const [a, l, deg] of CURVES) if (s > a && s < a + l) k += deg * Math.PI / 180 / l * (1 - Math.cos((s - a) / l * 2 * Math.PI));
    ka[i] = k; th[i] = t; cx[i] = x; cz[i] = z; cy[i] = y;
    let g = .15 + .05 * Math.sin(s / 47) + .03 * Math.sin(s / 21 + 1);
    for (const q of GAPS) g = lerp(g, .26, smooth(q.a - 14, q.a + 2, s) * (1 - smooth(q.b - 2, q.b + 30, s)));
    g *= smooth(-12, 25, s) * (1 - .85 * smooth(FINISH, FINISH + 50, s));
    x += Math.sin(t); z -= Math.cos(t); t += k; y -= g;
  }
}
const samp = (arr, s) => { const f = clamp(s - S0, 0, N - 1.001), i = f | 0; return arr[i] + (arr[i + 1] - arr[i]) * (f - i); };
export const kappa = s => samp(ka, s), heading = s => samp(th, s), baseY = s => samp(cy, s);
export function place(s, d, out = {}) { const t = heading(s); out.x = samp(cx, s) + Math.cos(t) * d; out.z = samp(cz, s) + Math.sin(t) * d; return out; }

export const gapAt = s => GAPS.find(g => s > g.a && s < g.b) || null;
function gapDist(s) { let m = Math.min(s - S0, S1 - s); for (const g of GAPS) m = Math.min(m, s < (g.a + g.b) / 2 ? Math.abs(g.a - s) : Math.abs(s - g.b)); return m; }
// Borde de la isla a cada lado
export function edge(s, side) { return Math.min(63 + 13 * fbm(s / 40 + (side > 0 ? 50 : 0), 3.3), 41 + gapDist(s) * .6 + 3 * noise(s / 3, side * 9)); }
// Distancia al borde del camino más cercano (positivo = dentro del camino)
let blendE = 0;
export function pathInside(s, d) {
  let m = -99, sw = 0, se = 0;
  for (const p of PATHS) { const a = p.pts; if (s < a[0][0] || s > a[a.length - 1][0]) continue; const o = p.w - Math.abs(d - pathD(p, s)); if (o > m) m = o; const q = 1 / (Math.max(0, -o) + .3), w = q * q; sw += w; se += w * pathE(p, s); }
  blendE = sw ? se / sw : 0; return m;
}
// Cada ruta tiene su propia altura y entre ellas se levantan lomas
export function terrain(s, d) {
  const out = -pathInside(s, d), e = blendE, k = smooth(0, 7, out), crest = smooth(3, 13, out);
  return baseY(s) + e + k * (fbm(s / 7, d / 7) - .38) * 2.4 + crest * noise(s / 38 + 9, d / 19 + 31) * 6.5 + (out < 0 ? 0 : .12 * smooth(0, .8, out));
}
export function rampAt(s, d) { for (const r of RAMPS) if (s >= r.s && s <= r.s + r.len && Math.abs(d - r.d) < r.w) return r; return null; }
export function ground(s, d) {
  const g = gapAt(s);
  if (g) return Math.abs(d - g.bridge) < BRIDGE_W ? baseY(s) - .7 * Math.sin((s - g.a) / (g.b - g.a) * Math.PI) : -1e4;
  if (Math.abs(d) > edge(s, d > 0 ? 1 : -1)) return -1e4;
  const r = rampAt(s, d), h = terrain(s, d);
  return r ? h + r.h * Math.pow((s - r.s) / r.len, 1.35) : h;
}

// Obstáculos y objetos
const R = rng(77);
export const ROCKS = [], LLAMAS = [], PICKUPS = [], ROLLERS = [];
const addRock = (s, d, r, k) => ROCKS.push({ s, d, r, rot: R() * 6.3, k: k ?? R() });
for (let s = 40; s < 3340; s += 1.5) { const d = (R() * 2 - 1) * 68, r = .25 + R() * R() * 1.5, ins = pathInside(s, d); if (gapDist(s) < 8 || Math.abs(d) > edge(s, Math.sign(d)) - 1.5 || ins > -r - .6) continue; addRock(s, d, r); }
// peñascos que separan las rutas
for (let s = 150; s < 3250; s += 9) { const d = (R() * 2 - 1) * 50, r = 2 + R() * 2.6; if (gapDist(s) < 16 || pathInside(s, d) > -r - 3) continue; addRock(s, d, r); }
// piedras sueltas dentro del camino: sacuden y frenan, pero no tiran
for (let s = 210; s < 3250; s += 15) { const p = PATHS[[0, 1, 2][R() * 3 | 0]], d = pathD(p, s) + (R() * 2 - 1) * p.w * .8; if (gapDist(s) < 18 || rampNear(s, d)) continue; ROCKS.push({ s, d, r: R() < .2 ? .7 : .26 + R() * .22, rot: R() * 6, k: R(), onPath: true }); }
function rampNear(s, d) { return RAMPS.some(r => s > r.s - 6 && s < r.s + r.len + 3 && Math.abs(d - r.d) < r.w + 1); }
for (const [p, s] of [[A, 345], [A, 760], [Rr, 900], [A, 1040], [L, 1330], [A, 1550], [A, 1880], [L, 2050], [A, 2330], [Rr, 2740], [A, 2960]]) LLAMAS.push({ s, d0: pathD(p, s), amp: 5, ph: R() * 6, d: pathD(p, s), dir: 1 });
// rocas que ruedan cruzando el camino
for (const [p, s] of [[L, 440], [A, 560], [Rr, 1040], [L, 1180], [A, 1360], [Rr, 1900], [A, 2110], [L, 2480], [Rr, 2540], [A, 2760], [L, 3120], [A, 3225]]) ROLLERS.push({ s, d0: pathD(p, s), side: R() < .5 ? -1 : 1, r: 1.05 + R() * .35, ph: R() * 5, d: 99, on: false });
const pick = (p, s, t, dx = 0) => { if (!rampNear(s, pathD(p, s) + dx)) PICKUPS.push({ s, d: pathD(p, s) + dx, t, off: 0 }); };
for (let s = 180; s < 3300; s += 125) pick(A, s, 'e', (R() - .5) * 5);
for (let s = 200; s < 3200; s += 85) { pick(L, s, 'e', (R() - .5) * 4); pick(Rr, s + 40, 'e', (R() - .5) * 4); }
for (const g of GAPS) { pick(L, g.a - 62, 'b'); pick(Rr, g.a - 62, 'b'); pick(A, g.b + 40, 'r'); }
for (const s of [260, 820, 1150, 1700, 2000, 2400, 3060]) { pick(L, s, 'b'); pick(Rr, s + 15, 'b'); }
for (const s of [500, 1000, 1620, 2400, 3090, 3290]) pick(A, s, 'b');
for (const p of X) { const a = p.pts[1][0], b = p.pts[2][0]; pick(p, a - 12, 'b'); pick(p, (a + b) / 2, 'e'); pick(p, b - 12, 'e'); pick(p, b + 22, 'b'); }
