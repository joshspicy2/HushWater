// The ruin from the inside: what each room looks like to a thief standing in it. Models only, all built here from simple shapes.
// Drop-ins for the two room models in ruin3d.js, which are made to be seen from above.
import * as T from './three-module.js';
import { chance, box, ball, rod, join, solid, glow, FLOOR } from './shapes.js';

const TAU = Math.PI * 2, SIDE = Math.PI / 3;
const FACE = .72, BACK = .755, EDGE = .866; // how far out a wall's stones, its mortar and its far side are. EDGE meets the next room's wall
const DOOR = .25, SPRING = .75; // half a doorway's width, and where its arch starts to curve. The top of the arch is the two added up
const murk = new T.MeshLambertMaterial({ vertexColors: true, color: new T.Color(1.4, 1.5, 1.4), transparent: true, opacity: .82 });
/** Materials every room shares. Never dispose of these. */
export const keep = [solid, glow, murk];

const hex = c => '#' + c.getHexString(), shade = (c, d, s = 0) => hex(new T.Color(c).offsetHSL(0, s, d)), pick = (some, list) => list[Math.floor(some() * list.length)];
const STONE = ['#828478', '#757a6e', '#918b7c', '#6c7165', '#847c76'], MORTAR = '#3f3d36', WOOD = '#8a5434', DARK = '#4a2c1a', IRON = '#5a5a58', GOLD = '#e9b949', MOSS = ['#5f8238', '#74983f', '#4b6b30'];

// ---- a pile of loose triangles, for the stonework: far fewer of them than whole boxes would take
function pile() {
  const pos = [], col = [], c = new T.Color(), wet = new T.Color('#4d6630'), v = new T.Color();
  const face = (pts, tint, damp = 0) => { // a flat face, its corners going round to the left as you look at it. damp: how green it gets near the floor
    c.set(tint); for (let i = 1; i < pts.length - 1; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) { pos.push(...p); v.copy(c); if (damp) v.lerp(wet, damp * Math.max(0, 1 - p[1] / .5)).multiplyScalar(1 - .28 * Math.max(0, 1 - p[1] / .2)); col.push(v.r, v.g, v.b); }
  };
  /** A stone with worn edges: a big outline at the back, a smaller one in front. hidden: edges nobody can see. */
  const stone = (back, front, tint, damp, hidden = []) => { face(front, tint, damp); back.forEach((b, i) => { if (hidden.includes(i)) return; const j = (i + 1) % back.length; face([b, back[j], front[j], front[i]], tint, damp); }); };
  const done = () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g; };
  return { face, stone, done };
}
function weld(list) { // several finished shapes into one
  const g = new T.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) { const all = new Float32Array(list.reduce((n, x) => n + x.attributes[name].array.length, 0)); let at = 0; for (const x of list) { all.set(x.attributes[name].array, at); at += x.attributes[name].array.length; } g.setAttribute(name, new T.BufferAttribute(all, 3)); }
  list.forEach(x => x.dispose()); return g;
}
/** Parts laid out facing a wall (x runs out towards it, z along it, the floor at 0), turned to stand by the wall at angle a. */
const stand = (parts, a, far = 0) => join(parts).applyMatrix4(new T.Matrix4().makeRotationY(-a).multiply(new T.Matrix4().makeTranslation(far, 0, 0)));
const turned = (a, x, y, z) => [Math.cos(a) * x - Math.sin(a) * z, y, Math.sin(a) * x + Math.cos(a) * z];
function shaded(parts, up = .55) { // for things that shine by themselves: bright on top, dimmer below, so they still look round
  const g = join(parts), n = g.attributes.normal, c = g.attributes.color; for (let i = 0; i < n.count; i++) { const k = 1 - up * (.5 - n.getY(i) * .5); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); } return g;
}
const squash = (r, y, n = 6) => ball(r, n).scale(1, y, 1), mound = (r, y, n = 6) => new T.SphereGeometry(r, n, 3, 0, TAU, 0, Math.PI / 2).scale(1, y, 1), spike = (r, h, n = 4) => new T.ConeGeometry(r, h, n, 1, true);

