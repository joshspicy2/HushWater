// The ruin in 3D: open-topped stone rooms standing in dark water. Every model is built here from simple shapes.
// Draws only. It is told what is true by draw(), works out what changed, and plays it. The rules are in src/engine.js.
import * as T from './three-module.js';
import { COLORS } from './art.js';
import { chance, box, ball, rod, solid, glow, mesh, FLOOR, slab, props } from './shapes.js';
import { insideRoom, insideGlimpse, keep } from './inside3d.js';

const R3 = Math.sqrt(3), WATER = -0.17, SUNK = -0.36;
const parse = k => k.split(',').map(Number);
const spot = k => { const [q, r] = parse(k); return new T.Vector3(R3 * (q + r / 2), 0, 1.5 * r); };
const ringOf = k => { const [q, r] = parse(k); return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); };
const hexAt = (x, z) => { // the room under a point on the floor
  const r = z / 1.5, q = x / R3 - r / 2, s = -q - r; let a = Math.round(q), b = Math.round(r); const c = Math.round(s);
  const da = Math.abs(a - q), db = Math.abs(b - r), dc = Math.abs(c - s); if (da > db && da > dc) a = -b - c; else if (db > dc) b = -a - c; return `${a || 0},${b || 0}`;
};
const out = x => 1 - (1 - x) ** 3, inout = x => x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2;
const turnTo = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** A room: six wedges of floor, a crumbling wall on each side with a gap for each doorway, a torch, and whatever is in it. */
function roomModel(r, seed) {
  const some = chance(seed), base = new T.Color(FLOOR[r.kind] ?? '#cdbca6'), parts = [], lit = [], tone = d => '#' + base.clone().offsetHSL(0, 0, d).getHexString();
  parts.push([rod(.96, .8, .9, 6), '#5b5156', 0, -.52, 0]);
  for (let i = 0; i < 6; i++) { const a = (i * 60 + 30) * Math.PI / 180; parts.push([slab(.4, .93, a + .025, a + Math.PI / 3 - .025, .06), tone((some() - .5) * .07)]); }
  parts.push([rod(.41, .41, .06, 6), tone(.035), 0, -.03, 0]);
  const torch = [0, 1, 2, 3, 4, 5].find(d => !r.doors.includes(d));
  for (let d = 0; d < 6; d++) {
    const a = d * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), brick = (along, w, h) => parts.push([box(.13, h, w), ['#85777a', '#93858a', '#786b6f'][Math.floor(some() * 3)], c * .78 - s * along, h / 2 - .02, s * .78 + c * along, -a]);
    if (r.doors.includes(d)) { brick(-.35, .17, .38 + some() * .1); brick(.35, .17, .38 + some() * .1); parts.push([box(.2, .03, .52), '#e8dcc6', c * .8, .012, s * .8, -a]); }
    else for (const along of [-.3, 0, .3]) brick(along, .29, .24 + some() * .16);
    if (d === torch && r.kind !== 'landing') { parts.push([rod(.018, .028, .28), '#4a2c1a', c * .7, .36, s * .7]); lit.push([new T.ConeGeometry(.05, .15, 6), '#ffb84d', c * .7, .57, s * .7], [new T.ConeGeometry(.026, .09, 6), '#fff1b8', c * .7, .55, s * .7]); }
  }
  parts.push(...props(r.kind, r, some));
  const g = new T.Group(); g.add(mesh(parts)); if (lit.length) { g.add(mesh(lit, glow, false)); const a = torch * Math.PI / 3; g.userData.flame = [Math.cos(a) * .66, .62, Math.sin(a) * .66]; }
  if (r.kind === 'chest') {
    g.add(mesh([[box(.42, .2, .28), '#a8683a', 0, .1], [box(.06, .21, .29), '#e9c15a', 0, .1]]));
    const lid = mesh([[box(.44, .09, .3), '#c4824c', 0, .045, .15], [box(.07, .1, .31), '#e9c15a', 0, .045, .15]]); lid.position.set(0, .2, -.15); lid.rotation.x = r.used ? -1.9 : 0; lid.name = 'lid'; g.add(lid);
  }
  return g;
}
/** A room nobody has opened yet, as a lantern picks it out: a drowned floor with whatever it holds showing through the murk. */
const murk = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .62 });
function glimpseModel(kind, seed) {
  const some = chance(seed), base = new T.Color(FLOOR[kind] ?? '#b3a692').multiplyScalar(kind === 'dark' ? .34 : .62), parts = [[rod(.86, .86, .05, 6), '#' + base.getHexString(), 0, -.03, 0]];
  if (kind === 'chest') parts.push([box(.42, .2, .28), '#a8683a', 0, .1], [box(.44, .09, .3), '#c4824c', 0, .25], [box(.07, .3, .31), '#e9c15a', 0, .15]);
  parts.push(...props(kind, { n: 2 }, some)); return mesh(parts, murk, false);
}
function thiefModel(tint) {
  const c = new T.Color(tint), low = '#' + c.clone().offsetHSL(0, 0, -.12).getHexString(), g = new T.Group(), body = new T.Group();
  const cloak = new T.LatheGeometry([[.22, 0], [.17, .16], [.12, .3], [.13, .38], [.09, .47], [.001, .5]].map(p => new T.Vector2(...p)), 9);
  body.add(mesh([[cloak, tint], [new T.ConeGeometry(.07, .14, 6), low, -.04, .5, 0, 0, 0, .7], [ball(.085, 8), '#13191a', .065, .375, 0], [box(.05, .05, .1), low, 0, .25, .17], [box(.05, .05, .1), low, 0, .25, -.17], [rod(.02, .02, .1), '#4a2c1a', .16, .27, .19]]));
  body.add(mesh([[ball(.016, 5), '#fff', .142, .39, .03], [ball(.016, 5), '#fff', .142, .39, -.03], [rod(.035, .035, .07, 6), '#ffd98a', .16, .19, .19]], glow, false));
  body.scale.setScalar(1.3); g.add(body); g.userData.body = body; return g;
}
/** The Listener: a flat coiled shell, dark with pale ridges, slung low between eight long arched legs. No eyes, just two feelers. */
function listenerModel() {
  const g = new T.Group(), shell = [], legs = [], n = 30;
  for (let i = 0; i < n; i++) { // the coil winds in and up, so it reads as a spiral from above
    const f = i / n, a = f * 15.5, r = .34 * (1 - f) + .015, size = .16 * (1 - f * .72);
    shell.push([box(size * 1.15, size * 1.1, .085), i % 3 ? '#4a2f55' : '#e9dbe0', Math.cos(a) * r - .06, .3 + f * .24, Math.sin(a) * r, -a + Math.PI / 2]);
  }
  shell.push([rod(.34, .22, .14, 12), '#2e1c38', -.06, .22], [ball(.12, 7), '#6b4460', .33, .24, 0]);
  for (const s of [-1, 1]) shell.push([rod(.008, .018, .42, 5), '#6b4460', .5, .36, s * .1, 0, s * .35, -.9]);
  g.add(mesh(shell)); g.add(mesh([-1, 1].map(s => [ball(.04, 7), '#ff7fc4', .67, .49, s * .17]), glow, false));
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), leg = mesh([[rod(.022, .03, .4, 5), '#3a2444', 0, .1, side * .16, 0, side * .95], [rod(.007, .022, .56, 5), '#c9b2bd', 0, -.02, side * .44, 0, side * -.42]]);
    leg.position.set(-.26 + row * .17, .24, side * .16); leg.rotation.y = side * (row - 1.5) * .38; leg.userData.y = leg.rotation.y; g.add(leg); legs.push(leg);
  }
  g.scale.setScalar(1.12); g.userData.legs = legs; return g;
}
const gemModel = () => { const g = new T.Mesh(new T.OctahedronGeometry(.17, 0).scale(1, 1.25, 1), new T.MeshLambertMaterial({ color: '#ff7fc4', emissive: '#d8358f', flatShading: true })); g.castShadow = true; return g; };
const rattleModel = c => mesh([[rod(.03, .03, .22), '#5a3a24', 0, .11], [rod(.13, .13, .08, 10), c, 0, .27, 0, 0, Math.PI / 2], [rod(.1, .1, .09, 10), '#fbe6cf', 0, .27, 0, 0, Math.PI / 2], [ball(.035, 6), c, -.17, .24], [ball(.035, 6), c, .17, .24]]);
function numberSign(text) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 80; const x = c.getContext('2d'); x.font = '400 62px Rakkas,Georgia,serif'; x.textAlign = 'center'; x.lineWidth = 14; x.lineJoin = 'round'; x.strokeStyle = '#3b0d28'; x.strokeText(text, 64, 62); x.fillStyle = '#ffe3f2'; x.fillText(text, 64, 62);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const s = new T.Sprite(new T.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(.72, .45, 1); s.renderOrder = 5; return s;
}

