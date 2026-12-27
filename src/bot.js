// Bots see only what a person in that seat sees (viewFor), and use the same actions.
import { CARDS, CONDITIONS } from './cards.js';
import { CATCH, DIRS, DROWN, HAND, HOME, MAX_AIR, RACE, WATER_EVERY, WATER_WARNING, dist, key, met, passage, price, ring, step, canTake, waterIn, flooded, trapBlock, sizeOf, carried, MAX_RELICS, AFLOAT } from './engine.js';

// How a bot likes to play. loot: how much it values chests. roam: how gladly it opens new rooms.
// hurry: what a step is worth to it. fear: how much it minds noise. deep: how much it prefers a richer relic. shop: how freely it buys.
export const STYLES = {
  rusher: { loot: 0.9, roam: 0.2, hurry: 0.95, fear: 0.3, deep: 0.9, shop: 0.95 },
  looter: { loot: 1.2, roam: 0.4, hurry: 0.9, fear: 0.7, deep: 1.2, shop: 1 },
  quiet: { loot: 1, roam: 0.4, hurry: 0.85, fear: 1, deep: 1, shop: 1 },
};
const NAMES = Object.keys(STYLES);

// ---- the map as numbers, so routes are cheap to work out
const MAPS = {};
function mapOf(R) {
  if (MAPS[R]) return MAPS[R];
  const CELLS = []; for (let q = -R; q <= R; q++) for (let r = -R; r <= R; r++) if (ring(key(q, r)) <= R) CELLS.push(key(q, r));
  const AT = new Map(CELLS.map((k, i) => [k, i]));
  return MAPS[R] = { CELLS, AT, NEXT: CELLS.map(k => DIRS.map((_, d) => AT.get(step(k, d)) ?? -1)) };
}

/** Cheapest cost between one room and every other. Unopened rooms are guessed at. back: costs to reach it, not to leave it. */
function field(s, from, { slip = 0, back = false, fear = 1, lure = 0 } = {}) {
  const { CELLS, AT, NEXT } = mapOf(sizeOf(s)), N = CELLS.length, best = new Float64Array(N).fill(1e9), done = new Uint8Array(N), first = new Int8Array(N).fill(-1);
  const mask = CELLS.map(k => { const r = s.rooms[k]; return r ? r.doors.reduce((m, d) => m | 1 << d, 0) : -1; });
  const extra = CELLS.map(k => ((s.rooms[k]?.kind ?? s.glimpse?.[k]) === 'chimes' && !flooded(s, k) ? 0.8 * fear : 0) + ((s.rooms[k]?.trap ?? s.me) !== s.me ? 1.2 * fear : 0) + (s.listener === k ? 1.5 * fear : 0));
  const noise = 0.3 * fear, wall = slip ? 0 : 1 + 2 * noise;
  const cost = (a, d, b) => {
    const A = mask[a], B = mask[b], shut = (A >= 0 && !(A >> d & 1)) || (B >= 0 && !(B >> (d + 3) % 6 & 1));
    return 1 + (shut ? wall : A < 0 ? 0.3 * wall : 0) + (B < 0 ? noise - Math.min(noise, lure) : 0) + extra[b];
  };
  best[AT.get(from)] = 0;
  for (;;) {
    let a = -1, low = 1e9; for (let i = 0; i < N; i++) if (!done[i] && best[i] < low) { low = best[i]; a = i; }
    if (a < 0) return { cost: k => best[AT.get(k)], dir: k => first[AT.get(k)] };
    done[a] = 1;
    for (let d = 0; d < 6; d++) {
      const b = NEXT[a][d]; if (b < 0 || done[b]) continue;
      const c = low + (back ? cost(b, (d + 3) % 6, a) : cost(a, d, b));
      if (c < best[b]) { best[b] = c; first[b] = first[a] < 0 ? d : first[a]; }
    }
  }
}
/** Cheapest route from one room to a goal. Returns { cost, dir }. */
export function route(s, from, goal, slip = 0) {
  if (from === goal) return { cost: 0, dir: undefined };
  const f = field(s, from, { slip }); return { cost: f.cost(goal), dir: f.dir(goal) };
}

