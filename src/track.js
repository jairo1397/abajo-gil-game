// Forma de la montaña: eje de la pista, rutas, rampas, huecos y altura del suelo.
// Todo se calcula en coordenadas de pista: s = metros recorridos, d = metros a la derecha del eje.
export const S0 = -40, S1 = 2700, FINISH = 2560;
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

// [inicio, largo, grados]; positivo = derecha
const CURVES = [[60, 110, 40], [185, 140, -75], [340, 130, 65], [475, 90, -30], [680, 140, -60], [835, 150, 80], [1000, 130, -55], [1130, 100, 35],
  [1340, 130, 60], [1485, 160, -90], [1660, 130, 60], [1800, 100, -30], [2010, 130, -55], [2155, 150, 85], [2320, 130, -60], [2460, 80, 30]];
// Huecos entre islas: el puente es la ruta segura, la rampa es la rápida
export const GAPS = [{ a: 600, b: 626, bridge: -8, jump: 8 }, { a: 1260, b: 1288, bridge: -8, jump: 8 }, { a: 1930, b: 1959, bridge: 8, jump: -8 }];
export const BRIDGE_W = 2.5;
export const PATHS = [
  { name: 'segura', w: 3.3, pts: [[-40, 0], [150, 0], [230, -9], [480, -9], [580, -8], [650, -8], [720, 0], [780, 0], [850, -10], [1080, -10], [1180, -8], [1310, -8], [1370, 0], [1440, 0], [1520, 10], [1760, 10], [1850, 8], [1985, 8], [2050, 0], [2120, 0], [2200, -10], [2400, -9], [2480, 0], [2700, 0]] },
  { name: 'rápida', w: 2.7, pts: [[150, 0], [230, 9], [480, 9], [580, 8], [650, 8], [720, 0]] },
  { name: 'rápida', w: 2.7, pts: [[780, 0], [850, 10], [1080, 10], [1180, 8], [1310, 8], [1370, 0]] },
  { name: 'rápida', w: 2.7, pts: [[1440, 0], [1520, -10], [1760, -10], [1850, -8], [1985, -8], [2050, 0]] },
  { name: 'rápida', w: 2.7, pts: [[2120, 0], [2200, 10], [2400, 9], [2480, 0]] },
  { name: 'extrema', w: 1.9, pts: [[870, 10], [930, 19.5], [1060, 19.5], [1115, 9.5]] },
  { name: 'extrema', w: 1.9, pts: [[1540, -10], [1610, -20], [1730, -20], [1790, -9.5]] },
];
export function pathD(p, s) {
  const a = p.pts; if (s < a[0][0] || s > a[a.length - 1][0]) return null;
  let i = 1; while (a[i][0] < s) i++;
  return lerp(a[i - 1][1], a[i][1], smooth(a[i - 1][0], a[i][0], s));
}
export const RAMPS = [
  { s: 108, len: 7, h: 1.2, d: 0, w: 2.4 },
  { s: 290, len: 7, h: 1.6, d: 9, w: 2.2 }, { s: 400, len: 7, h: 1.7, d: 9, w: 2.2 }, { s: 420, len: 6, h: .9, d: -9, w: 2.4 },
  { s: 590, len: 10, h: 2.3, d: 8, w: 2.8, gap: 1 },
  { s: 745, len: 7, h: 1.3, d: 0, w: 2.6 }, { s: 900, len: 7, h: 1.6, d: 10, w: 2 }, { s: 975, len: 9, h: 2.6, d: 19.5, w: 1.9 }, { s: 1125, len: 7, h: 1.6, d: 9.3, w: 2.2 },
  { s: 1250, len: 10, h: 2.4, d: 8, w: 2.8, gap: 1 },
  { s: 1410, len: 7, h: 1.4, d: 0, w: 2.6 }, { s: 1570, len: 7, h: 1.6, d: -10, w: 2 }, { s: 1655, len: 9, h: 2.8, d: -20, w: 1.9 }, { s: 1640, len: 6, h: 1, d: 10, w: 2.4 },
  { s: 1920, len: 10, h: 2.5, d: -8, w: 2.8, gap: 1 },
  { s: 2085, len: 7, h: 1.4, d: 0, w: 2.6 }, { s: 2260, len: 7, h: 1.7, d: 9.7, w: 2.2 }, { s: 2350, len: 7, h: 1.7, d: 9.2, w: 2.2 }, { s: 2510, len: 8, h: 1.9, d: 0, w: 3 },
];