/**
 * canvas: where to draw. onTap(key): someone tapped the room at that place. onLook(following): the camera was let go or caught again.
 * Throws if this device can't do 3D.
 */
export function createRuin(canvas, { onTap, onLook, calm = () => false }) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.toneMapping = T.LinearToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; let ratio = Math.min(2, devicePixelRatio || 1);
  const world = new T.Scene(), DEEP = '#050a07'; world.background = new T.Color(DEEP); world.fog = new T.Fog(DEEP, 10, 30);
  const cam = new T.PerspectiveCamera(38, 1, .1, 120), sky = new T.HemisphereLight('#a3c0a6', '#1c2c1c', 1.0), sun = new T.DirectionalLight('#bcd8c0', 1.05); // a little cold moonlight
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0012; sun.shadow.normalBias = .02; for (const k of ['left', 'bottom']) sun.shadow.camera[k] = -8; for (const k of ['right', 'top']) sun.shadow.camera[k] = 8; sun.shadow.camera.far = 40;
  // Light comes from lanterns and the nearest torches. The number of lamps never changes, which keeps phones quick.
  const lamp = new T.PointLight('#ffb45e', 0, 7.5, 1.25), others = [0, 1, 2].map(() => new T.PointLight('#ffa04a', 0, 3.6, 1.5)), flames = [0, 1, 2, 3].map(() => new T.PointLight('#ff8b32', 0, 3.4, 1.5)), dread = new T.PointLight('#ff4fa8', 0, 2.6, 1.6);
  world.add(sky, sun, sun.target, lamp, dread, ...others, ...flames);
  const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.35, '#ffffff66'); g.addColorStop(1, '#ffffff00'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
  const halo = new T.SpriteMaterial({ map: soft, color: '#ff8a30', transparent: true, opacity: .5, blending: T.AdditiveBlending, depthWrite: false });
  const mist = Array.from({ length: 26 }, (_, i) => { const m = new T.Sprite(new T.SpriteMaterial({ map: soft, color: '#8fae6a', transparent: true, opacity: .075, depthWrite: false })); m.scale.set(5 + i % 4, 2 + i % 3 * .5, 1); m.userData = { a: i * 2.4, r: 1.5 + (i * 37 % 100) / 100, s: .03 + (i % 5) * .012 }; world.add(m); return m; });
  const sea = new T.Mesh(new T.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    transparent: true, fog: true, uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { t: { value: 0 } }]),
    vertexShader: 'varying vec2 p;\n#include <fog_pars_vertex>\nvoid main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: 'uniform float t;varying vec2 p;\n#include <common>\n#include <fog_pars_fragment>\nfloat h(vec2 i){return fract(sin(dot(i,vec2(127.1,311.7)))*43758.5);}\nfloat vn(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}\nvoid main(){float a=sin(p.x*1.1+t*.22+sin(p.y*.9-t*.16)*1.4),b=sin(p.y*1.3-t*.2+sin(p.x*.8+t*.13)*1.6);vec2 q=p+vec2(a,b)*.16;float n=vn(q*.55)*.55+vn(q*1.5+7.)*.3+vn(q*5.)*.15;float scum=smoothstep(.5,.64,n);float grain=.72+.28*sin(p.x*41.+sin(p.y*37.)*2.)*sin(p.y*43.+sin(p.x*31.)*2.);vec3 c=mix(vec3(.006,.013,.004),vec3(.022,.042,.010),.5+.25*(a+b));c=mix(c,vec3(.085,.125,.018)*grain,scum*.85);c+=vec3(.05,.07,.03)*smoothstep(.96,1.,sin(q.x*3.+q.y*2.+a*3.)*sin(q.y*4.-q.x+b*3.))*(1.-scum);gl_FragColor=vec4(c,mix(.88,.97,scum));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}' }));
  sea.position.y = WATER; world.add(sea);
  // Lily pads drift all over, reeds crowd the outside. Rooms simply come up through them.
  let growth = null;
  function swamp(size) {
    if (growth) { world.remove(growth); growth.traverse(m => m.geometry?.dispose()); } growth = new T.Group(); const some = chance('swamp' + size), pads = [], reeds = [], reach = R3 * (size + 1);
    for (let i = 0; i < 34 + size * 12; i++) { const a = some() * 6.28, d = Math.sqrt(some()) * reach * 1.35, r = .1 + some() * .16, x = Math.cos(a) * d, z = Math.sin(a) * d; pads.push([new T.CylinderGeometry(r, r * .94, .018, 9, 1, false, some() * 6, 5.5), ['#86a83e', '#9bbd4c', '#6d8c33'][i % 3], x, WATER + .02, z]); if (i % 9 === 0) pads.push([new T.ConeGeometry(.05, .1, 6), '#f3dcea', x, WATER + .07, z]); }
    for (let i = 0; i < 70 + size * 10; i++) { const a = some() * 6.28, d = reach * (1.04 + some() * .5), x = Math.cos(a) * d, z = Math.sin(a) * d, h = .5 + some() * .9; for (let k = 0; k < 3; k++) reeds.push([rod(.008, .02, h * (.7 + some() * .5), 4), k ? '#8a9a48' : '#a3ad5c', x + (some() - .5) * .24, WATER + h * .4, z + (some() - .5) * .24, some() * 6, 0, (some() - .5) * .5]); if (i % 3 === 0) reeds.push([rod(.032, .032, .17, 6), '#6e4526', x, WATER + h * .9, z]); }
    growth.add(mesh(pads, solid, false), mesh(reeds, solid, false)); growth.children[0].receiveShadow = true; world.add(growth);
  }
  let grid = null, gridSize = 0;
  function outline(size) {
    if (gridSize === size) return; gridSize = size; swamp(size); if (grid) { world.remove(grid); grid.geometry.dispose(); }
    const pts = []; for (let q = -size; q <= size; q++) for (let r = -size; r <= size; r++) if (ringOf(`${q},${r}`) <= size) { const c = spot(`${q},${r}`); for (let i = 0; i < 6; i++) for (const j of [i, i + 1]) { const a = (j * 60 + 30) * Math.PI / 180; pts.push(c.x + Math.cos(a) * .94, WATER + .012, c.z + Math.sin(a) * .94); } }
    grid = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts, 3)), new T.LineBasicMaterial({ color: '#56682f', transparent: true, opacity: .5 })); world.add(grid);
  }

  // ---- things that move
  const acts = new Set(); // running animations: each is called with 0 to 1
  let clock = 0, rush = 1;
  const run = (ms, step, end) => { if (calm()) { step(1); end?.(); return; } const a = { t: 0, ms, step, end }; step(0); acts.add(a); return a; };
  const ghosts = new Map(), rooms = new Map(), thieves = new Map(), gems = new Map(), rattles = new Map();
  const free = o => { world.remove(o); o.traverse(x => { x.geometry?.dispose(); if (x.material && x.material !== halo && x.material !== murk && !keep.includes(x.material)) { x.material.map?.dispose(); x.material.dispose(); } }); };
  const bits = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial(), 160); bits.frustumCulled = false; world.add(bits);
  const flecks = Array.from({ length: 160 }, () => ({ life: 0 })), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), Z = new T.Matrix4().makeScale(0, 0, 0); let nextFleck = 0;
  for (let i = 0; i < 160; i++) { bits.setMatrixAt(i, Z); bits.setColorAt(i, new T.Color('#fff')); }
  function burst(at, tint, n = 18, up = 2.2, size = .07) { if (calm()) return; for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, s = .4 + Math.random() * 1.1, j = nextFleck++ % 160; flecks[j] = { life: 1, size: size * (.5 + Math.random()), p: at.clone(), v: new T.Vector3(Math.cos(a) * s, up * (.5 + Math.random() * .7), Math.sin(a) * s), r: Math.random() * 6 }; bits.setColorAt(j, new T.Color(tint)); } bits.instanceColor.needsUpdate = true; }
  const loops = new T.Group(); world.add(loops);
  function wave(at, tint, reach = 1.5, ms = 900, idle = reach < .4) { // a ring spreading out: a splash, or a sound
    if (calm()) return; const m = new T.Mesh(new T.RingGeometry(.9, 1, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: tint, transparent: true, depthWrite: false })); m.position.copy(at); loops.add(m);
    run(ms, x => { m.scale.setScalar(.1 + out(x) * reach); m.material.opacity = 1 - x; }, () => { loops.remove(m); m.geometry.dispose(); m.material.dispose(); }).idle = idle;
  }
  let shake = 0;
  const beasts = { body: listenerModel(), at: null, queue: [], busy: false }; beasts.body.visible = false; world.add(beasts.body);
  const heightOf = k => rooms.get(k)?.group.position.y ?? 0;

  // ---- first person: the same ruin, seen by your own thief. `inside` is what the player asked for, `on` is whether it can be shown now.
  // You stand back from the middle of the room and look across it, so whatever is in the middle is in front of you, whichever way you turn.
  const BACK = .5, EYE = .62, SIDE = Math.PI / 3, LEVEL = -.1;
  let inside = false, on = false, mix = 0, peek = null, asked = null, bob = 0, stretch = 1; // mix: 0 is the view from above, 1 is through your eyes
  const look = { a: 0, up: LEVEL }, aim = { a: 0, up: LEVEL }, head = new T.Vector3(), above = new T.PerspectiveCamera();
  const home = () => thieves.get(me)?.key, wayTo = (a, b) => { const p = spot(a), q = spot(b); return Math.atan2(q.z - p.z, q.x - p.x); };
  const gaze = (a, up = LEVEL) => { aim.a = turnTo(look.a, a); aim.up = up; };
  const makeRoom = (r, k) => { const g = (on ? insideRoom : roomModel)(r, k), f = g.userData.flame; if (f) { const h = new T.Sprite(halo); h.position.set(...f); h.scale.setScalar(on ? .42 : .75); g.add(h); } return g; };
  const makeGlimpse = (kind, k) => { const g = (on ? insideGlimpse : glimpseModel)(kind, k), at = spot(k); g.position.set(at.x, -.1, at.z); return g; };
  const quieten = g => { g.n.material.depthTest = on; g.beam.material.opacity = on ? .12 : .13; g.beam.material.blending = on ? T.AdditiveBlending : T.NormalBlending; g.beam.scale.set(on ? .3 : 1, 1, on ? .3 : 1); if (!on) { g.group.position.y = 0; g.beam.visible = g.n.visible = true; } };
  /** Changes between the two views when the player asks, or when your thief comes or goes. */
  function swap() {
    const t = view?.players[me], now = inside && t?.status === 'in' && thieves.has(me) && !thieves.get(me).gone; if (now === on) return; on = now; peek = null;
    for (const [k, it] of rooms) { const g = makeRoom(it.r, k); g.position.copy(it.group.position); free(it.group); it.group = g; world.add(g); }
    for (const [k, it] of ghosts) { const g = makeGlimpse(it.kind, k); g.position.copy(it.model.position); free(it.model); it.model = g; world.add(g); }
    for (const g of gems.values()) quieten(g);
    if (on) { const k = home(), go = view.pending ? wayTo(k, view.pending.at) : marks.length ? wayTo(k, marks[0].to) : (rooms.get(k)?.r.doors[0] ?? 0) * SIDE; look.a = go; gaze(go); look.up = LEVEL; asked = view.pending?.at ?? null; }
    else { for (const m of [rooms, gems]) for (const it of m.values()) it.group.visible = true; for (const m of [ghosts, thieves]) for (const it of m.values()) it.model.visible = true; settle(); for (const w of thieves.values()) { shove(w.model, w.bag, 0, 0); w.model.userData.body.scale.setScalar(1.3); if (w.rest !== undefined) { w.model.rotation.y = w.rest; w.rest = undefined; } } }
  }
  function settle() { const b = beasts, r = b.rest; if (!r) return; b.rest = null; b.body.scale.setScalar(1.12); [b.body.position.x, b.body.position.z, b.body.rotation.y] = r; } // the Listener goes back to where it lay
  /** Moves a figure's body, not the figure itself, a step out of your face. */
  function shove(m, bag, x, z) { const c = Math.cos(m.rotation.y), s = Math.sin(m.rotation.y), b = m.userData.body, lx = x * c - z * s, lz = x * s + z * c; b.position.x = lx; b.position.z = lz; bag?.position.set(-.2 + lx, .72, lz); }
  /** How far back from the middle you stand: less when something tall is against the wall behind you. */
  function room(k, a) { const f = rooms.get(k)?.group.userData.focus; if (!f || !['chest', 'spring', 'chimes', 'peddler', 'landing'].includes(rooms.get(k).r.kind)) return BACK; const c = -(f[0] * Math.cos(a) + f[2] * Math.sin(a)) / Math.hypot(f[0], f[2]); return BACK - .4 * inout(Math.max(0, Math.min(1, (c - .3) / .45))); }
  /** Where your eyes are now, and what has to change close to them. */
  function stand(dt) {
    const w = thieves.get(me), trip = w.trip, a = look.a, k = w.key, at = spot(k); let y = heightOf(k), back = room(k, a), side = 0, sway = 0;
    if (trip) {
      const m = trip.m, to = spot(trip.to), s = m * R3 - back, busy = view.relics[k] || rooms.get(k)?.r.kind === 'vault';
      at.lerp(to, m); back += (room(trip.to, a) - back) * m; y += (heightOf(trip.to) - y) * inout(Math.min(1, Math.max(0, m * 2 - .5)));
      if (busy && s < .6) side = Math.sin(m * R3 / (.6 + back) * Math.PI) * .3; // step around what stands in the middle
      if (!calm() && m > 0 && m < 1) { bob += dt * 10; sway = Math.sin(m * Math.PI); }
      if (trip.wall && m > .56 && !trip.burst) { trip.burst = true; shake = .5; const p = spot(k).lerp(to, .5).setY(y + .5); burst(p, '#9a8a80', 26, 1.6, .06); burst(p, '#cbbcae', 14, 1, .035); }
      head.set(at.x - Math.cos(a) * back - Math.sin(trip.a) * side, y + EYE + Math.abs(Math.sin(bob)) * .03 * sway, at.z - Math.sin(a) * back + Math.cos(trip.a) * side);
    } else head.set(at.x - Math.cos(a) * back, y + EYE, at.z - Math.sin(a) * back);
    w.model.visible = mix < .4;
    const seen = o => Math.hypot(o.position.x - head.x, o.position.z - head.z), HIDE = 8.5;
    for (const it of rooms.values()) it.group.visible = seen(it.group) < HIDE; for (const it of ghosts.values()) it.model.visible = seen(it.model) < HIDE;
    for (const [seat, o] of thieves) {
      if (seat === me) continue; const m = o.model, d = seen(m); m.visible = d < HIDE; let sx = 0, sz = 0;
      if (o.key === k && !trip) { const c = spot(k), x = m.position.x - c.x, z = m.position.z - c.z, far = Math.hypot(x, z) || 1; sx = x / far * Math.max(0, .6 - far); sz = z / far * Math.max(0, .6 - far); } // stand by the wall, not in the middle
      const x = m.position.x + sx - head.x, z = m.position.z + sz - head.z, by = Math.hypot(x, z); if (by < .2) m.visible = false; else if (by < .9) { sx += x / by * (.9 - by); sz += z / by * (.9 - by); }
      const u = Math.min(1, dt * 6); o.sx = (o.sx ?? 0) + (sx - (o.sx ?? 0)) * u; o.sz = (o.sz ?? 0) + (sz - (o.sz ?? 0)) * u; shove(m, o.bag, o.sx, o.sz); m.userData.body.scale.setScalar(o.key === k && !trip ? 1.08 : 1.3);
      if (!o.busy && !o.gone && o.key === k && !trip) o.rest ??= m.rotation.y, m.rotation.y += (turnTo(m.rotation.y, Math.atan2(-(head.z - m.position.z), head.x - m.position.x)) - m.rotation.y) * Math.min(1, dt * 4); // it looks back at you
    }
    { const b = beasts; if (!b.busy && b.at) { const p = spot(b.key), near = b.key === k && !trip; if (near) { b.rest ??= [b.body.position.x, b.body.position.z, b.body.rotation.y]; b.body.position.x = p.x + Math.cos(a) * .34; b.body.position.z = p.z + Math.sin(a) * .34; b.body.scale.setScalar(.8); b.body.rotation.y = turnTo(b.body.rotation.y, Math.PI - a); } else settle(); } }
    for (const [r, g] of gems) { const mine = r === k; g.group.visible = seen(g.group) < 11; g.group.position.y = heightOf(r); g.beam.visible = !mine; g.n.visible = seen(g.group) < 3.2; }
  }

  /** Walks a figure through its queue of stops, one at a time, hurrying if it has fallen behind. */
  function walk(who, model, ms, hop) {
    if (who.busy || !who.queue.length) return; who.busy = true; who.rest = undefined; if (who === beasts) model.scale.setScalar(1.12);
    if (on && who.queue[0].how === 'pounce' && thieves.get(me).trip?.to === who.queue[0].k) return run(80, () => { }, () => { who.busy = false; walk(who, model, ms, hop); }); // let you arrive before it strikes
    const { k, dx = 0, dz = 0, how } = who.queue.shift(), from = model.position.clone(), to = spot(k).add(new T.Vector3(dx, 0, dz)), far = from.distanceTo(to), done = () => { who.busy = false; who.now?.(); walk(who, model, ms, hop); };
    const pace = ms / rush / (1 + who.queue.length * .7);
    if (how === 'dive') return run(500 / rush, x => { model.position.y = (on ? from.y : heightOf(who.key)) - inout(x) * 1.2; }, () => { model.position.set(to.x, -1.2, to.z); who.key = k; run(650 / rush, x => { model.position.y = -1.2 + out(x) * (1.2 + heightOf(k)); }, done); wave(new T.Vector3(to.x, WATER + .03, to.z), '#b9c98a', 1); });
    const face = on && how === 'pounce' && k === home();
    if (face) { // it springs at you through the doorway nearest to where it was
      const c = spot(k), a = Math.atan2(from.z - c.z, from.x - c.x), off = d => Math.abs(turnTo(0, d * SIDE - a)), d = [...rooms.get(k).r.doors].sort((m, n) => off(m) - off(n))[0] ?? 0;
      peek = null; gaze(d * SIDE); from.set(c.x + Math.cos(d * SIDE) * 1.45, heightOf(k), c.z + Math.sin(d * SIDE) * 1.45); model.position.copy(from); }
    const a0 = model.rotation.y, a1 = face || far > .05 ? turnTo(a0, Math.atan2(-(to.z - from.z), to.x - from.x)) : a0, leap = how === 'pounce' ? 1.1 : hop;
    if (on && who === thieves.get(me) && k !== who.key) { peek = null; const a = wayTo(who.key, k), d = (Math.round(a / SIDE) + 6) % 6; gaze(a); who.trip = { to: k, a, m: 0, lag: Math.min(.3, Math.abs(aim.a - look.a) / Math.PI * .32), wall: far < R3 * 1.6 && !(rooms.get(who.key)?.r.doors.includes(d) && rooms.get(k)?.r.doors.includes((d + 3) % 6)) }; }
    run(far < .05 && !face ? 1 : how === 'pounce' ? (face ? 1100 : 620) / rush : pace * Math.max(.6, Math.min(2.4, far / R3)), x => { const e = how === 'pounce' ? face ? Math.max(0, x - .35) ** 2 / .42 : x * x : inout(x), y0 = from.y, y1 = face ? head.y - .42 : heightOf(k); if (face) { to.x = head.x + Math.cos(look.a) * .72; to.z = head.z + Math.sin(look.a) * .72; } if (who.trip) who.trip.m = inout(Math.max(0, x - who.trip.lag) / (1 - who.trip.lag)); model.position.set(from.x + (to.x - from.x) * e, y0 + (y1 - y0) * e + Math.sin(Math.PI * (face ? e : x)) * leap * Math.min(face ? .35 : 1, far), from.z + (to.z - from.z) * e); model.rotation.y = a0 + (a1 - a0) * Math.min(1, x * 3); who.stride = x < 1 ? 1 : 0; }, () => { who.key = k; who.trip = null; if (how === 'pounce') { shake = 1; burst(to.clone().setY(.3), '#ff7fc4', 26, 2.6, face ? .025 : .08); wave(to.clone().setY(.08), '#ff7fc4', 1.4, 700); } if (face) run(350 / rush, () => { }, done); else done(); });
  }

  // ---- the camera
  const eye = { x: 0, z: 0, far: 8, yaw: 0, tilt: .92 }, want = { ...eye }; let following = true, glance = null, glanceEnd = 0, span = 5, W = 1, H = 1, pad = { top: 0, low: 0 };
  const near = () => H > W ? 9.2 : 7.4;
  const let_go = () => { if (following) { following = false; onLook?.(false); } };
  const hold = () => { const lim = span * 1.7; want.x = Math.max(-lim, Math.min(lim, want.x)); want.z = Math.max(-lim, Math.min(lim, want.z)); want.far = Math.max(3.2, Math.min(whole() * 1.15, want.far)); want.tilt = Math.max(.45, Math.min(1.45, want.tilt)); };
  const whole = () => { const f = Math.tan(38 * Math.PI / 360), wide = (R3 * (span + .6)) / (f * W / H), tall = (1.5 * span + 1.3) / f; return Math.max(wide, tall) * 1.12; };
  const fingers = new Map(); let pinch = null, dragged = false, down = null;
  const pan = (dx, dy) => { const u = 2 * want.far * Math.tan(38 * Math.PI / 360) / H, c = Math.cos(want.yaw), s = Math.sin(want.yaw), y = dy / Math.max(.5, Math.sin(want.tilt)); want.x -= (dx * c + y * s) * u; want.z -= (-dx * s + y * c) * u; hold(); };
  const swing = (dx, dy) => { const k = 2 * Math.tan(cam.fov * Math.PI / 360) / H; aim.a -= dx * k; aim.up = Math.max(-.7, Math.min(.5, aim.up + dy * k)); };
  const widen = by => { stretch = Math.max(.75, Math.min(1.12, stretch * by)); }, lens = () => Math.min(92, Math.max(72, Math.atan(Math.tan(.55) * H / W) * 360 / Math.PI)) * stretch; // tall phones get a wider view
  const turn = steps => { peek = null; aim.a = (Math.round(aim.a / SIDE) + steps) * SIDE; aim.up = LEVEL; wake(); };
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture?.(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, turn: e.button === 2 || e.button === 1 || e.shiftKey }); if (fingers.size === 1) { dragged = false; down = { x: e.clientX, y: e.clientY }; } else dragged = true; pinch = null; });
  canvas.addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y;
    if (!dragged && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) return;
    dragged = true; f.x = e.clientX; f.y = e.clientY; if (on) { peek = null; if (fingers.size === 1) swing(dx, dy); else { const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) widen(pinch.d / Math.max(20, d)); pinch = { d }; } return wake(); }
    let_go(); glance = null;
    if (fingers.size === 1) { if (f.turn) { want.yaw -= dx * .006; want.tilt += dy * .005; hold(); } else pan(dx, dy); }
    else { const [a, b] = [...fingers.values()], now = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; if (pinch) { want.far *= pinch.d / Math.max(20, now.d); want.yaw += Math.atan2(Math.sin(now.a - pinch.a), Math.cos(now.a - pinch.a)); pan(now.x - pinch.x, now.y - pinch.y); } pinch = now; }
    wake();
  });
  const lift = e => { const had = fingers.delete(e.pointerId); pinch = null; if (had && e.type === 'pointerup' && !fingers.size && !dragged) { const k = under(e.clientX, e.clientY); if (k) onTap(k); } wake(); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(t, lift);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (on) { widen(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .001)); return wake(); } let_go(); want.far *= Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0032); hold(); wake(); }, { passive: false });
  canvas.addEventListener('keydown', e => {
    if (on) { if (e.key === 'ArrowLeft' || e.key === 'q') turn(-1); else if (e.key === 'ArrowRight' || e.key === 'e') turn(1); else if (e.key === 'ArrowUp') swing(0, 60); else if (e.key === 'ArrowDown') swing(0, -60); else if (e.key === '+' || e.key === '=') widen(.92); else if (e.key === '-') widen(1.08); else return; e.preventDefault(); return wake(); }
    const m = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (m) pan(...m); else if (e.key === '+' || e.key === '=') want.far *= .85; else if (e.key === '-') want.far *= 1.18; else if (e.key === 'q') want.yaw += .3; else if (e.key === 'e') want.yaw -= .3; else return; e.preventDefault(); let_go(); hold(); wake();
  });
  const ray = new T.Raycaster(), floor = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
  function under(x, y) { const b = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), cam); if (on) return ahead(ray.ray); return ray.ray.intersectPlane(floor, hit) ? hexAt(hit.x, hit.z) : null; }

  /** Inside, a tap on your own floor means your room, and a tap on a wall or through a doorway means the room on that side. */
  function ahead({ origin: o, direction: v }) {
    const k = home(), c = spot(k), x = o.x - c.x, z = o.z - c.z; let best = 99, side = 0; const [q, r] = parse(k);
    for (let d = 0; d < 6; d++) { const nx = Math.cos(d * SIDE), nz = Math.sin(d * SIDE), to = v.x * nx + v.z * nz, t = (.74 - x * nx - z * nz) / to; if (to > 1e-4 && t < best) { best = t; side = d; } }
    if (v.y < 0 && (heightOf(k) - o.y) / v.y < best) return k; const n = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]][side]; return `${q + n[0]},${r + n[1]}`;
  }

  // ---- being told what is true
  let last = 0, me = 0, view = null, marks = [];
  const rings = new T.Group(); world.add(rings);
  const hexLine = (r, w) => new T.RingGeometry(r - w, r, 6, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 6);
  /** v: what this seat may see. moves: [{ to, wall }] it can make. pending: doors to show for a room being turned. big: skip the slow parts. */
  function draw(v, { moves = [], doors = null, hurry = false, fresh = false } = {}) {
    if (fresh) reset(); rush = hurry ? 5 : 1; view = v; me = v.me; span = v.size ?? 5; outline(span);
    const first = !last, news = first ? [] : v.log.filter(e => e.id > last); last = v.log.at(-1)?.id ?? 0;
    const all = { ...v.rooms }; if (v.pending) all[v.pending.at] = { ...v.pending, doors: doors ?? v.pending.options[0] };
    for (const [k, r] of Object.entries(all)) {
      const sig = `${r.kind}|${r.doors}|${r.used ? 1 : 0}`, low = ringOf(k) >= v.water ? SUNK : 0, had = rooms.get(k);
      if (had?.sig !== sig) {
        const group = makeRoom(r, k), at = spot(k), was = had?.r; group.position.set(at.x, had ? had.group.position.y : first ? low : -.7, at.z);
        if (had) { free(had.group); had.group = group; } else rooms.set(k, { group });
        world.add(group); const it = rooms.get(k); it.r = r;
        if (on && was && v.pending?.at === k) { const n = [1, 5, 2, 4, 3].find(n => was.doors.length === r.doors.length && was.doors.every(d => r.doors.includes((d + n) % 6))); if (n) run(420 / rush, x => { it.group.rotation.y = (n > 3 ? n - 6 : n) * SIDE * (1 - out(x)); }); } // you see it turn
        if (!had && !first) { wave(at.clone().setY(WATER + .03), '#b9c98a', 1.7, 1100); burst(at.clone().setY(WATER), '#7f9150', 16, 2, .06); run(800 / rush, x => { it.group.position.y = -.7 + (low + .7) * out(x); }, () => { it.group.position.y = it.low ?? low; }); }
        if (had && r.kind === 'chest' && r.used && !had.used) { run(500 / rush, x => { const lid = it.group.getObjectByName('lid'); if (lid) lid.rotation.x = -1.9 * out(x); }); burst(at.clone().setY(.3), '#fff4fb', 14, 2.2, .07); }
        it.sig = sig; it.used = r.used;
      }
      const it = rooms.get(k); if (it.low !== undefined && it.low !== low) { const g = it.group, y0 = it.low; wave(spot(k).setY(WATER + .03), '#94a860', 1.1, 1400); run(1500 / rush, x => { (rooms.get(k)?.group ?? g).position.y = y0 + (low - y0) * inout(x); }); } it.low = low;
      const has = rattles.get(k); if (r.trap === undefined ? has : !has) { if (has) { free(has); rattles.delete(k); } else { const m = rattleModel(COLORS[r.trap]), at = spot(k); m.position.set(at.x + .42, 0, at.z + .3); world.add(m); rattles.set(k, m); if (!first) run(450 / rush, x => { m.position.y = (1 - out(x)) * 1.2; m.rotation.y = x * 6; }); } }
    }
    const dim = v.glimpse ?? {};
    for (const [k, g] of ghosts) if (all[k] || dim[k] !== g.kind) { free(g.model); ghosts.delete(k); }
    for (const k in dim) if (!ghosts.has(k) && !all[k]) { const it = { model: makeGlimpse(dim[k], k), kind: dim[k] }; world.add(it.model); ghosts.set(k, it); if (!first) run(900 / rush, x => { it.model.position.y = -.9 + .8 * out(x); }); }
    for (const [k, it] of rooms) if (!all[k]) { free(it.group); rooms.delete(k); }
    for (const [k, r] of Object.entries(v.relics)) { const sig = `${r.value}|${r.under?.length ?? 0}`; let g = gems.get(k); if (g && g.sig !== sig) { free(g.group); gems.delete(k); g = null; }
      if (!g) { const group = new T.Group(), gem = gemModel(), n = numberSign(r.under?.length ? `${r.value} +${r.under.length}` : r.value), at = spot(k), beam = new T.Mesh(new T.CylinderGeometry(.1, .3, 3.4, 12, 1, true), new T.MeshBasicMaterial({ color: '#ff7fc4', transparent: true, opacity: .13, depthWrite: false, side: T.DoubleSide })); beam.position.y = 1.5; gem.position.y = .62; n.position.y = 1.12; group.add(gem, n, beam); group.position.set(at.x, 0, at.z); world.add(group); g = { group, gem, sig, n, beam }; gems.set(k, g); quieten(g); } }
    for (const [k, g] of gems) if (!v.relics[k]) { gems.delete(k); run(700 / rush, x => { g.group.position.y = out(x) * .9; g.group.scale.setScalar(1 - x * .9); }, () => free(g.group)); burst(spot(k).setY(.6), '#ff9ad0', 20, 2.4); }
    for (const t of v.players) {
      let w = thieves.get(t.seat);
      if (t.status !== 'in') { if (w && !w.gone) { w.gone = true; const m = w.model, up = t.status === 'escaped'; const go = () => { run(1100, x => { m.position.y = (up ? x * .4 : -x * 1.3); m.scale.setScalar(up ? 1 - x : 1); }, () => { free(m); thieves.delete(t.seat); }); burst(m.position.clone().setY(.2), up ? '#ffe9b0' : '#7f9150', 24, up ? 3.4 : 1.6); }; w.busy || w.queue.length ? w.now = () => { if (!w.queue.length) { w.now = null; go(); } } : go(); } continue; }
      if (!w) { const model = thiefModel(COLORS[t.seat]), at = spot(t.at); model.position.set(at.x, 0, at.z); world.add(model); w = { model, queue: [], key: t.at, goal: '' }; thieves.set(t.seat, w); }
      const mates = v.players.filter(x => x.status === 'in' && x.at === t.at), i = mates.indexOf(t), n = mates.length, a = i / n * 6.28 + .6, dx = n > 1 ? Math.cos(a) * .3 : .02, dz = n > 1 ? Math.sin(a) * .3 : .3, goal = `${t.at}|${n > 1 ? i : ''}|${n}`;
      if (w.goal !== goal) { const same = w.goal.split('|')[0] === t.at; w.goal = goal; if (first) { const at = spot(t.at); w.model.position.set(at.x + dx, 0, at.z + dz); } else { if (same && w.queue.length) w.queue.pop(); w.queue.push({ k: t.at, dx, dz }); walk(w, w.model, on && t.seat === me ? 1000 : 520, .16); } }
      const load = t.relic ? t.relic.all?.length ?? 1 : 0;
      if (load !== (w.load ?? 0)) { w.load = load; if (w.bag) { w.model.remove(w.bag); w.bag = null; } if (load) { w.bag = new T.Group(); for (let i = 0; i < load; i++) { const g = gemModel(); g.scale.setScalar(.62); g.position.set(0, i * .34, 0); w.bag.add(g); } w.bag.position.set(-.2, .72, 0); w.model.add(w.bag); } }
    }
    // The Listener: it crawls, but a catch is a pounce, after which it slips away under the floor.
    const bite = news.find(e => e.type === 'hurt' && e.why === 'listener');
    if (v.listener) {
      const b = beasts; if (!b.at) { const at = spot(v.listener); b.body.visible = true; b.key = v.listener; b.body.position.set(at.x, first ? 0 : -1.2, at.z); if (!first) { b.busy = true; run(1100, x => { b.body.position.y = -1.2 + out(x) * (1.2 + heightOf(v.listener)); }, () => { b.busy = false; walk(b, b.body, 620, .05); }); wave(at.clone().setY(WATER + .03), '#ff9ad0', 2, 1500); burst(at, '#7f9150', 26, 2.6); } }
      if (bite && b.at) { const prey = v.players[bite.seat]; b.queue.push({ k: prey.at, how: 'pounce' }, { k: v.listener, how: 'dive' }); } else if (b.at && b.at !== v.listener) b.queue.push({ k: v.listener, dz: -.2 });
      b.at = v.listener; walk(b, b.body, 900, .05);
    }
    for (const e of news) {
      if (e.type === 'cavein') { const at = spot(e.at), a = e.side * Math.PI / 3; at.x += Math.cos(a) * .8; at.z += Math.sin(a) * .8; at.y = .5; shake = 1; burst(at, '#9a8a80', 30, 2.4, .12); burst(at, '#cbbcae', 14, 1.4, .06); }
      if (e.type === 'sprung') { const at = spot(v.players[e.seat].at).setY(.3); for (const d of [0, 180, 360]) setTimeout(() => wave(at, '#ff7fc4', 2.6, 800), d); }
      if (e.type === 'chimes' && v.players[e.seat]) for (const d of [0, 200]) setTimeout(() => wave(spot(v.players[e.seat].at).setY(.5), '#ffd98a', 1.7, 700), d);
      if (e.type === 'pearls') burst(spot(v.players[e.seat].at).setY(.2), '#ffffff', 10, 1.8, .06);
    }
    marks = moves;
    // Following means keeping to your own thief, with a look across at anything big.
    const big = !hurry && news.findLast(e => ['relic', 'hurt', 'lost', 'escaped', 'cavein', 'wake', 'sprung'].includes(e.type));
    if (following && big) { const k = big.type === 'wake' ? v.listener : big.type === 'cavein' ? big.at : v.players[big.seat]?.at; if (k) { glance = spot(k); glanceEnd = clock + 2.1; } }
    if (v.turn === v.me && !news.some(e => e === big)) glance = null;
    swap(); if (on) { // inside, a look across is only a turn of the head, and only for things close by
      const k = home(), p = k && big && k !== big.at && big.seat !== me ? big.type === 'wake' ? v.listener : big.type === 'cavein' ? big.at : v.players[big.seat]?.at : null;
      if (p && p !== k && !thieves.get(me).trip && spot(p).distanceTo(spot(k)) < R3 * 2.3) { peek = { back: peek?.back ?? aim.a, end: clock + 1.7 }; gaze(wayTo(k, p)); }
      const turning = v.turn === me ? v.pending?.at ?? null : null; if (turning && turning !== asked) { peek = null; gaze(wayTo(k, turning), -.16); } asked = turning;
    }
    for (const m of [...rings.children]) { rings.remove(m); m.geometry.dispose(); m.material.dispose(); }
    const mark = (k, tint) => { const m = new T.Mesh(hexLine(.985, .06), new T.MeshBasicMaterial({ color: tint, transparent: true, depthWrite: false })), at = spot(k); m.position.set(at.x, rooms.has(k) ? .09 : WATER + .03, at.z); rings.add(m); };
    for (const m of moves) mark(m.to, m.wall ? '#ffb199' : '#fff3d6'); if (v.pending) mark(v.pending.at, '#ff7fc4');
    wake();
  }
  function reset() { for (const g of ghosts.values()) free(g.model); ghosts.clear(); for (const it of rooms.values()) free(it.group); for (const t of thieves.values()) free(t.model); for (const g of gems.values()) free(g.group); for (const r of rattles.values()) free(r); for (const m of [rooms, thieves, gems, rattles]) m.clear(); acts.clear(); loops.clear(); beasts.at = null; beasts.queue = []; beasts.busy = false; beasts.body.visible = false; last = 0; glance = peek = asked = null; on = false; mix = 0; following = true; Object.assign(want, { yaw: 0, tilt: .92, far: near() }); jump = true; }

  // ---- the loop. It rests when hidden, and slows down when nothing is happening.
  let bubble = 0, ticks = 0, lit = [], raf = 0, before = 0, slow = 0, jump = true, after = null, busyUntil = 0, skipped = 0;
  const wake = () => { busyUntil = performance.now() + 700; if (!raf && !document.hidden) { before = performance.now(); raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && view) wake(); });
  function resize() { const b = canvas.parentElement.getBoundingClientRect(); if (!b.width || !b.height) return false; if (b.width !== W || b.height !== H) { W = b.width; H = b.height; gl.setPixelRatio(ratio); gl.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); if (following) want.far = near(); } return true; }
  function frame(now) {
    raf = 0; if (!canvas.isConnected || canvas.hidden || !resize()) return; const active = [...acts].some(a => !a.idle) || now < busyUntil || mix !== (on ? 1 : 0) || (on && Math.abs(aim.a - look.a) + Math.abs(aim.up - look.up) > .004) || flecks.some(f => f.life > 0);
    if (!active && now - before < 40) { raf = requestAnimationFrame(frame); return; } // about 24 pictures a second at rest
    const gap = now - before, dt = Math.min(.05, gap / 1000); before = now; clock += dt;
    if (active && gap > 45 && gap < 400) { if (++slow > 40 && ratio > 1) { ratio = Math.max(1, ratio - .5); slow = 0; W = 0; } else if (slow > 90 && gl.shadowMap.enabled) { gl.shadowMap.enabled = false; sun.castShadow = false; solid.needsUpdate = true; } } else slow = Math.max(0, slow - 1);
    for (const a of [...acts]) { a.t += dt * 1000; const x = Math.min(1, a.t / Math.max(1, a.ms)); a.step(x); if (x >= 1) { acts.delete(a); a.end?.(); } }
    sea.material.uniforms.t.value = clock; grid.visible = !on; for (const m of mist) m.visible = !on;
    for (const g of gems.values()) { g.gem.rotation.y = clock * 1.2; const s = on ? .6 : Math.max(1, eye.far / 11); g.gem.scale.setScalar(s); g.gem.position.y = .5 + s * .14 + Math.sin(clock * 1.8) * .05; g.n.scale.set(.72 * s, .45 * s, 1); g.n.position.y = g.gem.position.y + .5 * s; if (on) { g.gem.position.y -= .16; g.n.position.y = g.gem.position.y + .27; g.n.scale.set(.36, .225, 1); } }
    for (const [seat, w] of thieves) { const b = w.model.userData.body; b.rotation.z = w.stride ? Math.sin(clock * 22) * .09 : 0; b.position.y = w.stride ? 0 : Math.sin(clock * 2 + seat) * .008; if (!w.busy && !w.gone) w.model.position.y = heightOf(w.key); if (w.bag) w.bag.rotation.y = clock * 2; }
    for (const [k, m] of rattles) if (!active) m.position.y = heightOf(k);
    { const b = beasts, l = b.body.userData.legs; l.forEach((x, i) => { x.rotation.y = x.userData.y + (b.stride ? Math.sin(clock * 15 + i * 2.4) * .3 : 0); x.rotation.x = b.stride ? Math.sin(clock * 15 + i * 2.4 + 1.5) * .14 : Math.sin(clock * 1.5 + i) * .03; }); if (!b.busy && b.at) b.body.position.y = heightOf(b.key) + Math.sin(clock * 1.3) * .015; }
    for (const m of rings.children) m.material.opacity = .55 + Math.sin(clock * 4) * .3;
    for (let i = 0; i < 160; i++) { const f = flecks[i]; if (f.life <= 0) continue; f.life -= dt * 1.1; f.v.y -= 6.5 * dt; f.p.addScaledVector(f.v, dt); if (f.life <= 0) bits.setMatrixAt(i, Z); else bits.setMatrixAt(i, M.compose(f.p, Q.setFromEuler(E.set(f.r, f.r + clock * 3, 0)), new T.Vector3().setScalar(f.size * Math.min(1, f.life * 2)))); } bits.instanceMatrix.needsUpdate = true;
    const mine = thieves.get(me)?.model.position;
    if (glance && clock > glanceEnd) glance = null;
    if (following) { const to = glance ?? mine ?? [...thieves.values()][0]?.model.position; if (to) { want.x = to.x; want.z = to.z; } }
    const ease = jump || calm() ? 1 : 1 - Math.exp(-dt * (fingers.size ? 22 : 5)); const jumped = jump; jump = false; if (peek && clock > peek.end) { aim.a = turnTo(look.a, peek.back); peek = null; }
    for (const k in look) look[k] += (aim[k] - look[k]) * (jumped || calm() ? 1 : 1 - Math.exp(-dt * (fingers.size ? 24 : 6.5))); mix = jumped || calm() ? +on : Math.max(0, Math.min(1, mix + (on ? dt : -dt) / .9)); if (on) stand(dt);
    const spotX = on ? head.x : eye.x, spotZ = on ? head.z : eye.z; for (const k in eye) eye[k] += (want[k] - eye[k]) * ease;
    const flick = (i, much) => 1 + (Math.sin(clock * 11 + i * 5) + Math.sin(clock * 17.3 + i * 9) * .6) * much * (calm() ? 0 : 1);
    if (mine) lamp.position.set(mine.x + .25, mine.y + 1.2, mine.z + .35); if (on && mine) lamp.position.set(head.x + Math.cos(look.a) * .12 - Math.sin(look.a) * .16, head.y + .3, head.z + Math.sin(look.a) * .12 + Math.cos(look.a) * .16); lamp.color.set(on ? '#ffd2a0' : '#ffb45e'); lamp.intensity = mine ? (on ? 3.7 : 4.4) * flick(1, .035) : 0;
    { let i = 0; for (const [seat, w] of thieves) if (seat !== me && i < 3) { const l = others[i++], p = w.model.position; l.position.set(p.x + .2, p.y + .9, p.z + .2); l.intensity = 1.9 * flick(i, .05); } while (i < 3) others[i++].intensity = 0; }
    if (!(++ticks % 12) || jumped) { // which torches are close enough to matter
      lit = []; for (const it of rooms.values()) { const f = it.group.userData.flame; if (f) { const g = it.group.position, x = g.x + f[0], z = g.z + f[2]; lit.push([Math.hypot(x - spotX, z - spotZ), x, it, z]); } } lit.sort((a, b) => a[0] - b[0]);
    }
    flames.forEach((l, i) => { const f = lit[i]; if (f) l.position.set(f[1] * .97 + f[2].group.position.x * .03, f[2].group.position.y + .75, f[3] * .97 + f[2].group.position.z * .03); l.intensity = f ? 1.5 * flick(i + 4, .1) : 0; });
    halo.opacity = .5 * flick(3, .06);
    if (!calm() && clock > bubble) { bubble = clock + .5 + Math.random() * 1.1; const a = Math.random() * 6.3, d = 1 + Math.random() * eye.far * .5; wave(new T.Vector3(spotX + Math.cos(a) * d, WATER + .025, spotZ + Math.sin(a) * d), '#8d9c55', .16 + Math.random() * .16, 1500); }
    { const b = beasts.body; dread.intensity = b.visible ? 1.5 + Math.sin(clock * 2.2) * .5 : 0; dread.position.set(b.position.x, b.position.y + .8, b.position.z); }
    const wide = Math.max(1, eye.far / 9); for (const m of mist) { const u = m.userData; u.a += dt * u.s; m.position.set(eye.x + Math.cos(u.a) * u.r * 4 * wide, .12, eye.z + Math.sin(u.a * 1.3) * u.r * 3.4 * wide); }
    // The signs along the bottom cover some of the picture, so aim a little lower than the middle.
    const drop = (pad.low - pad.top) / 2 * 2 * eye.far * Math.tan(38 * Math.PI / 360) / H, sx = Math.sin(eye.yaw), cz = Math.cos(eye.yaw), tx = eye.x + sx * drop, tz = eye.z + cz * drop;
    cam.position.set(tx + sx * Math.cos(eye.tilt) * eye.far, Math.sin(eye.tilt) * eye.far, tz + cz * Math.cos(eye.tilt) * eye.far); cam.lookAt(tx, 0, tz);
    const m = inout(mix); if (m > 0) { // through your eyes, or on the way there or back
      above.position.copy(cam.position); above.quaternion.copy(cam.quaternion); const fov = lens(), up = look.up - (pad.low - pad.top) / 2 / H * fov * Math.PI / 180;
      cam.position.copy(head); cam.lookAt(head.x + Math.cos(look.a) * Math.cos(up), head.y + Math.sin(up), head.z + Math.sin(look.a) * Math.cos(up));
      if (m < 1) { cam.position.lerp(above.position, 1 - m); cam.quaternion.slerp(above.quaternion, 1 - m); } cam.fov = 38 + (fov - 38) * m; cam.near = .1 - .07 * m; cam.updateProjectionMatrix();
    } else if (cam.fov !== 38) { cam.fov = 38; cam.near = .1; cam.updateProjectionMatrix(); }
    if (shake > .01) { const much = shake * (on ? .07 : .16); cam.position.x += (Math.random() - .5) * much; cam.position.y += (Math.random() - .5) * much; shake *= Math.exp(-dt * 6); }
    sun.target.position.set(eye.x, 0, eye.z); sun.position.set(eye.x - 5, 10, eye.z - 4); world.fog.near = eye.far + 4; world.fog.far = eye.far + 20 + span * 1.6 * Math.max(0, eye.far / 12 - .6);
    if (m > 0) { sun.target.position.set(spotX, 0, spotZ); sun.position.set(spotX - 5, 10, spotZ - 4); world.fog.near += (1.6 - world.fog.near) * m; world.fog.far += (7.5 - world.fog.far) * m; }
    gl.render(world, cam); after?.();
    raf = requestAnimationFrame(frame); if (calm() && !active) { cancelAnimationFrame(raf); raf = 0; }
  }
  const P = new T.Vector3(), seen = (x, y, z) => { // a point on screen. Behind the camera a projection is upside down, so that is worked out first.
    const behind = P.set(x, y, z).applyMatrix4(cam.matrixWorldInverse).z > -cam.near; P.applyMatrix4(cam.projectionMatrix); return { x: (P.x + 1) / 2 * W, y: (1 - P.y) / 2 * H, behind };
  };
  return {
    draw, wake,
    /** First person on or off. It stays set while your thief is out of the ruin, but then you see the ruin from above. */
    get inside() { return inside; }, set inside(x) { inside = !!x; swap(); wake(); },
    /** Looks at doorway d of your room, 0 to 5. */
    face(d) { peek = null; gaze(d * SIDE); wake(); },
    /** Turns by steps of 60 degrees. More than 0 is to the right. */
    turn,
    /** Which way you look, as an angle in the x,z plane. */
    get facing() { return look.a; },
    /** Where doorway d of your own room is on screen, in pixels. up: height above your floor. */
    doorway(d, up = .6) { const k = home() ?? view?.players[me].at ?? '0,0', s = spot(k); return seen(s.x + Math.cos(d * SIDE) * .8, heightOf(k) + up, s.z + Math.sin(d * SIDE) * .8); },
    /** Where a room is on screen, in pixels from the canvas's corner. up: height above the floor. */
    place(k, up = 0) { const s = spot(k); return seen(s.x, up, s.z); },
    /** How wide a room looks, in pixels. */
    get roomSize() { return on ? 200 : R3 * H / (2 * eye.far * Math.tan(38 * Math.PI / 360)); },
    /** A point part of the way from one room to another, for signs that should not hide either. */
    between(a, b, part, up = 0) { const s = spot(a).lerp(spot(b), part); return seen(s.x, up, s.z); },
    onFrame(f) { after = f; }, margins(top, low) { pad = { top, low }; },
    /** 1 is as dark as it was meant to be; more is brighter. */
    set light(x) { gl.toneMappingExposure = x; wake(); },
    /** Which side of the picture the Listener is on: -1 left, 1 right. */
    get side() { if (on) return Math.sin(Math.atan2(beasts.body.position.z - head.z, beasts.body.position.x - head.x) - look.a); P.copy(beasts.body.position).project(cam); return Math.max(-1, Math.min(1, P.x)); },
    /** How many rooms away the Listener is, or 99. */
    get danger() { const m = thieves.get(me)?.model.position; return m && beasts.body.visible ? m.distanceTo(beasts.body.position) / R3 : 99; },
    get following() { return following; }, get size() { return { W, H }; },
    follow() { if (on) gaze(Math.round(look.a / SIDE) * SIDE); following = true; glance = null; Object.assign(want, { far: near(), tilt: .92, yaw: turnTo(want.yaw, 0) }); onLook?.(true); wake(); },
    overview() { following = false; glance = null; Object.assign(want, { x: 0, z: 0, far: whole(), tilt: 1.2, yaw: turnTo(want.yaw, 0) }); onLook?.(false); wake(); },
    zoom(by) { if (on) { widen(by); return wake(); } let_go(); want.far *= by; hold(); wake(); },
    get stats() { return { calls: gl.info.render.calls, triangles: gl.info.render.triangles, rooms: rooms.size, ratio }; },
  };
}
