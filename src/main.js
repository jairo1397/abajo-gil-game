import * as THREE from '../vendor/three.js';
import { Race, WEAPONS } from './sim.js';
import { place, heading, ground, FINISH, clamp, lerp, gapAt } from './track.js';
import { buildWorld } from './world.js';
import { RiderModel, COLORS } from './rider.js';
import { setupInput, read, input, clear } from './input.js';
import { startAudio, setMuted, ride, sfx, music } from './audio.js';
const $ = s => document.querySelector(s), V = THREE.Vector3, body = document.body;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('descenso.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('descenso.' + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } } };
const opt = { first: false, quality: 'auto', motion: true, sound: true, music: true, sens: 1, level: 'normal', ...store.get('opt', {}) };

const canvas = $('#view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(65, 1, .08, 2600); let world, models, race, mode = 'load', tier = 1, autoTier = true;
// desenfoque de los bordes según la velocidad
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), postScene = new THREE.Scene();
const post = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { m: { value: rt.texture }, k: { value: 0 }, c: { value: new THREE.Vector2(.5, .5) }, a: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `uniform sampler2D m; uniform float k,a; uniform vec2 c; varying vec2 u; void main(){ vec2 d=u-c; float r=length(d*vec2(min(a,1.6),1.)); float s=k*smoothstep(.24,.85,r); float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.2)))*43758.5); vec3 q=vec3(0.); for(int i=0;i<7;i++){ q+=texture2D(m,u-d*s*(float(i)+j)/7.).rgb; } q/=7.; q*=1.-smoothstep(.45,1.15,r)*.32; gl_FragColor=vec4(q,1.); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post); quad.frustumCulled = false; postScene.add(quad);
const TIERS = [{ dpr: 1, shadow: false, blur: false, grass: .25 }, { dpr: 1.4, shadow: true, blur: true, grass: .45 }, { dpr: 2, shadow: true, blur: true, grass: 1 }];
function applyQuality() { autoTier = opt.quality === 'auto'; if (!autoTier) tier = { baja: 0, media: 1, alta: 2 }[opt.quality]; if (world) { world.density = TIERS[tier].grass; world.sun.castShadow = TIERS[tier].shadow; } resize(); }
function resize() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, TIERS[tier].dpr); renderer.setPixelRatio(d); renderer.setSize(w, h, false); rt.setSize(Math.round(w * d), Math.round(h * d)); cam.aspect = w / h; post.uniforms.a.value = w / h; body.classList.toggle('tall', h > w); }
addEventListener('resize', resize);

// polvo
const DN = 140, dust = { p: new Float32Array(DN * 3), v: new Float32Array(DN * 3), l: new Float32Array(DN), i: 0 }, dg = new THREE.BufferGeometry();
dg.setAttribute('position', new THREE.BufferAttribute(dust.p, 3)); dg.setAttribute('life', new THREE.BufferAttribute(dust.l, 1));
const dustPts = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 700 } }, vertexShader: 'attribute float life; varying float l; uniform float h; void main(){ l=life; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=life>0.?min(h*.2,h*(.16+.55*(1.-life))/-p.z):0.; }', fragmentShader: 'varying float l; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(.52,.40,.28,l*.34*smoothstep(.5,.05,d)); \n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); dustPts.frustumCulled = false; scene.add(dustPts);
function puff(x, y, z, n, k = 1) { for (let j = 0; j < n; j++) { const i = dust.i = (dust.i + 1) % DN; dust.p.set([x + (Math.random() - .5) * .3, y + .08, z + (Math.random() - .5) * .3], i * 3); dust.v.set([(Math.random() - .5) * 1.6 * k, (.4 + Math.random()) * k, (Math.random() - .5) * 1.6 * k], i * 3); dust.l[i] = .7 + Math.random() * .3; } }

// líneas de viento alrededor de la cámara
const WN = 70, wind = (() => { const v = [], e = [], ix = []; for (let i = 0; i < WN; i++) { const a = Math.random() * 6.283, q = 1.7 + Math.random() * 4.5, z = Math.random(); for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { v.push(a, q, z); e.push(x, y); } const n = i * 4; ix.push(n, n + 1, n + 2, n, n + 2, n + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(e, 2)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { run: { value: 0 }, k: { value: 0 }, c: { value: new THREE.Color('#ffffff') } }, vertexShader: 'attribute vec2 e; uniform float run,k; varying float o; void main(){ float z=-34.+mod(position.z*34.+run,34.); vec2 d=vec2(cos(position.x),sin(position.x)); vec3 p=vec3(d*position.y*vec2(1.25,1.),z-e.y*(1.+5.*k)); p.xy+=vec2(-d.y,d.x)*e.x*.011; o=k*(1.-e.y)*smoothstep(-34.,-16.,z)*smoothstep(0.,-3.,z); gl_Position=projectionMatrix*vec4(p,1.); }', fragmentShader: 'uniform vec3 c; varying float o; void main(){ gl_FragColor=vec4(c,o*.55); }' })); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); return m; })();

// ---------- partida ----------
let clock = 0, count = 0, shake = 0, camPos = new V(), camLook = new V(), camYaw = 0, snap = true, fov = 65, wasPlace = 8, roll = 0, endT = 0, slowmo = 0;
const P = {}, tv = new V(), tl = new V();
function newRace(demo) { race = new Race({ seed: demo ? 4 : (Math.random() * 1e9) | 0, autoplay: demo, risk: .8, level: opt.level }); snap = true; wasPlace = 8; for (const m of models) { m.pitch = m.lean = 0; } if (demo) race.go = true; }
function startRace() { startAudio(); setMuted(!opt.sound); clear(); newRace(false); mode = 'play'; count = 3.6; show(null); $('#msgs').textContent = ''; immersive(); hudRefresh(true); }
function immersive() { if (input.mode !== 'touch') return; const e = document.documentElement; try { const f = e.requestFullscreen?.({ navigationUI: 'hide' }); f?.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); } catch { /* iPhone no lo permite */ } navigator.wakeLock?.request('screen').catch(() => {}); }
function toMenu() { mode = 'menu'; newRace(true); show('menu'); }
function pause(on = mode === 'play') { if (on && mode === 'play') { mode = 'pause'; ride(race.player, false); show('pause'); } else if (!on && mode === 'pause') { clear(); mode = 'play'; show(null); } }
function toggleCam() { opt.first = !opt.first; store.set('opt', opt); syncOpts(); msg(opt.first ? 'Primera persona' : 'Tercera persona', 'soft'); snap = true; }
function show(id) { for (const e of document.querySelectorAll('.screen')) e.hidden = e.id !== id; body.dataset.mode = id ? 'menu' : 'play'; if (id && input.mode !== 'touch') $('#' + id + ' .go')?.focus({ preventScroll: true }); }
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

const fmt = t => `${t / 60 | 0}:${(t % 60).toFixed(2).padStart(5, '0')}`;
function msg(text, cls = '') { const d = document.createElement('div'); d.textContent = text; d.className = cls; const b = $('#msgs'); while (b.children.length > 2) b.firstChild.remove(); b.append(d); setTimeout(() => d.remove(), 1500); }
function onEvent(e) {
  const me = e.r === race.player, near = Math.abs(e.r.s - race.player.s) < 25, play = mode === 'play'; if (e.type === 'land' && near) { place(e.r.s, e.r.d, P); puff(P.x, e.r.y, P.z, 9, 1.3); } if (e.type === 'crash' && near) { place(e.r.s, e.r.d, P); puff(P.x, e.r.y, P.z, 22, 2); }
  if (!play) return; if (near && e.type === 'hit') { sfx.hit(); }
  if (e.type === 'hit' && me) { msg(e.ko ? '¡Derribado!' : '¡Golpe!', 'good'); shake = .45; if (e.ko) { slowmo = .32; navigator.vibrate?.(40); } } if (e.type === 'hit' && e.target === race.player) { shake = .5; msg('¡Te golpearon!', 'bad'); }
  if (e.type === 'warn') { sfx.warn(); const w = $(e.side < 0 ? '#warnL' : '#warnR'); w.classList.remove('on'); void w.offsetWidth; w.classList.add('on'); }
  if (!me) return;
  switch (e.type) {
    case 'jump': sfx.jump(); break; case 'land': sfx.land(); shake = Math.max(shake, Math.min(.35, e.impact * .025)); break; case 'swing': sfx.swing(); break;
    case 'trick': sfx.trick(e.combo); msg(`${e.name} +${e.pts}${e.combo > 1 ? ' ×' + e.combo : ''}`, 'good'); break; case 'level': msg('Ataque: ' + e.name, 'good'); break;
    case 'pickup': e.t === 'b' ? sfx.boost() : sfx.pickup(); msg({ e: '+35 energía', b: '¡Velocidad!', r: 'Recuperación rápida' }[e.t], 'good'); break;
    case 'crash': sfx.crash(); shake = .7; navigator.vibrate?.(120); msg({ roca: '¡Contra la roca!', llama: '¡Cuidado con la llama!', truco: 'Truco sin terminar', golpe: '¡Te derribaron!', choque: '¡Choque!', derrumbe: '¡Te arrolló una roca!' }[e.why] || '¡Caída!', 'bad'); break;
    case 'fall': sfx.crash(); msg('¡Al vacío!', 'bad'); break; case 'bump': sfx.bump(e.power); shake = Math.max(shake, .2 + e.power * .35); navigator.vibrate?.(25); if (e.why === 'forzado') msg('Aterrizaje forzado', 'bad'); break;
    case 'near': sfx.near(); msg('¡Por poco! +7 energía', 'good'); break; case 'perfect': sfx.boost(); msg('¡Aterrizaje perfecto!', 'good'); break; case 'draft': msg('Rebufo', 'soft'); break; case 'rub': sfx.bump(.3); shake = Math.max(shake, .22); break;
    case 'finish': sfx.finish(); endT = 2.2; break;
  }
}
function results() {
  const p = race.player, pl = race.place(p), best = store.get('best2', null), rec = !best || p.finish < best; if (rec) store.set('best2', p.finish);
  mode = 'end'; $('#endTitle').textContent = pl === 1 ? '¡Ganaste!' : `Llegaste ${pl}.º`; $('#endTime').textContent = fmt(p.finish); $('#endBest').textContent = rec ? '¡Nuevo récord!' : 'Récord: ' + fmt(best); $('#endTricks').textContent = p.tricks; $('#endKos').textContent = p.kos; $('#endScore').textContent = p.score; show('end'); if (document.exitFullscreen && innerHeight > innerWidth) document.exitFullscreen().catch(() => {});
}

// ---------- marcador ----------
const H = {}; for (const k of ['place', 'time', 'bar', 'sprintTxt', 'kmh', 'atk', 'track', 'count', 'jumpLbl']) H[k] = $('#' + k); const dots = []; const last = {};
const put = (k, el, v) => { if (last[k] !== v) { last[k] = v; el.textContent = v; } };
function hudRefresh(force) {
  const p = race.player; if (force) for (const k in last) delete last[k]; put('pl', H.place, race.place(p)); put('t', H.time, fmt(p.finish || race.t)); put('v', H.kmh, Math.round(p.v * 3.6)); H.bar.style.transform = `scaleX(${p.energy / 100})`; body.classList.toggle('low', p.energy < 20);
  put('s', H.sprintTxt, p.regen > 0 ? 'RECUPERACIÓN RÁPIDA' : p.energy < 20 ? 'HAZ TRUCOS PARA RECARGAR' : 'SPRINT LISTO'); const lv = Math.floor(p.atk), key = WEAPONS[lv]; if (last.atk !== lv + key) { last.atk = lv + key; $('#weapon').textContent = key; [...H.atk.children].forEach((b, i) => b.classList.toggle('on', i <= lv)); }
  race.riders.forEach((r, i) => { dots[i].style.left = clamp(r.s / FINISH, 0, 1) * 100 + '%'; });
  put('j', H.jumpLbl, p.state === 'crash' || p.state === 'fall' ? '¡ARRIBA!' : p.air ? 'TRUCO' : 'SALTO');
}

function camera(dt, t) {
  const p = race.player, down = p.state === 'crash' || p.state === 'fall', first = opt.first && mode !== 'menu' && !down && p.state !== 'done', m = models[0];
  const h = heading(p.s), yaw = -(h + p.psi), tall = cam.aspect < 1, mo = opt.motion ? 1 : 0; place(p.s, p.d, P); if (m.fp !== first) { m.setFirst(first); snap = true; }
  shake = Math.max(0, shake - dt * 1.4); const sh = shake * shake * mo, jx = Math.sin(t * 61) * sh, jy = Math.sin(t * 73 + 1) * sh;
  const speedK = clamp((p.v - 9) / 24, 0, 1), buzz = mo * speedK * speedK * (p.air || p.state !== 'ride' ? 0 : .022) * (p.grass ? 2 : 1); let want;
  if (first) {
    m.root.updateMatrixWorld(true); const pitch = m.pitch * .75 - .17, spin = p.trick?.k === 'spin' ? m.pivot.rotation.y : 0, flip = p.trick?.k === 'backflip' ? m.pivot.rotation.x - m.pitch : 0;
    tv.set(0, 1.5 + m.bob * .6, .2); m.pivot.localToWorld(tv.setY(tv.y - .9)); cam.position.copy(tv); cam.position.y += jy * .3 + Math.sin(t * 43) * .004 * mo * (p.air ? 0 : p.v / 18) + Math.sin(t * 57) * buzz * .6; cam.rotation.order = 'YXZ'; cam.rotation.set(pitch + flip + jy * .2, yaw + spin + jx * .2, m.lean * .55 * mo); want = (tall ? 82 : 68) + speedK * 20;
  } else {
    const ty = -(h + p.psi * .72); camYaw = snap ? ty : camYaw + (ty - camYaw) * (1 - Math.exp(-9 * dt)); let dist = (tall ? 4.7 : 3.6) - speedK * .55, hh = (tall ? 2.4 : 1.9) - speedK * .45, side = 0, a = camYaw;
    if (mode === 'menu') { a += Math.sin(t * .13) * .5; dist = 5.2; } if (count > .6 && mode === 'play') { const q = clamp((count - .6) / 3, 0, 1); a += q * q * 2.1; dist += q * 1.5; } if (p.state === 'done') { a += Math.min(2.4, (2.2 - endT) * .7 + (mode === 'end' ? 1 : 0)); }
    tv.set(P.x + Math.sin(a) * dist, 0, P.z + Math.cos(a) * dist); const y = p.y - Math.min(0, p.slope) * dist * .82 + hh; const gy = ground(p.s - dist, p.d + Math.sin(p.psi) * -dist); tv.y = Math.max(y, gy > -1e3 && mode !== 'menu' ? gy + .9 : y);
    if (p.state === 'fall') tv.y = Math.max(camPos.y - dt * 2, tv.y + 5);
    if (snap) camPos.copy(tv); else { camPos.x = tv.x; camPos.z = tv.z; camPos.y += (tv.y - camPos.y) * (1 - Math.exp(-(p.air ? 7 : 13) * dt)); }
    tl.set(P.x - Math.sin(a) * 5, p.y + 1.05 + clamp(p.slope, -.4, .3) * 4.2, P.z - Math.cos(a) * 5); if (snap) camLook.copy(tl); else { camLook.x = tl.x; camLook.z = tl.z; camLook.y += (tl.y - camLook.y) * (1 - Math.exp(-11 * dt)); }
    cam.position.copy(camPos); cam.position.x += jx * .5 + Math.sin(t * 53) * buzz; cam.position.y += jy * .5 + Math.sin(t * 67) * buzz; cam.lookAt(camLook.x, camLook.y + jy * .3, camLook.z); roll += (-p.steer * .11 * clamp(p.v / 15, 0, 1) * mo - roll) * (1 - Math.exp(-6 * dt)); cam.rotateZ(roll); want = (tall ? 70 : 57) + speedK * 27;
  }
  fov = snap ? want : fov + (want + (p.boost > 0 ? 9 * mo : 0) - fov) * (1 - Math.exp(-5 * dt)); cam.fov = fov; cam.updateProjectionMatrix(); snap = false;
}

let prevT = 0, acc = 0, frames = 0, slow = 0, lastCount = 9;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - prevT) / 1000; prevT = now; tick(clamp(raw, .001, .06));
  // calidad automática: baja si no llega a 45 cuadros por segundo
  if (autoTier && mode === 'play' && count <= 0 && raw < .3) { acc += raw; frames++; if (acc > 2) { const ms = acc / frames * 1000; slow = ms > 22 ? slow + 1 : 0; if (slow >= 2 && tier > 0) { tier--; slow = 0; applyQuality(); } acc = frames = 0; } }
}
function tick(dt) {
  const active = mode !== 'pause', inp = read(opt.sens); if (!active) { render(); return; } clock += dt;
  if (mode === 'play' && count > 0) { count -= dt; const n = Math.ceil(count - .6); if (n !== lastCount) { lastCount = n; if (n > 0 && n <= 3) { H.count.textContent = n; sfx.count(false); } if (n <= 0) { H.count.textContent = '¡YA!'; race.go = true; sfx.count(true); } H.count.className = ''; void H.count.offsetWidth; H.count.className = 'pop'; } if (count <= 0) { H.count.textContent = ''; lastCount = 9; } }
  slowmo = Math.max(0, slowmo - dt); const gdt = slowmo > 0 && mode === 'play' ? dt * .35 : dt, n = Math.ceil(gdt / .0135), h = gdt / n; for (let i = 0; i < n; i++) { race.step(h, inp); inp.hitL = inp.hitR = inp.trick = false; }
  for (const e of race.events) onEvent(e); race.events.length = 0;
  const p = race.player; if (mode === 'menu' && (p.finish || race.t > 200)) newRace(true); if (endT > 0) { endT -= dt; if (endT <= 0) results(); }
  for (let i = 0; i < 8; i++) { const r = race.riders[i], m = models[i], far = Math.abs(r.s - p.s) > 170; m.root.visible = !far; if (far) continue; m.setShadow(Math.abs(r.s - p.s) < 22); place(r.s, r.d, P); m.update(r, gdt, -(heading(r.s) + r.psi), P, clock); if (!r.air && r.state === 'ride' && r.v > 5 && Math.abs(r.s - p.s) < 55 && !gapAt(r.s) && Math.random() < dt * (r.brake || r.wob > 0 ? 70 : 10 + r.v * 1.1)) { const y = heading(r.s) + r.psi; puff(P.x - Math.sin(y) * .6, r.y, P.z + Math.cos(y) * .6, 1, r.brake ? 1.3 : .7); } }
  for (let i = 0; i < DN; i++) if (dust.l[i] > 0) { dust.l[i] -= gdt * 1.25; for (let j = 0; j < 3; j++) dust.p[i * 3 + j] += dust.v[i * 3 + j] * dt; } dg.attributes.position.needsUpdate = dg.attributes.life.needsUpdate = true;
  for (const l of race.rollers) if (l.on && Math.abs(l.s - p.s) < 70 && Math.random() < dt * 30) { place(l.s, l.d, P); puff(P.x, ground(l.s, l.d), P.z, 2, 1.8); }
  camera(dt, clock); place(p.s, p.d, P); tl.set(P.x, p.y, P.z); const a = heading(p.s); tl.x += Math.sin(a) * 9; tl.z -= Math.cos(a) * 9; world.update(clock, race, cam, tl, dt); if (mode !== 'menu') hudRefresh(); ride(p, mode === 'play'); const wk = opt.motion && mode !== 'menu' ? clamp((p.v - 17) / 17, 0, 1) * .7 + (p.boost > 0 ? .3 : 0) + p.draft * .2 : 0; wind.material.uniforms.k.value += (Math.min(1, wk) - wind.material.uniforms.k.value) * Math.min(1, dt * 6); wind.material.uniforms.run.value = (wind.material.uniforms.run.value + p.v * dt * 1.7) % 34; wind.visible = wind.material.uniforms.k.value > .03; music(mode === 'play' && opt.music && opt.sound, clamp((p.v - 10) / 22, 0, 1)); render();
}
function render() {
  const p = race.player, k = TIERS[tier].blur && opt.motion ? clamp((p.v - 11) / 22, 0, 1) * (p.boost > 0 ? .25 : .16) : 0;
  if (TIERS[tier].blur && opt.motion) { post.uniforms.k.value += (k - post.uniforms.k.value) * .1; post.uniforms.c.value.set(.5, opt.first ? .56 : .5); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.render(postScene, postCam); } else renderer.render(scene, cam);
}

// ---------- menús ----------
function syncOpts() { $('#optCam').value = opt.first ? 'first' : 'third'; $('#optQ').value = opt.quality; $('#optLevel').value = opt.level; $('#optMotion').checked = opt.motion; $('#optSound').checked = opt.sound; $('#optMusic').checked = opt.music; $('#optSens').value = opt.sens; }
function bindOpts() { const save = () => { store.set('opt', opt); applyQuality(); setMuted(!opt.sound); }; $('#optCam').onchange = e => { opt.first = e.target.value === 'first'; save(); }; $('#optQ').onchange = e => { opt.quality = e.target.value; if (opt.quality === 'auto') tier = 1; save(); }; $('#optLevel').onchange = e => { opt.level = e.target.value; save(); }; $('#optMotion').onchange = e => { opt.motion = e.target.checked; save(); }; $('#optSound').onchange = e => { opt.sound = e.target.checked; save(); }; $('#optMusic').onchange = e => { opt.music = e.target.checked; save(); }; $('#optSens').oninput = e => { opt.sens = +e.target.value; save(); }; }
async function boot() {
  body.dataset.input = input.mode; tier = input.mode === 'touch' ? 1 : 2; await new Promise(r => setTimeout(r, 30));
  world = buildWorld(scene); await new Promise(r => setTimeout(r, 10)); models = COLORS.map((_, i) => { const m = new RiderModel(i); scene.add(m.root); return m; });
  race = new Race({ seed: 4, autoplay: true }); race.riders.forEach((_, i) => { const d = document.createElement('i'); d.style.background = COLORS[i][0]; if (!i) d.className = 'me'; H.track.append(d); dots.push(d); });
  setupInput($('#hud')); input.onAction = a => { if (a === 'camera' && (mode === 'play' || mode === 'pause')) toggleCam(); if (a === 'pause') mode === 'play' ? pause(true) : pause(false); if (a === 'confirm' && mode !== 'play') document.querySelector('.screen:not([hidden]) .go')?.click(); if (a === 'reset' && mode === 'play' && race.go && race.player.state === 'ride') race.respawn(race.player); };
  let back = 'menu'; for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { const g = b.dataset.go; if (g === 'start') startRace(); if (g === 'resume') { pause(false); immersive(); } if (g === 'menu') toMenu(); if (g === 'options' || g === 'help') { back = mode === 'pause' ? 'pause' : 'menu'; show(g); } if (g === 'back') show(back); if (g === 'pause') pause(true); if (g === 'camera') toggleCam(); };
  bindOpts(); syncOpts(); applyQuality(); const best = store.get('best2', null); if (best) $('#menuBest').textContent = 'Tu récord: ' + fmt(best);
  toMenu(); await renderer.compileAsync?.(scene, cam).catch(() => {}); tick(.016); $('#load').remove(); prevT = performance.now();
  if (new URLSearchParams(location.search).has('debug')) window.G = { get race() { return race; }, tick, opt, toggleCam, startRace, renderer, results, skip() { count = 0; H.count.textContent = ''; race.go = true; }, set auto(v) { if (v) race.player.ai = { skill: 1, risk: v, lane: 0, path: null, hitWait: 3, tell: 0, aim: 0 }; else race.player.ai = null; }, get tier() { return tier; }, set tier(v) { opt.quality = ['baja', 'media', 'alta'][v]; applyQuality(); }, get mode() { return mode; } };
  if (!window.G || !location.search.includes('still')) requestAnimationFrame(frame);
}
addEventListener('error', e => { const l = $('#load'); if (l) l.textContent = 'No se pudo iniciar el juego: ' + e.message; });
boot().catch(e => { console.error(e); const l = $('#load'); if (l) l.textContent = 'No se pudo iniciar el juego: ' + e.message; });