// ---- judging the race
const total = (c, w) => (c[w] ?? 0) + CONDITIONS.reduce((t, k) => t + (c[k]?.[w] ?? 0) * (k === 'haul' || k === 'deep' ? 0.5 : 0.35), 0);
/** Steps this thief can expect each turn. */
function pace(p) {
  const all = [...p.deckList, ...p.hand, ...p.discard, ...p.played];
  let steps = 0, slots = 0;
  for (const id of all) { const c = CARDS[id]; steps += c.once ? 0 : total(c, 'step'); slots += 1 - (c.once ? 0 : Math.min(1.5, total(c, 'draw'))); }
  return Math.max(1.5, steps / Math.max(HAND, slots) * HAND + p.stays.reduce((t, id) => t + total(CARDS[id], 'step'), 0));
}
/** Rounds from now until a ring floods, allowing for a rival who is about to escape. */
function floods(s, r) {
  if (r >= s.water) return 0;
  const steps = s.water - 1 - r, plain = waterIn(s) + steps * WATER_EVERY;
  if (s.out) return plain;
  let soon = 99; for (const o of s.players) if (o.seat !== s.me && o.relic && o.status === 'in') soon = Math.min(soon, Math.ceil(ring(o.at) * 1.3 / 3) + 1);
  return Math.min(plain, soon + WATER_WARNING + steps * WATER_EVERY);
}
/** Air lost to the water on the way home, if you start back after spending `spend` more steps. */
function drownOnWay(s, p, far, spend, home, speed) {
  let lost = 0, left = spend + home - p.steps;
  for (let t = 0; left > 0 && t < 20; t++, left -= speed) if (floods(s, Math.min(far, Math.ceil(left / 1.5))) <= t) lost += DROWN;
  return lost;
}

function plan(s, p, st) {
  const speed = pace(p), dread = st.fear * (p.air <= 3 ? 1.8 : 1), lure = p.relic ? 0 : st.roam, here = field(s, p.at, { slip: p.slip, fear: dread, lure }), home = field(s, HOME, { back: true, fear: dread });
  const spare = p.air - 1 - (p.noise > 3 ? CATCH : 0);
  const margin = (k, spend) => spare - drownOnWay(s, p, ring(k), spend, home.cost(k), speed);
  const safe = (k, spend) => margin(k, spend) >= 0;
  let goal = HOME, best = -1e9;
  if (!p.relic) for (const r of Object.values(s.relics)) {
    const there = here.cost(r.at), back = home.cost(r.at), need = there / speed, m = margin(r.at, there);
    // Without a relic there is no way out at all, so a poor chance still beats none.
    const chance = m >= 2 ? 1 : m >= 0 ? 0.8 : m >= -2 ? 0.4 : m >= -4 ? 0.12 : 0.03;
    let v = (r.value * st.deep + RACE[s.out] + p.pearls / 2) * chance - (there + back) * st.hurry * chance;
    for (const o of s.players) if (o.seat !== s.me && o.status === 'in' && !o.relic && dist(o.at, r.at) * 1.5 / 3 < need) v -= 3 * chance;
    if (v > best) { best = v; goal = r.at; }
  }
  else if (carried(p) < MAX_RELICS) { // is another one worth the time, the noise and the risk?
    const others = s.players.filter(o => o.seat !== s.me && o.status === 'in');
    const exit = steps => RACE[Math.min(3, s.out + others.filter(o => ring(o.at) * 1.4 / 3 + (o.relic ? 0 : 5) < steps / speed).length)] ?? 0;
    best = p.relic.value + exit(home.cost(p.at));
    for (const r of Object.values(s.relics)) {
      const there = here.cost(r.at), back = home.cost(r.at), m = margin(r.at, there) - (carried(p) - 1), chance = m >= 3 ? 0.97 : m >= 1 ? 0.85 : m >= 0 ? 0.6 : 0.1;
      const v = (p.relic.value + r.value * st.deep + exit(there + back)) * chance - (there + back - home.cost(p.at)) * 0.3 * st.hurry - 1.5 * st.fear;
      if (v > best) { best = v; goal = r.at; }
    }
  }
  const to = field(s, goal, { back: true, fear: dread, lure }), direct = here.cost(goal);
  // What each extra step costs: places in the race while carrying a relic, otherwise just time.
  const ahead = RACE[s.out] - (RACE[s.out + 1] ?? 0), rivals = s.players.filter(o => o.seat !== s.me && o.status === 'in');
  const chased = rivals.some(o => o.relic && dist(o.at, HOME) <= dist(p.at, HOME) + 3);
  const tick = st.hurry * (p.relic ? (rivals.length ? (chased ? ahead / 5 : ahead / 9) : 0.1) : 0.65) + 0.12;
  let stop = null, gain = 0;
  const known = { ...s.rooms }; for (const k in s.glimpse) known[k] = { kind: s.glimpse[k], n: ring(k) >= 3 ? 3 : 2 };
  for (const [k, room] of Object.entries(known)) {
    if (k === goal || (room.used && room.kind !== 'spring')) continue;
    let v = room.kind === 'pearls' ? room.n : room.kind === 'chest' ? 2.1 + (ring(k) >= 3 ? 1 : 0) + (flooded(s, k) ? AFLOAT + 1 : 0) : 0;
    v *= st.loot;
    if (room.kind === 'spring' && !p.springs.includes(k) && p.air < MAX_AIR) v = (MAX_AIR - p.air) * 0.45;
    if (room.kind === 'peddler' && k !== p.at && p.pearls >= 3 && !p.relic) v = 1.2 * st.shop;
    if (!v) continue;
    const there = here.cost(k), detour = there + to.cost(k) - direct;
    v -= detour * tick;
    if (v > gain && safe(k, there + 1)) { gain = v; stop = k; }
  }
  return { goal, stop, home, speed, tick, dread, way: stop ? field(s, stop, { back: true, fear: dread }) : to, safe };
}

