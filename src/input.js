// Une táctil, teclado y mando en una sola orden para el corredor.
const keys = {}, touch = { x: 0, y: 0, on: false }, btn = {}; const once = new Set();
export const input = { mode: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys', onAction: () => {} };
const act = a => input.onAction(a);
export function setupInput(root) {
  addEventListener('keydown', e => { if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && e.target.tagName !== 'BUTTON') e.preventDefault(); if (e.repeat) return; setMode('keys'); keys[e.code] = true; if (e.code === 'KeyJ') once.add('hitL'); if (e.code === 'KeyL') once.add('hitR'); if (e.code === 'KeyK') once.add('trick'); if (e.code === 'KeyC') act('camera'); if (e.code === 'Escape' || e.code === 'KeyP') act('pause'); if (e.code === 'KeyR') act('reset'); });
  addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', clear);
  const pad = root.querySelector('#stick'), knob = pad.querySelector('i'); let id = null, ox = 0, oy = 0;
  const zone = root.querySelector('#zone');
  zone.addEventListener('pointerdown', e => { if (id !== null) return; setMode('touch'); id = e.pointerId; zone.setPointerCapture(id); ox = e.clientX; oy = e.clientY; pad.style.left = ox + 'px'; pad.style.top = oy + 'px'; pad.classList.add('on'); e.preventDefault(); });
  zone.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const R = 52; let x = e.clientX - ox, y = e.clientY - oy; const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; } touch.x = x / R; touch.y = -y / R; knob.style.transform = `translate(${x}px,${y}px)`; });
  const end = e => { if (e.pointerId !== id) return; id = null; touch.x = touch.y = 0; knob.style.transform = ''; pad.classList.remove('on'); pad.style.left = pad.style.top = ''; };
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(n, end);
  for (const b of root.querySelectorAll('[data-b]')) {
    const k = b.dataset.b; b.addEventListener('pointerdown', e => { e.preventDefault(); setMode('touch'); b.setPointerCapture(e.pointerId); btn[k] = true; b.classList.add('on'); if (k === 'hitL' || k === 'hitR') once.add(k); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { btn[k] = false; b.classList.remove('on'); });
  }
  root.addEventListener('contextmenu', e => e.preventDefault());
}
export function clear() { for (const k in keys) keys[k] = false; for (const k in btn) btn[k] = false; once.clear(); }
function setMode(m) { if (input.mode !== m) { input.mode = m; document.body.dataset.input = m; } }
const prev = {};
export function read(sens = 1) {
  const o = { steer: 0, up: 0, pedal: false, sprint: false, brake: false, jump: false, trick: false, hitL: once.has('hitL'), hitR: once.has('hitR') };
  if (once.has('trick')) o.trick = true; once.clear();
  const K = (...a) => a.some(k => keys[k]);
  o.steer = (K('KeyD', 'ArrowRight') ? 1 : 0) - (K('KeyA', 'ArrowLeft') ? 1 : 0); o.up = (K('KeyW', 'ArrowUp') ? 1 : 0) - (K('KeyS', 'ArrowDown') ? 1 : 0);
  o.pedal = K('KeyW', 'ArrowUp'); o.brake = K('KeyS', 'ArrowDown'); o.sprint = K('ShiftLeft', 'ShiftRight'); o.jump = K('Space');
  if (input.mode === 'touch') { const c = Math.sign(touch.x) * Math.pow(Math.max(0, Math.abs(touch.x) - .08) / .92, 1.25); o.steer = Math.max(-1, Math.min(1, c * sens)); o.up = touch.y; o.pedal = !btn.brake; o.brake = !!btn.brake; o.sprint = !!btn.sprint; o.jump = !!btn.jump; }
  const g = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
  if (g) {
    const b = i => g.buttons[i]?.pressed || (g.buttons[i]?.value || 0) > .3, dz = v => Math.abs(v) < .14 ? 0 : v, edgeB = i => { const now = b(i), was = prev[i]; prev[i] = now; return now && !was; };
    if (g.buttons.some(x => x.pressed) || Math.abs(g.axes[0]) > .3) setMode('pad');
    const L = edgeB(4), R = edgeB(5), X = edgeB(2), Y = edgeB(3), S = edgeB(9), A = edgeB(0);
    if (S) act('pause'); if (A) act('confirm');
    if (input.mode === 'pad') { o.steer = dz(g.axes[0]) || (b(15) ? 1 : 0) - (b(14) ? 1 : 0); o.up = -dz(g.axes[1]) || (b(12) ? 1 : 0) - (b(13) ? 1 : 0); o.pedal = b(7); o.brake = b(6); o.sprint = b(7) && b(1); o.jump = b(0); o.hitL = L; o.hitR = R; o.trick = X; if (Y) act('camera'); }
  }
  return o;
}
