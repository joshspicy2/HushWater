// The first-person view's controls: the switch, the two turn buttons, the badges on your own doorways and the small map.
// Everything here is drawn from the player's own view, so it can show nothing the other views don't.
import { parse, HOME, flooded, dist } from './src/engine.js';
import { hex, gem, listener, thief, COLORS } from './art.js';

const TAU = Math.PI * 2, $ = id => document.getElementById(id);
const spot = k => { const [q, r] = parse(k); return [100 * Math.sqrt(3) * (q + r / 2), 150 * r]; };
/** How far to turn from one angle to another, the short way: positive is to the right. */
export const swing = (to, from) => { const x = (((to - from) % TAU) + TAU) % TAU; return x > Math.PI ? x - TAU : x; };
const hand = a => a > 0 || a < -3.1 ? 1 : 0; // which turn button: 1 is right, and so is straight behind
const put = (e, x, y) => { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; };

// ---- the small map. A room is 100 units from centre to corner, and the map shows a little over two rooms each way.
const EDGE = 440, RIM = EDGE - 62;
const FLOOR = { landing: '#f6ead6', vault: '#ffd9ef', spring: '#cfeee8', moss: '#cfdba8', chimes: '#ecd3a0', peddler: '#f0c5a6' };
const MARK = {
  pearls: '<circle r="24" fill="#fff" stroke="#6d5f66" stroke-width="9"/>',
  chest: '<path d="M-34-24H34V28H-34Z" fill="#a8683a" stroke="#3d2718" stroke-width="10"/><path d="M-34-2H34" stroke="#3d2718" stroke-width="8"/>',
  spring: '<circle r="28" fill="#4fb6b4" stroke="#1f6a6d" stroke-width="10"/>',
  chimes: '<path d="M-26-28V20M0-28V32M26-28V14" stroke="#94661a" stroke-width="15" stroke-linecap="round"/>',
  moss: '<circle cx="-13" cy="8" r="22" fill="#5f8433"/><circle cx="16" cy="-6" r="24" fill="#6b8f3c"/>',
  peddler: '<path d="M-38 24L0-34L38 24Z" fill="#c8452f" stroke="#5b1d14" stroke-width="9" stroke-linejoin="round"/>',
  landing: '<path d="M-6 36V-42L38 14H-6" fill="#fff" stroke="#40240f" stroke-width="11" stroke-linejoin="round"/>',
};
const upright = (x, y, art, size = 1) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${size})"><g class="up">${art}</g></g>`;