// ---- cards
const POINTS = { step: 1, pearl: 1, hush: 0.4, air: 0.8, draw: 0.95, noise: -0.45, shove: 0.25, rivals: 0.6, toss: 0.5, scrap: 0.7, next: 2.2, slip: 0.7, swim: 0.4, calm: 0.2 };
const CHANCE = { deep: 0.6, hurt: 0.25, haul: 0.35, loud: 0.35, trail: 0.3, mates: 0.2 };
const say = (f, st) => Object.entries(POINTS).reduce((t, [k, v]) => t + (f[k] ?? 0) * v * (k === 'hush' || k === 'noise' ? st.fear : k === 'step' ? st.hurry : 1), 0);
/** Points a card gives each time it is played. */
const worth = (c, st) => say(c, st) + CONDITIONS.reduce((t, k) => t + (c[k] ? say(c[k], st) * CHANCE[k] : 0), 0);
/** Points a grab or a dare is worth at this moment. */
function atOnce(s, p, c, st, pl) {
  const goes = pl.way.cost(p.at) > p.steps ? 1 : 0; // steps are no use to a thief who has arrived
  const jumpy = [...p.hand, ...p.discard].filter(id => id === 'jitters').length;
  return Math.min(c.step ?? 0, pl.way.cost(p.at)) * goes * (0.55 + pl.tick * 0.6) + (c.pearl ?? 0) + Math.min(MAX_AIR - p.air, c.air ?? 0) * (p.air <= 3 ? 2.2 : 0.8)
    + Math.min(p.noise + 1, c.hush ?? 0) * 0.45 * pl.dread + (c.draw ?? 0) * 0.9 + (c.rivals ?? 0) * 0.5 + (c.scrap ?? 0) * 0.6 * (pl.left > 3 ? 1 : 0) + (c.shove ? 0.4 * pl.dread : 0) + (c.calm ? jumpy : 0);
}
/** Points gained by buying a card with `left` rounds to go. */
function profit(p, id, cost, left, st) {
  const c = CARDS[id], size = Math.max(HAND, p.deckSize + p.handSize + p.discard.length + p.played.length + 1);
  const turns = Math.max(0, left - size / HAND / 2), uses = c.stay ? Math.max(0, turns - 0.5) : c.once ? Math.min(1, turns * HAND / size) : turns * HAND / size;
  const mates = c.crew ? [...p.deckList, ...p.hand, ...p.discard, ...p.played].filter(x => CARDS[x].crew).length : 0;
  return uses * (worth(c, st) + Math.min(0.5, mates * 0.15) * say(c.mates ?? {}, st) - (c.stay ? 0 : 0.75)) + (c.once ? (1 - uses) * c.glory : c.glory) - cost / st.shop;
}