// ---- the shell: floor, walls, arches
function flags(p, some, tone) {
  const at = (a, r) => { const k = ((a % SIDE) + SIDE) % SIDE, d = Math.min(k, SIDE - k), f = EDGE / Math.cos(d); return [Math.cos(a) * r * f, Math.sin(a) * r * f]; }; // rings follow the room's six sides
  const slab = (pts, tint, hidden) => { const y = (some() - .5) * .014, mid = pts.reduce((m, q) => [m[0] + q[0] / pts.length, m[1] + q[1] / pts.length], [0, 0]), tip = (some() - .5) * .03, inset = ([x, z], by) => { const dx = mid[0] - x, dz = mid[1] - z, l = Math.hypot(dx, dz); return [x + dx / l * by, z + dz / l * by]; };
    p.stone(pts.map(q => { const [x, z] = inset(q, .008); return [x, -.035, z]; }), pts.map(q => { const [x, z] = inset(q, .026); return [x, y + (x - mid[0]) * tip, z]; }), tint, 0, hidden); };
  const spin = some() * SIDE; slab(Array.from({ length: 6 }, (_, i) => at(spin - i * SIDE, .3)), tone(some));
  for (const [r0, r1, n] of [[.3, .62, 6], [.62, .97, 11]]) { const turn = some() * TAU, cuts = Array.from({ length: n }, (_, i) => turn + (i + (some() - .5) * .45) / n * TAU);
    for (let i = 0; i < n; i++) { const a = cuts[i], b = i === n - 1 ? cuts[0] + TAU : cuts[i + 1], k = Math.ceil(a / SIDE - .5) * SIDE + SIDE / 2, bend = [k, k - SIDE].find(x => x > a + .06 && x < b - .06); slab([at(b, r1), ...(bend ? [at(bend, r1)] : []), at(a, r1), at(a, r0), at(b, r0)], tone(some), r1 < .9 ? [] : bend ? [0, 1] : [0]); } }
}
function stones(p, a, some, z0, z1, y0, y1, tint, out = 0, hidden = []) { // one stone in the wall at angle a
  const f = FACE + out + (some() - .5) * .028, b = .012 + some() * .01, w = () => (some() - .5) * .01, at = (x, y, z) => turned(a, x, y, z);
  p.stone([at(BACK, y0, z0), at(BACK, y0, z1), at(BACK, y1, z1), at(BACK, y1, z0)], [at(f + w(), y0 + b, z0 + b), at(f + w(), y0 + b, z1 - b), at(f + w(), y1 - b, z1 - b), at(f + w(), y1 - b, z0 + b)], tint, .75, hidden);
}
function wall(p, a, some) {
  const at = (x, y, z) => turned(a, x, y, z), top = 1.08, gone = some() < .3 ? 1 + Math.floor(some() * 2) : 0;
  p.face([at(BACK, -.06, -.46), at(BACK, -.06, .46), at(BACK, top, .46), at(BACK, top, -.46)], MORTAR, .5);
  p.face([at(EDGE, -.06, .5), at(EDGE, -.06, -.5), at(EDGE, top, -.5), at(EDGE, top, .5)], '#6b655c');
  p.face([at(BACK, top, -.46), at(BACK, top, .46), at(EDGE, top, .5), at(EDGE, top, -.5)], MORTAR);
  const drip = (some() - .5) * .8; let y = 0; for (let row = 0; row < 4; row++) {
    const h = row === 3 ? top - y : .23 + some() * .08, n = row % 2 ? 4 : 3; let z = -.43;
    for (let i = 0; i < n; i++) { const w = i === n - 1 ? .43 - z : .86 / n * (.8 + some() * .4); const c = new T.Color(shade(pick(some, STONE), (some() - .5) * .07)); if (Math.abs(z + w / 2 - drip) < .12) c.lerp(new T.Color('#3f5230'), .5); /* where water has run down for years */ if (some() > .05) stones(p, a, some, z, z + w, y, y + h, hex(c)); z += w; }
    y += h;
  }
  if (some() < .75) { let z = (some() - .5) * .5, y = 1.02, w = .012; const lean = (some() - .5) * .1; // a crack working its way down
    for (let i = 0; i < 4 && y > .3; i++) { const z1 = z + lean + (i % 2 ? .06 : -.05) * (.5 + some()), y1 = y - .09 - some() * .1, w1 = i === 3 ? .001 : w * .75; p.face([at(.697, y1, z1 - w1), at(.697, y1, z1 + w1), at(.697, y, z + w), at(.697, y, z - w)], '#23241d'); z = z1; y = y1; w = w1; } }
  for (let i = 0; i < 4; i++) { const h = gone && i >= 1 && i <= gone ? .04 : .11 + some() * .15; crown(p, a, some, -.33 + i * .22, .2, top, h); }
}
function crown(p, a, some, z, w, y, h) { // the ragged top row, open underneath
  const at = (x, up, zz) => turned(a, x + tilt * zz, y - .01 + up * h, z + zz * w / 2), tilt = (some() - .5) * .02, x = FACE + (some() - .5) * .03, tint = shade(pick(some, STONE), -.02 + some() * .05), c = [[x, -1], [x, 1], [EDGE - .01, 1], [EDGE - .01, -1]];
  c.forEach(([m, n], i) => { if (i === 1) return; const [m1, n1] = c[(i + 1) % 4]; p.face([at(m, 0, n), at(m1, 0, n1), at(m1, 1, n1), at(m, 1, n)], tint); }); p.face(c.map(([m, n]) => at(m, 1, n)), tint);
}
function arch(p, parts, list, a, some) {
  const at = (x, y, z) => turned(a, x, y, z), s = new T.Shape(), top = 1.1, base = pick(some, STONE);
  s.moveTo(-.5, -.06); s.lineTo(-DOOR, -.06); s.lineTo(-DOOR, SPRING); s.absarc(0, SPRING, DOOR, Math.PI, 0, true); s.lineTo(DOOR, -.06); s.lineTo(.5, -.06); s.lineTo(.5, top); s.lineTo(-.5, top); s.closePath();
  list.push(join([[new T.ExtrudeGeometry(s, { depth: EDGE - BACK, bevelEnabled: false, curveSegments: 7 }).rotateY(Math.PI / 2).translate(BACK, 0, 0), '#6d665b', 0, 0, 0, -a]]));
  for (const side of [-1, 1]) { let y = 0; for (let i = 0; i < 3; i++) { const h = i === 2 ? SPRING - y : .2 + some() * .08, z = [side * DOOR, side * .43].sort((m, n) => m - n); stones(p, a, some, z[0], z[1], y, y + h, shade(base, .05 + some() * .06), -.015, [side > 0 ? 1 : 3]); y += h; } }
  for (let i = 0; i < 7; i++) { // the ring of wedge stones over the doorway
    const b0 = i / 7 * Math.PI, b1 = (i + 1) / 7 * Math.PI, m = (b0 + b1) / 2, f = FACE - (i === 3 ? .045 : .015) - some() * .012, r1 = i === 3 ? .395 : .35 + some() * .02, dot = (x, r, b) => at(x, SPRING + Math.sin(b) * r, -Math.cos(b) * r);
    p.stone([dot(BACK, DOOR, b1), dot(BACK, DOOR, b0), dot(BACK, r1, b0), dot(BACK, r1, b1)].reverse(), [dot(f, DOOR + .012, b1 - .04), dot(f, DOOR + .012, b0 + .04), dot(f, r1 - .014, b0 + .04), dot(f, r1 - .014, b1 - .04)].reverse(), shade(base, i === 3 ? .16 : .06 + some() * .08), 0);
  }
  for (let i = 0; i < 4; i++) crown(p, a, some, -.33 + i * .22, .2, top, .06 + some() * .13);
  const [x, , z] = at((BACK + EDGE) / 2, 0, 0); parts.push([box(EDGE - BACK + .04, .05, DOOR * 2 - .01), '#b8ab93', x - Math.cos(a) * .02, -.017, z - Math.sin(a) * .02, -a]);
}
function pillar(parts, a, some, grand) {
  const h = grand ? 1.42 : 1.2 + some() * .3, r = .115, tint = grand ? '#a58d9c' : shade(pick(some, STONE), .02), pts = [[r + .035, -.05], [r + .035, .09], [r, .13], [r - .006, h - .1], [r + .03, h - .05], [.001, h + (grand ? 0 : (some() - .3) * .12)]].map(q => new T.Vector2(...q));
  parts.push([new T.LatheGeometry(pts, 4, -Math.PI * .65, Math.PI * 1.3), tint, Math.cos(a) * .895, 0, Math.sin(a) * .895, -a - Math.PI / 2 + (some() - .5) * .3]);
}
function rib(parts, a, some, whole) { // what is left of a vaulted roof: a curve of stones leaning in from a pillar
  const n = whole ? 5 : 2 + Math.floor(some() * 3), tint = whole ? '#8f7787' : pick(some, STONE);
  for (let i = 0; i < n; i++) { const b = (i + .5) / 6 * 1.35, r = .9 - (1 - Math.cos(b)) * .85, y = 1.28 + Math.sin(b) * .62; parts.push([box(.11, .2, .12), shade(tint, (some() - .5) * .05), Math.cos(a) * r, y, Math.sin(a) * r, -a, 0, b * .95]); }
}
function growth(parts, some, r, dirs, thick) { // moss at the foot of the walls, and creepers hanging down them
  for (let i = 0; i < (thick ? 7 : 4); i++) { const a = pick(some, dirs) + (some() - .5) * .5, d = .64 + some() * .06; parts.push([mound(.05 + some() * (thick ? .09 : .05), .6, 5), pick(some, MOSS), Math.cos(a) * d, .005, Math.sin(a) * d, some() * 6]); }
  for (let i = 0; i < (thick ? 9 : 4); i++) { const a = pick(some, dirs), z = (some() - .5) * .7, h = .18 + some() * (thick ? .55 : .35), [x, , zz] = turned(a, .69, 0, z); parts.push([spike(.014 + some() * .012, h, 3), pick(some, MOSS), x, 1.17 - h / 2, zz, some() * 3, Math.PI, 0]); if (some() < .7) parts.push([mound(.045, .6, 5), pick(some, MOSS), x, 1.16, zz]); }
}