const N = S1 - S0 + 1, cx = new Float64Array(N), cz = new Float64Array(N), cy = new Float64Array(N), th = new Float64Array(N), ka = new Float64Array(N);
{
  let x = 0, z = 0, t = 0, y = 0;
  for (let i = 0; i < N; i++) {
    const s = S0 + i; let k = 0;
    for (const [a, l, deg] of CURVES) if (s > a && s < a + l) k += deg * Math.PI / 180 / l * (1 - Math.cos((s - a) / l * 2 * Math.PI));
    ka[i] = k; th[i] = t; cx[i] = x; cz[i] = z; cy[i] = y;
    let g = .135 + .05 * Math.sin(s / 47) + .03 * Math.sin(s / 21 + 1);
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
export function edge(s, side) { return Math.min(25 + 9 * fbm(s / 34 + (side > 0 ? 50 : 0), 3.3), 13.5 + gapDist(s) * .55 + 2 * noise(s / 3, side * 9)); }
// Distancia al borde del camino más cercano (positivo = dentro del camino)
export function pathInside(s, d) { let m = -99; for (const p of PATHS) { const q = pathD(p, s); if (q !== null) m = Math.max(m, p.w - Math.abs(d - q)); } return m; }
export function terrain(s, d) {
  const out = -pathInside(s, d), k = smooth(0, 7, out), side = d > 0 ? 1 : 0, a = Math.abs(d);
  const hill = Math.max(0, a - 13) * (noise(s / 55, side * 31 + 5) - .42) * .75;
  return baseY(s) + k * ((fbm(s / 7, d / 7) - .38) * 2.6 + hill) + (out < 0 ? 0 : .12 * smooth(0, .8, out));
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
export const ROCKS = [], LLAMAS = [], PICKUPS = [];
for (let s = 40; s < 2540; s += 2.2) {
  const d = (R() * 2 - 1) * 27, r = .35 + R() * R() * 1.5, ins = pathInside(s, d);
  if (gapDist(s) < 8 || Math.abs(d) > edge(s, Math.sign(d)) - 1.5 || ins > -r - .5) continue;
  ROCKS.push({ s, d, r, rot: R() * 6.3, k: R() });
}
for (const [s, d] of [[262, -7.4], [350, 7.6], [455, -10.6], [890, -8.2], [950, 11.6], [1010, -11.8], [1165, -6.4], [1550, 11.8], [1620, -8.5], [1700, 8.4], [1745, -11.6], [2235, -11.7], [2310, 11], [2370, -7.6]])
  ROCKS.push({ s, d, r: .6, rot: R() * 6, k: .5, onPath: true });
for (const [s, d, a] of [[320, -9, 4], [700, 2, 4], [930, -10, 4], [1390, 0, 4], [1590, 10, 4], [2070, 0, 3.5], [2290, -10, 4]]) LLAMAS.push({ s, d0: d, amp: a, ph: R() * 6, d, dir: 1 });
for (const [s, d, t] of [[170, 0, 'e'], [330, 9, 'e'], [375, -9, 'e'], [430, 9, 'b'], [565, 8, 'b'], [670, -8, 'e'], [770, 0, 'r'], [870, -10, 'e'], [935, 19.5, 'b'], [1000, 19.5, 'e'], [1030, 19.5, 'e'], [1060, -10, 'e'], [1100, 10, 'e'], [1222, 8, 'b'], [1330, -7, 'e'], [1430, 0, 'r'], [1500, 9, 'e'], [1540, -10, 'e'], [1615, -20, 'b'], [1685, -20, 'e'], [1710, -20, 'e'], [1740, 10, 'e'], [1890, -8, 'b'], [1890, 8, 'e'], [2030, 2, 'r'], [2110, 0, 'e'], [2240, 10, 'b'], [2240, -10, 'e'], [2400, 9, 'e'], [2420, -9, 'e'], [2490, 0, 'b']])
  PICKUPS.push({ s, d, t, off: 0 });
