// The building blocks every 3D model is made from: simple shapes joined into one mesh, two shared materials, and what stands in each kind of room.
import * as T from './three-module.js';

/** A small random stream that is always the same for the same seed. */
export const chance = seed => { let h = 7; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 0x5bd1e995) ^ h >>> 13; return () => { h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; }; };

// ---- shapes. A model is a list of [geometry, colour, x, y, z, turn y, turn x, turn z] joined into one mesh.
export const box = (w, h, d) => new T.BoxGeometry(w, h, d), ball = (r, n = 8) => new T.SphereGeometry(r, n, Math.max(4, n - 2)), rod = (a, b, h, n = 7) => new T.CylinderGeometry(a, b, h, n);
export function join(parts) {
  const pos = [], nor = [], col = [], m = new T.Matrix4(), e = new T.Euler(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1), c = new T.Color();
  for (const [geo, tint, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo; g.applyMatrix4(m.compose(new T.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), one)); g.computeVertexNormals();
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); c.set(tint);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
    g.dispose(); geo.dispose();
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return g;
}
export const solid = new T.MeshLambertMaterial({ vertexColors: true }), glow = new T.MeshBasicMaterial({ vertexColors: true });
export function mesh(parts, mat = solid, shadow = true) { const m = new T.Mesh(join(parts), mat); m.castShadow = shadow; m.receiveShadow = shadow; return m; }

export const FLOOR = { landing: '#e9d6b4', vault: '#d9a9c4', spring: '#a9cfca', moss: '#a3b07e', chimes: '#d9b878', peddler: '#d8a583' };
export function slab(r0, r1, a0, a1, h) { // one wedge of paving
  const s = new T.Shape(), p = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
  s.moveTo(...p(r0, a0)); s.lineTo(...p(r1, a0)); s.lineTo(...p(r1, a1)); s.lineTo(...p(r0, a1)); s.closePath();
  return new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2);
}
export function props(kind, r, some) {
  const wood = '#8a5434', dark = '#4a2c1a';
  switch (kind) {
    case 'pearls': return r.used ? [] : Array.from({ length: (r.n ?? 2) + 1 }, (_, i) => [ball(.075), i % 2 ? '#fff' : '#f1e3f2', Math.cos(i * 2.2) * .24, .07, Math.sin(i * 2.2) * .22]);
    case 'spring': return [[rod(.3, .34, .16, 12), '#8fa7a5', 0, .08], [rod(.24, .24, .02, 12), '#6fe0e2', 0, .165], [rod(.05, .08, .26, 7), '#b7cac6', 0, .16], [ball(.07), '#d8fffb', 0, .32]];
    case 'chimes': return [[rod(.03, .04, .62), dark, -.32, .31], [rod(.03, .04, .62), dark, .32, .31], [box(.76, .05, .06), wood, 0, .62], ...[-.21, -.07, .07, .21].map((x, i) => [rod(.028, .028, .22 + (i % 3) * .07), '#f0c04a', x, .47 - (i % 3) * .035])];
    case 'moss': return Array.from({ length: 9 }, (_, i) => [ball(.07 + some() * .1, 6), ['#6b8f3c', '#7fa548', '#557531'][i % 3], (some() - .5) * .9, .02, (some() - .5) * .9]);
    case 'peddler': return [...[-.3, .3].flatMap(x => [[rod(.025, .025, .6), dark, x, .3, -.18], [rod(.025, .025, .48), dark, x, .24, .2]]), [box(.66, .06, .22), wood, 0, .26, .16], ...[-2, -1, 0, 1, 2].map(i => [box(.15, .035, .56), i % 2 ? '#fbe6cf' : '#c8452f', i * .15, .56, 0, 0, .25]), [ball(.06), '#6fb7c9', -.15, .34, .16], [box(.1, .1, .1), '#e9c15a', .1, .34, .16, .5]];
    case 'vault': return [[rod(.3, .36, .1, 6), '#a98a9d', 0, .05], [rod(.2, .24, .2, 6), '#c7a9bb', 0, .2], ...[0, 1, 2].map(i => [rod(.05, .07, .5 - i * .1, 6), '#b89bad', Math.cos(i * 2.1 + .5) * .56, .22, Math.sin(i * 2.1 + .5) * .56])];
    case 'landing': return [[box(.62, .07, .3), dark, .36, .05, -.3, .5], [box(.6, .14, .05), wood, .43, .13, -.17, .5], [box(.6, .14, .05), wood, .29, .13, -.43, .5], [rod(.02, .025, .8), dark, .36, .45, -.3], [new T.ConeGeometry(.26, .55, 3, 1), '#fff6e6', .36, .55, -.3, .5]];
    default: return some() < .5 ? [[box(.12, .08, .1), '#a8988a', .3, .04, -.2, some() * 3], [box(.08, .06, .09), '#94867b', .36, .03, -.06, some() * 3]] : [];
  }
}