// ---- what stands in the rooms. x runs out to the wall, which is at about .2, and z along it
function pearls(list) { // [size, x, y, z]: smooth, pink underneath, with a bright spot where the light catches them
  const dim = new T.Color('#a8829a'), pale = new T.Color('#fff0f8'), c = new T.Color();
  return weld(list.map(([r, x, y, z]) => { const g = new T.SphereGeometry(r, r > .03 ? 9 : 5, r > .03 ? 6 : 4).toNonIndexed(), n = g.attributes.normal, col = new Float32Array(n.count * 3); for (let i = 0; i < n.count; i++) { const k = n.getY(i) * .5 + .5; c.copy(dim).lerp(pale, Math.min(1, k * 1.15)); c.toArray(col, i * 3); } g.setAttribute('color', new T.BufferAttribute(col, 3)); return g.translate(x, y, z); }));
}
function shell(parts, x, y, z, ry, size = 1) { // two smooth halves, the top one lifted
  for (const [up, tint] of [[.06, '#b98fa3'], [1.05, '#d9b9c6']]) parts.push([ball(.12 * size, 8).scale(1, .2, .86).translate(0, 0, .1 * size).rotateX(-up), tint, x, y + .03, z, ry]);
}
function furnish(kind, r, some, a) {
  const S = [], G = [], n = r.n ?? 2; // S: plain things, G: things that shine
  switch (kind) {
    case 'chest': return { S: [[box(.4, .05, .62), '#6b655c', -.1, .005, 0], ...Array.from({ length: r.used ? 1 : 4 }, () => [rod(.022, .022, .01, 7), GOLD, -.33 - some() * .1, .012, (some() - .5) * .6, 0, some() * .4])], G };
    case 'spring': // water pours from a carved spout into a round basin
      S.push([rod(.25, .21, .24, 12), '#8fa7a5', -.05, .12], [rod(.28, .28, .05, 12), '#a9bfbc', -.05, .245], [box(.12, .62, .34), '#7f9694', .17, .31], [box(.14, .07, .4), '#a9bfbc', .16, .64], [new T.CylinderGeometry(.2, .2, .1, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), '#8fa7a5', .16, .67], [rod(.045, .06, .14, 7), '#c3d3cf', .07, .53, 0, 0, 0, 1.35]);
      G.push([rod(.235, .235, .012, 14), '#4fc4c8', -.05, .272], [rod(.016, .03, .25, 6), '#bdfaf4', 0, .4], [squash(.075, .35, 7), '#d8fffb', 0, .275], ...[[-.17, .08], [-.12, -.12], [.03, .16]].map(([x, z]) => [rod(.02, .03, .006, 7), '#b5f7f2', x, .279, z]), [new T.TorusGeometry(.055, .013, 4, 12).rotateY(Math.PI / 2), '#8df0ee', .105, .75]); break;
    case 'chimes': // a beam on two posts, with brass tubes hanging at head height
      S.push(...[-1, 1].flatMap(s => [[rod(.024, .034, 1.06, 6), DARK, 0, .53, s * .34], [box(.12, .05, .12), '#6b655c', 0, .02, s * .34]]), [box(.07, .06, .84), WOOD, 0, 1.06], [box(.05, .035, .74), WOOD, 0, .98]);
      [-.25, -.15, -.05, .05, .15, .25].forEach((z, i) => { const h = [.46, .4, .33, .27, .21, .17][i], lean = (some() - .5) * .12; S.push([new T.CylinderGeometry(.004, .004, .09, 3, 1, true), '#cbb58a', 0, .935, z], [rod(.026, .026, h, 7), i % 2 ? '#f0c04a' : '#d99a34', lean * h * .4, .895 - h / 2, z, 0, 0, lean], [box(.05, .016, .05), '#ffe08a', lean * h * .1, .885, z]); });
      S.push([rod(.004, .004, .3, 3), '#cbb58a', -.05, .83, 0], [rod(.045, .045, .02, 8), WOOD, -.05, .68, 0, 0, 0, Math.PI / 2]); break;
    case 'moss': for (let i = 0; i < 6; i++) S.push([mound(.1 + some() * .11, .85, 7), pick(some, MOSS), .02 + (some() - .3) * .22, .01, (some() - .5) * .66, some() * 6]);
      S.push([mound(.19, 1.1, 8), MOSS[0], .03, .02, .05]); for (let i = 0; i < 5; i++) { const x = -.12 + some() * .2, z = (some() - .5) * .6, h = .16 + some() * .16; S.push([rod(.009, .013, h, 5), '#d8d2a8', x, h / 2 + .02, z]); G.push([new T.SphereGeometry(.034 + some() * .02, 6, 2, 0, TAU, 0, Math.PI / 2), '#cdee7a', x, h + .015, z]); } break;
    case 'peddler': // a counter under a striped awning, a hanging lantern, and things to buy
      S.push([box(.24, .035, .74), '#a8683a', 0, .37], [box(.03, .32, .68), WOOD, -.08, .2], ...[-.2, 0, .2].map(z => [box(.012, .3, .02), DARK, -.1, .2, z]), ...[-.35, .35].flatMap(z => [[rod(.016, .02, .92, 5), DARK, -.1, .46, z], [rod(.016, .02, 1.06, 5), DARK, .13, .53, z]]));
      for (let i = -3; i <= 3; i++) S.push([box(.36, .02, .112), i % 2 ? '#fbe6cf' : '#c8452f', 0, 1, i * .112, 0, 0, .42], [box(.016, .07, .1), i % 2 ? '#e8d2b8' : '#a83524', -.168, .895, i * .112]);
      S.push([rod(.035, .045, .1, 7), '#8c5a8f', -.02, .435, -.27], [rod(.014, .014, .05, 5), '#8c5a8f', -.02, .5, -.27], [box(.1, .08, .12), GOLD, .02, .43, .1, .4], [box(.105, .02, .03), DARK, .02, .45, .1, .4], [rod(.03, .03, .18, 7), '#c9a36b', 0, .418, .27, .3, 0, Math.PI / 2], [squash(.05, .8, 7), '#b5533a', -.03, .42, -.02], [box(.15, .14, .15), WOOD, -.2, .07, .27, .3], [squash(.075, 1.1, 8), '#7a6a58', -.2, .07, -.25], [rod(.004, .004, .1, 3), DARK, -.12, .82, .2], [rod(.034, .034, .012, 6), IRON, -.12, .77, .2]);
      G.push([ball(.038, 7), '#7fe0f0', -.03, .43, -.15], [rod(.026, .026, .06, 6), '#ffcf6b', -.12, .735, .2]); break;
    case 'landing': { // the boat you came in, pulled up on the stones, with its sail rolled
      const at = [[-.42, .015, .2], [-.3, .09, .15], [-.1, .135, .13], [.12, .135, .13], [.3, .1, .14], [.4, .06, .17]], hull = pile(), q = ([z, w, h], s, k) => [s * w * k, k === 1 ? h : .03 + (h - .13) * .5, z];
      for (let i = 0; i < 5; i++) { const m = at[i], o = at[i + 1]; for (const [k0, k1, up] of [[1, .55, 1], [.55, 0, 1]]) for (const s of [-1, 1]) { const f = [q(m, s, k0), q(o, s, k0), q(o, s, k1), q(m, s, k1)], tint = k0 === 1 ? i % 2 ? '#9a6340' : '#8f5a39' : '#74452b'; hull.face(s > 0 ? f.slice().reverse() : f, tint); hull.face((s > 0 ? f : f.slice().reverse()).map(([x, y, z]) => [x * .9, y + .012, z]), up ? '#6b3f28' : tint); } }
      const g = hull.done().rotateZ(.12).translate(-.02, .02, 0);
      S.push([box(.2, .02, .06), '#b98253', -.02, .12, -.14], [box(.2, .02, .06), '#b98253', -.02, .12, .14], [rod(.014, .02, .82, 6), DARK, .02, .48, .02, 0, 0, .06], [rod(.012, .012, .52, 5), DARK, 0, .72, .02, 0, Math.PI / 2, 0], [rod(.045, .035, .46, 7), '#efe0c4', 0, .68, .02, 0, Math.PI / 2, 0], ...[-.14, 0, .14].map(z => [rod(.05, .05, .02, 7), '#a8683a', 0, .68, z + .02, 0, Math.PI / 2, 0]), [box(.02, .015, .6), '#b98253', -.17, .09, .05, .2, .24], [box(.07, .015, .13), '#b98253', -.25, .02, .36, .2, .24], [rod(.03, .036, .34, 7), DARK, .12, .17, -.36], [rod(.045, .045, .03, 8), '#cbb58a', .12, .24, -.36], [rod(.034, .034, .012, 6), IRON, -.02, .235, -.35]);
      G.push([rod(.026, .026, .06, 6), '#ffcf6b', -.02, .2, -.35]); return { S, G, extra: g };
    }
    case 'vault': S.push([box(.06, .74, .5), '#8f7787', .17, .37], [box(.1, .06, .58), '#c7a9bb', .16, .76], ...[-.22, .22].map(z => [rod(.035, .045, .74, 7), '#c7a9bb', .12, .37, z])); // a carved panel. The plinth is in the middle of the room
      G.push([new T.OctahedronGeometry(.07, 0).scale(.4, 1.4, 1), '#ff9ad0', .13, .5, 0], ...[0, 1, 2].map(i => [box(.012, .014, .26 - i * .07), '#c9669d', .135, .3 - i * .06, 0])); break;
    case 'pearls': break;
    default: if (some() < .5) for (let i = 0; i < 6; i++) S.push([box(.1 + some() * .14, .07 + some() * .1, .1 + some() * .1), pick(some, STONE), -.02 + some() * .14, .05 + (i > 3 ? .1 : 0), (some() - .5) * .5, some() * 3, some() * .5]); // fallen stones
      else S.push([squash(.1, 1.25, 9), '#a0664a', .02, .11, -.16], [rod(.05, .035, .07, 8), '#b87a5a', .02, .25, -.16], [squash(.075, 1.1, 8), '#8c5a42', -.02, .03, .1, .4, 1.3], [new T.ConeGeometry(.06, .08, 4), '#a0664a', -.16, .02, .24, 1, 1.2]); // old jars
  }
  return { S, G };
}
const strew = (n, some, r0, r1) => Array.from({ length: n }, (_, i) => { const a = i * 2.4 + some() * .8, d = r0 + some() * (r1 - r0); return [Math.cos(a) * d, Math.sin(a) * d]; });
const PLINTH = [[rod(.2, .24, .07, 6), '#6f5d69', 0, .03], [rod(.1, .14, .2, 6), '#8f7787', 0, .15], [rod(.16, .12, .05, 6), '#a58d9c', 0, .27]];