/** The bot's next action. Its style comes from where it sits and where the relics lie, unless one is given. */
export function botAct(s, style) {
  const p = s.players[s.me], st = STYLES[style] ?? STYLES[NAMES[(s.me + s.players.length) % NAMES.length]];
  if (s.pending) {
    // Face the room so that the way on, and the way home, are both short.
    const { at, options } = s.pending, goal = plan(s, p, st).goal; let bi = 0, bs = 1e9;
    options.forEach((doors, i) => {
      const t = { ...s, rooms: { ...s.rooms, [at]: { doors, kind: s.pending.kind } } };
      const v = (goal === at ? 0 : route(t, at, goal).cost) + route(t, at, HOME).cost * 0.5 - doors.length * 0.01;
      if (v < bs) { bs = v; bi = i; }
    });
    return { type: 'turn', option: bi };
  }
  if (p.at === HOME && p.relic && plan(s, p, st).goal === HOME && !p.hand.some(id => (CARDS[id].pearl ?? 0) + (CARDS[id].haul?.pearl ?? 0) > 0)) return shopLast(s, p) ?? { type: 'leave' };
  if (s.relics[p.at] && (!p.relic || (carried(p) < MAX_RELICS && plan(s, p, st).goal === p.at))) return { type: 'take' };

  const dare = s.row.findIndex(id => CARDS[id].dare && canTake(s, p, id));
  if (dare >= 0) return { type: 'buy', i: dare };

  const cards = p.hand.map((id, i) => ({ i, c: CARDS[id] })).filter(({ c }) => useful(s, p, c));
  // First whatever helps you move. Hushing, throwing noise and unmet conditions can wait until you have moved.
  const waits = c => !c.crew && (CONDITIONS.some(k => c[k] && !met(s, p, k)) || (!c.step && !c.draw && !c.pearl && !c.noise && !c.slip && !c.next));
  const mateBonus = c => c.crew && !p.crew ? say(c.mates, st) : 0; // the crew card that gains most goes second
  const pick = list => list.sort((a, b) => p.next ? worth(b.c, st) - worth(a.c, st) : rank(a.c) - rank(b.c) || mateBonus(a.c) - mateBonus(b.c) || worth(b.c, st) - worth(a.c, st))[0];
  const now = pick(cards.filter(({ c }) => !waits(c)));
  if (now) return { type: 'play', i: now.i };

  const pl = plan(s, p, st), room = s.rooms[p.at];
  if (room.kind === 'chest' && !room.used && flooded(s, p.at)) return { type: 'open' };
  if (room.kind === 'chest' && !room.used && p.steps > 0 && (2.5 + (ring(p.at) >= 3 ? 1 : 0)) * st.loot > pl.tick + 0.4 * pl.dread && pl.safe(p.at, 1)) return { type: 'open' };
  if (p.steps > 0) {
    const now = pl.way.cost(p.at); let dir = -1, low = now - 0.4;
    for (let d = 0; d < 6; d++) {
      const x = passage(s, p.at, d, p.slip); if (!x || x.cost > p.steps) continue;
      const v = pl.way.cost(x.to) + (x.cost + x.noise * 0.3 * pl.dread) * 0.15;
      if (v < low && (p.air > CATCH || p.noise + x.noise < 5 || pl.goal === HOME)) { low = v; dir = d; }
    }
    if (dir >= 0) return { type: 'move', dir };
  }
  const late = pick(cards); if (late) return { type: 'play', i: late.i };

  if (!trapBlock(s, p) && ambush(s, p)) return { type: 'trap' };

  const trip = pl.goal === HOME ? pl.home.cost(p.at) : field(s, p.at).cost(pl.goal) + pl.home.cost(pl.goal), left = pl.left = trip / pl.speed + (p.relic ? 0 : 1);
  let buy = -1, top = 0;
  s.row.forEach((id, i) => { const cost = price(s, p, id), v = !canTake(s, p, id) ? 0 : CARDS[id].grab ? atOnce(s, p, CARDS[id], st, pl) - cost / st.shop : profit(p, id, cost, left, st); if (v > top) { top = v; buy = i; } });
  if (buy >= 0) return { type: 'buy', i: buy };
  return shopLast(s, p, pl) ?? { type: 'end' };
}
/** Pearls that are about to be lost, or a card worth more than it costs, are better spent. */
function shopLast(s, p, pl) {
  const dying = pl && ring(p.at) >= s.water && p.air <= DROWN && !p.swim;
  let buy = -1, top = 0;
  s.row.forEach((id, i) => { if (CARDS[id].grab || CARDS[id].dare) return; const cost = price(s, p, id), v = CARDS[id].glory - cost * (dying ? 0.5 : 1); if (cost <= p.pearls && v > top) { top = v; buy = i; } });
  return buy >= 0 ? { type: 'buy', i: buy } : null;
}
/** A spare step is worth a rattle where a rival is likely to walk: near the way out, or beside a relic they want. */
function ambush(s, p) {
  const r = ring(p.at), others = s.players.filter(o => o.seat !== s.me && o.status === 'in' && o.at !== p.at);
  return others.some(o => (r <= 2 && ring(o.at) > r && dist(o.at, p.at) + r <= ring(o.at) + 1)
    || (!o.relic && Object.values(s.relics).some(x => dist(x.at, p.at) <= 1 && dist(o.at, x.at) >= dist(o.at, p.at))));
}
function useful(s, p, c) {
  if (c.id === 'jitters') return true; // it goes off anyway, so let it out before hushing
  if (c.noise && p.noise + c.noise - p.quiet > 5 && p.air <= CATCH) return false;
  if (c.once && c.air) return p.air <= MAX_AIR - 2; // wait until most of the air would count
  return true;
}
const rank = c => c.next ? 0 : c.draw ? 1 : c.loud ? 2 : c.noise ? 3 : c.toss ? 5 : c.hush ? 6 : 4;