/** The turning part of the map, with your room in the middle. doors: how the room you are placing faces now. */
export function mapArt(v, doors) {
  const p = v.players[v.me], [cx, cy] = spot(p.at), rel = k => { const [x, y] = spot(k); return [x - cx, y - cy]; }, near = (x, y) => Math.hypot(x, y) < EDGE + 100;
  const all = { ...v.rooms }; if (v.pending) all[v.pending.at] = { ...v.pending, doors: doors ?? v.pending.options[0] };
  let dim = '', floor = '', art = '';
  for (const k in v.glimpse) {
    const [x, y] = rel(k); if (all[k] || !near(x, y)) continue;
    dim += `<polygon transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" points="${hex(90)}" fill="${flooded(v, k) ? '#125f70' : '#173c44'}" stroke="#2f6b75" stroke-width="7"/>`;
    if (MARK[v.glimpse[k]] && !v.relics[k]) dim += `<g opacity=".6">${upright(x, y, MARK[v.glimpse[k]], .9)}</g>`;
  }
  for (const [k, r] of Object.entries(all)) {
    const [x, y] = rel(k); if (!near(x, y)) continue; const fill = FLOOR[r.kind] ?? '#e2d3bd', wet = flooded(v, k);
    const ways = r.doors.map(d => `M0 0L${(88 * Math.cos(d * TAU / 6)).toFixed(1)} ${(88 * Math.sin(d * TAU / 6)).toFixed(1)}`).join('');
    floor += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><polygon points="${hex(96)}" fill="#4a4146" stroke="${k === v.pending?.at ? '#ff7fc4' : '#1d191c'}" stroke-width="9"/><path d="${ways}" stroke="${fill}" stroke-width="44"/><circle r="56" fill="${fill}"/>${wet ? `<polygon points="${hex(96)}" fill="#1689a0" opacity=".66"/>` : ''}${r.trap === undefined ? '' : `<circle r="66" fill="none" stroke="${COLORS[r.trap]}" stroke-width="13" stroke-dasharray="15 11"/>`}</g>`;
    if (MARK[r.kind] && !r.used && k !== p.at) art += upright(x, y, MARK[r.kind]);
  }
  // What matters most stays on the rim when it is further off than the map reaches.
  const pin = (k, body, size, far = size * .8, dx = 0, dy = 0) => { let [x, y] = rel(k); const away = Math.hypot(x, y), out = away > RIM; if (out) { x *= RIM / away; y *= RIM / away; } art += upright(x + (out ? 0 : dx), y + (out ? 0 : dy), body, out ? far : size); };
  for (const r of Object.values(v.relics)) pin(r.at, gem(), 1.75, 1.35);
  if (dist(HOME, p.at) > 1) { const [x, y] = rel(HOME); if (Math.hypot(x, y) > RIM) pin(HOME, `<circle r="50" fill="#08262c" stroke="#f6ead6" stroke-width="9"/><g transform="scale(.75)">${MARK.landing}</g>`, 1); }
  const others = v.players.filter(t => t.status === 'in' && t.seat !== v.me);
  for (const t of others) { const mates = others.filter(o => o.at === t.at), i = mates.indexOf(t), n = mates.length; pin(t.at, `<g transform="translate(${(i - (n - 1) / 2) * 38 + (t.at === p.at ? 62 : 0)} 0)">${thief(COLORS[t.seat])}</g>`, 1.7, 1.45); }
  if (v.listener) pin(v.listener, listener(), 1.45, 1.15, 0, v.listener === p.at ? -70 : 0);
  return dim + floor + art;
}

/**
 * Runs the first-person view. deep: gives the 3D ruin, or null. onSwitch(inside): the player changed views.
 * start: whether it was on last time. It says nothing to the rules: badges are the same buttons as in the view from above.
 */
export function createInside({ deep, start = false, onSwitch }) {
  const view = $('view'), box = $('inner'), left = $('turnleft'), right = $('turnright'), map = $('map'), ruin = $('ruin');
  map.innerHTML = `<svg viewBox="${-EDGE} ${-EDGE} ${2 * EDGE} ${2 * EDGE}" aria-hidden="true"><g class="spin"></g><path d="M0-52L40 44L0 22L-40 44Z" stroke="#16201f" stroke-width="13" stroke-linejoin="round"/></svg>`;
  const spin = map.querySelector('.spin'), me = map.querySelector('svg>path');
  let on = !!start, able = false, drawn = '', shownAt = null, room = null;
  const can = () => { const d = deep(); return !!d && 'inside' in d; };
  const flip = to => { on = to; onSwitch(on); };
  view.onclick = () => flip(!on); map.onclick = () => flip(false);
  left.onclick = () => deep()?.turn(-1); right.onclick = () => deep()?.turn(1);

  const self = {
    /** True while you are really looking through your thief's eyes. */
    get on() { return on && able; },
    /** Before the ruin is drawn. Pass null for v on the flat map. */
    draw(v, doors) {
      able = !!v && can() && v.players[v.me].status === 'in'; const now = self.on;
      view.hidden = !able; view.textContent = now ? 'From above' : 'First person'; box.hidden = !now; ruin.classList.toggle('inside', now); $('zoom').hidden = now;
      if (can() && deep().inside !== now) deep().inside = now;
      if (!now) return; room = v.players[v.me].at; me.setAttribute('fill', COLORS[v.me]);
      const art = mapArt(v, doors); if (art !== drawn) { drawn = art; spin.innerHTML = art; shownAt = null; }
    },
    /** After every picture, instead of the usual places for badges and signs. False when looking from above. */
    place(tags, signs, low) {
      if (!self.on) return false; const d = deep(), { W, H } = d.size, face = d.facing;
      if (shownAt === null || Math.abs(swing(face, shownAt)) > .004) { shownAt = face; const deg = -90 - face * 180 / Math.PI; spin.setAttribute('transform', `rotate(${deg.toFixed(1)})`); spin.style.setProperty('--up', `${(-deg).toFixed(1)}deg`); }
      const arrow = { y: left.offsetTop + left.offsetHeight / 2, in: left.offsetLeft + left.offsetWidth }, m = { x: map.offsetLeft, y: map.offsetTop, low: map.offsetTop + map.offsetHeight }, talk = $('talk'), chat = { x: talk.offsetLeft + talk.offsetWidth, y: talk.offsetTop, low: talk.offsetTop + talk.offsetHeight };
      const missed = [0, 0], set = [];
      // Signs for what is out of sight stand beside the turn button that brings it round, the most important nearest the edge.
      const [cx, cy] = spot(room), used = [0, 0], row = [arrow.in, arrow.in], words = $('low'), deed = $('deed');
      const clear = arrow.y + 24 < words.offsetTop ? W : W / 2 - Math.max($('news').offsetWidth, deed.offsetParent ? deed.offsetWidth : 0) / 2; // on a short screen the news comes first: the map's rim still shows the way
      for (const e of signs) {
        const s = d.place(e.dataset.at, .5), [x, y] = spot(e.dataset.at), a = swing(Math.atan2(y - cy, x - cx), face), side = hand(a);
        e.hidden = e.dataset.at === room || (!s.behind && s.x > 0 && s.x < W) || used[side] > (W < 500 && e.className === 'gem' ? 0 : 1) || arrow.in + 54 + 46 * used[side] > clear; if (e.hidden) continue;
        const off = arrow.in + 30 + 46 * used[side]++; put(e, side ? W - off : off, arrow.y); row[side] = off + 24; e.firstChild.style.transform = side ? '' : 'rotate(180deg)';
      }
      for (const e of tags) {
        const way = +e.dataset.dir, s = d.doorway(way, .55), half = e.offsetWidth / 2 || 30; e.hidden = s.behind || s.x < 14 || s.x > W - 14;
        if (e.hidden) { missed[hand(swing(way * TAU / 6, face))]++; continue; }
        let x = Math.max(half + 6, Math.min(W - half - 6, s.x)), y = Math.max(78, Math.min(H - low - 6, s.y));
        if (chat.low && y > chat.y - 24 && y < chat.low + 24 && x < chat.x + half + 6) x = chat.x + half + 6;
        if (Math.abs(y - arrow.y) < 47 && (x < row[0] + half + 4 || x > W - row[1] - half - 4)) y = arrow.y - 47; // step out from behind the turn buttons, the signs, the map and Chat
        if (y > m.y - 24 && y < m.low + 24 && x > m.x - half - 6) x = m.x - half - 6;
        if (set.some(([a, b, h]) => Math.abs(a - x) < h + half && Math.abs(b - y) < 34)) y += y > 130 ? -36 : 36; // two that would touch, while turning
        set.push([x, y, half]); put(e, x, y);
      }
      [left, right].forEach((b, i) => { const n = missed[i], c = b.lastElementChild; if (c.textContent !== (n ? `${n}` : '')) { c.textContent = n || ''; b.setAttribute('aria-label', `Turn ${i ? 'right' : 'left'}${n ? `, ${n} more way${n === 1 ? '' : 's'} to go` : ''}`); } });
      return true;
    },
  };
  return self;
}