/**
 * A room as seen from inside it. Same use as roomModel in ruin3d.js.
 * userData.flame: where the torch burns. userData.focus: the thing worth looking at, or undefined if the room is plain.
 */
export function insideRoom(r, seed) {
  const some = chance('in' + seed), kind = r.kind, base = new T.Color(FLOOR[kind] ?? '#bfae98'), tone = s => hex(base.clone().multiplyScalar(.8).offsetHSL(0, -.08, (s() - .5) * .1)), p = pile(), parts = [], list = [], S = [], G = [], P = [], shine = [];
  const shut = [0, 1, 2, 3, 4, 5].filter(d => !r.doors.includes(d)), solidSides = shut.map(d => d * SIDE), corners = [0, 1, 2, 3, 4, 5].map(d => (d + .5) * SIDE);
  const spotA = shut.length ? pick(some, solidSides) : pick(some, corners), far = shut.length ? .5 : .56, torch = spotA + (shut.length ? SIDE / 2 : SIDE) * (some() < .5 ? -1 : 1);
  parts.push([rod(1, .84, .9, 6), '#4a463e', 0, -.485, 0]); flags(p, some, tone);
  for (let d = 0; d < 6; d++) { const a = d * SIDE; if (r.doors.includes(d)) arch(p, parts, list, a, some); else wall(p, a, some); }
  for (const a of corners) pillar(parts, a, some, kind === 'vault');
  if (kind === 'vault') corners.forEach(a => rib(parts, a, some, true)); else if (some() < .45) { const i = Math.floor(some() * 6); rib(parts, corners[i], some); if (some() < .6) rib(parts, corners[(i + 1) % 6], some); }
  else if (some() < .5) { const a = pick(some, corners), l = 1.1 + some() * .4; parts.push([rod(.045, .055, l, 6).translate(0, -l / 2, 0).rotateZ(-1.42), DARK, Math.cos(a) * .95, 1.33, Math.sin(a) * .95, -a + .25]); }
  growth(parts, some, r, solidSides.length ? solidSides : corners, kind === 'moss');
  // the thing itself, against a wall
  const f = furnish(kind, r, some, spotA); if (f.S.length) list.push(stand(f.S, spotA, far)); if (f.extra) list.push(f.extra.applyMatrix4(new T.Matrix4().makeRotationY(-spotA).multiply(new T.Matrix4().makeTranslation(far, 0, 0)))); if (f.G.length) shine.push(shaded(f.G).applyMatrix4(new T.Matrix4().makeRotationY(-spotA).multiply(new T.Matrix4().makeTranslation(far, 0, 0))));
  if (kind === 'vault') S.push(...PLINTH);
  if (kind === 'moss') for (const [x, z] of strew(5, some, .3, .62)) S.push([mound(.05 + some() * .07, .6, 6), pick(some, MOSS), x, 0, z]);
  if (kind === 'pearls') { const n = (r.n ?? 2) + 1, spots = [[Math.cos(spotA) * .52, Math.sin(spotA) * .52], ...strew(n - 1, some, .42, .58)]; spots.forEach(([x, z], i) => { const a = Math.atan2(z, x), size = i ? 1 : 1.7; shell(S, x, 0, z, -a - Math.PI / 2, size); if (!r.used) P.push([.042 * size, x - Math.cos(a) * .06 * size, .06 * size, z - Math.sin(a) * .06 * size]); }); if (!r.used) for (const [x, z] of strew(n * 2, some, .3, .62)) P.push([.024, x, .022, z]); }
  const g = new T.Group(), dir = [Math.cos(torch), Math.sin(torch)];
  if (kind !== 'landing') {
    const x = .715, y = .8; S.push([rod(.016, .024, .26, 6), DARK, dir[0] * x, y - .16, dir[1] * x, -torch, 0, .18], [rod(.045, .03, .05, 7), IRON, dir[0] * (x - .02), y - .05, dir[1] * (x - .02)], [box(.1, .02, .03), IRON, dir[0] * (x + .05), y - .19, dir[1] * (x + .05), -torch]);
    G.push([new T.ConeGeometry(.046, .17, 6), '#ff9a35', dir[0] * (x - .025), y + .05, dir[1] * (x - .025)], [new T.ConeGeometry(.034, .1, 5), '#ffe9a0', dir[0] * (x - .05), y + .02, dir[1] * (x - .05)]);
    g.userData.flame = [dir[0] * .66, y + .04, dir[1] * .66];
  }
  if (kind === 'chest') { // the lid turns on its own hinge, so the chest is laid out as in ruin3d.js: its front is +z. It stands off the wall so the lid can open
    const hold = new T.Group(), k = 1.06; hold.position.set(Math.cos(spotA) * .4, .03, Math.sin(spotA) * .4); hold.rotation.y = Math.atan2(-Math.cos(spotA), -Math.sin(spotA)); hold.scale.setScalar(k); hold.updateMatrix();
    const band = x => [box(.045, .205, .292), GOLD, x, .1, 0], half = r2 => new T.CylinderGeometry(r2, r2, 1, 7, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
    list.push(join([[box(.42, .2, .025), '#a8683a', 0, .1, .1275], [box(.42, .2, .025), '#8a5434', 0, .1, -.1275], [box(.025, .2, .24), '#9c5f35', -.1975, .1], [box(.025, .2, .24), '#9c5f35', .1975, .1], [box(.38, .02, .24), '#24140c', 0, .02], [box(.425, .012, .27), DARK, 0, .07, .008], ...[-.15, .15].flatMap(x => [[box(.045, .204, .012), GOLD, x, .1, .144], [box(.045, .014, .03), GOLD, x, .197, .13]]), [box(.09, .09, .02), GOLD, 0, .15, .147], [box(.02, .04, .006), '#24140c', 0, .145, .159]]).applyMatrix4(hold.matrix));
    const lid = new T.Mesh(join([[half(.15).scale(.44, .62, 1), '#b87443', 0, .012, .15], [box(.44, .02, .3), '#3a2114', 0, .008, .15], ...[-.15, .15].map(x => [half(.157).scale(.05, .64, 1), GOLD, x, .012, .15]), [box(.07, .07, .02), GOLD, 0, .01, .305]]), solid);
    lid.castShadow = lid.receiveShadow = true; lid.position.set(0, .2, -.15); lid.rotation.x = r.used ? -1.9 : 0; lid.name = 'lid'; hold.add(lid); g.add(hold);
  }
  list.push(p.done(), join(parts)); if (S.length) list.push(join(S));
  const m = new T.Mesh(weld(list), solid); m.castShadow = m.receiveShadow = true; g.add(m);
  if (G.length) shine.push(shaded(G, .45)); if (P.length) shine.push(pearls(P)); if (shine.length) g.add(new T.Mesh(weld(shine), glow));
  if (kind && !['plain', 'empty', 'hall'].includes(kind)) g.userData.focus = kind === 'vault' ? [0, .5, 0] : [Math.cos(spotA) * .5, kind === 'chimes' ? .75 : kind === 'peddler' ? .55 : .25, Math.sin(spotA) * .5];
  return g;
}

/** A room nobody has opened yet, seen through a doorway: broken pillars in the water, and whatever it holds standing in the middle. */
export function insideGlimpse(kind, seed) {
  const some = chance('peek' + seed), base = new T.Color(FLOOR[kind] ?? '#b3a692').multiplyScalar(kind === 'dark' ? .3 : .5), parts = [[rod(.94, .94, .05, 6), hex(base), 0, -.03, 0]], list = [];
  for (let i = 0; i < 6; i++) { const a = (i + .5) * SIDE, h = .3 + some() * .75; parts.push([rod(.1, .13, h, 7), shade(pick(some, STONE), -.1), Math.cos(a) * .86, h / 2 - .03, Math.sin(a) * .86, some() * 6, 0, (some() - .5) * .16]); }
  if (kind === 'vault') parts.push(...PLINTH); // the relic over it is drawn by ruin3d.js, opened or not
  else if (kind === 'pearls') { for (const [x, z, s] of [[0, 0, 2.2], [.34, .2, 1.4], [-.3, .28, 1.4], [.02, -.4, 1.4]]) { shell(parts, x, 0, z, some() * 6, s); parts.push([ball(.05 * s, 8), '#ffffff', x, .1 * s, z]); } }
  else if (kind === 'chest') parts.push([box(.5, .24, .34), '#c07a46', 0, .12], [rod(.17, .17, .5, 10).rotateZ(Math.PI / 2).scale(1, .7, 1), '#d08a50', 0, .25], ...[-.17, .17].flatMap(x => [[box(.06, .25, .36), GOLD, x, .12], [rod(.18, .18, .06, 10).rotateZ(Math.PI / 2).scale(1, .72, 1), GOLD, x, .25]]), ...[-1, 1].map(s => [box(.1, .1, .03), GOLD, 0, .22, s * .175]));
  const f = ['vault', 'pearls', 'chest'].includes(kind) ? { S: [], G: [] } : furnish(kind, { n: 2 }, some, 0), turn = pick(some, [0, 1, 2, 3, 4, 5]) * SIDE;
  list.push(join(parts)); if (f.S.length + f.G.length) list.push(stand([...f.S, ...f.G], turn)); if (f.extra) list.push(f.extra.rotateY(-turn)); return new T.Mesh(weld(list), murk);
}
