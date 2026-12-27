// The only rules of Hushwater. Pure: act(state, seat, action) returns { state } or { error }.
// The browser and the host both use this file. Never write a rule anywhere else.
import { CARDS, STARTERS, MARKET, CONDITIONS } from './cards.js';

export const RADIUS = 5, MAX_AIR = 7, HAND = 5, MAX_QUIET = 3, CATCH = 2, NOISE_CAP = 10;
export const NAMES = ['Lantern', 'Kelp', 'Coral', 'Slate'];
export const DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
export const key = (q, r) => `${q},${r}`;
export const parse = k => k.split(',').map(Number);
const seen = new Map(), at = k => { let c = seen.get(k); if (!c) seen.set(k, c = parse(k)); return c; }; // rooms are looked up constantly
export const ring = k => { const [q, r] = at(k); return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); };
export const step = (k, d) => { const [q, r] = at(k); return key(q + DIRS[d][0], r + DIRS[d][1]); };
export const dist = (a, b) => { const [q, r] = at(a), [s, t] = at(b); return Math.max(Math.abs(q - s), Math.abs(r - t), Math.abs(q + r - s - t)); };
export const HOME = '0,0';

// Room shapes: which of the six sides have doorways, before turning.
// Pearls each seat starts with, by number of thieves. Acting later is worse, so later seats get more.
const PURSE = { 2: [0, 1], 3: [0, 1, 3], 4: [0, 1, 2, 3] };
const SHAPES = [[0, 3], [0, 2], [0, 1, 3], [0, 2, 4], [0, 2, 3], [0, 1, 3, 4], [0, 1, 2, 4], [0, 1, 2, 3, 4]];
// Room contents and how many of each are in the stack (90 rooms besides the Landing).
const ROOMS = { plain: 26, pearls: 20, chest: 14, spring: 8, chimes: 9, moss: 7, peddler: 6 };

// ---- random numbers kept inside the state, so a game can be replayed from its seed
function rnd(s) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (s, n) => Math.floor(rnd(s) * n);
const whole = (n, len) => Number.isInteger(n) && n >= 0 && n < len;
// The state is plain data, so this does what structuredClone does, several times faster.
function copy(x) {
  if (x === null || typeof x !== 'object') return x;
  if (Array.isArray(x)) return x.map(copy);
  const o = {}; for (const k in x) o[k] = copy(x[k]); return o;
}
function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = int(s, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// A season may hand a thief their own starting deck, and small extras for the first turn. Without them nothing changes.
function ownDeck(p) {
  if (p.deck === undefined) return STARTERS.flatMap(c => Array(c.copies).fill(c.id));
  if (!Array.isArray(p.deck) || p.deck.length < HAND || p.deck.length > 30 || !p.deck.every(id => Object.hasOwn(CARDS, id) && !CARDS[id].grab && !CARDS[id].dare && id !== 'jitters')) throw new Error('That is not a deck to start with');
  return [...p.deck];
}
const extra = (p, k) => { const n = p.perks?.[k] ?? 0; if (!Number.isInteger(n) || n < 0 || n > 3) throw new Error('That is not a perk'); return n; };

/** How many rings of rooms this ruin has around the Landing. Later races of a season go deeper. */
export const sizeOf = s => s.size ?? RADIUS;
export function newGame({ players, seed = 1, size = RADIUS, alert = 1 }) {
  if (!Number.isInteger(size) || size < RADIUS || size > 8) throw new Error('That is not a size for a ruin');
  if (players.length < 2 || players.length > 4) throw new Error('Hushwater needs 2 to 4 thieves');
  const s = {
    rng: seed | 0, round: 1, turn: 0, over: false, size, water: size + 1, alert, out: 0,
    rooms: { [HOME]: { doors: [0, 1, 2, 3, 4, 5], kind: 'landing' } },
    relics: {}, listener: null, pending: null, log: [], seq: 0,
    below: {}, deck: [], row: [], players: [],
  };
  const more = (size * (size + 1)) / (RADIUS * (RADIUS + 1)); // enough rooms for a bigger ruin
  const stack = [];
  for (const [kind, k] of Object.entries(ROOMS)) for (let i = 0; i < Math.ceil(k * more); i++) stack.push({ kind, shape: int(s, SHAPES.length) });
  shuffle(s, stack);
  // Every room is already down there in the dark. Lanterns show what kind it is from a little way off.
  for (let q = -size; q <= size; q++) for (let r = -size; r <= size; r++) if (ring(key(q, r)) <= size && key(q, r) !== HOME) s.below[key(q, r)] = stack.pop();
  for (const c of MARKET) for (let i = 0; i < c.copies; i++) s.deck.push(c.id);
  shuffle(s, s.deck);
  s.row = s.deck.splice(0, 5);
  // Relics: one more than there are thieves, spread evenly around the rim so no two sit close.
  const rim = ringPath(size), spin = rnd(s), many = players.length + 1;
  for (let i = 0; i < many; i++) {
    const k = rim[Math.floor(((spin + i / many) % 1) * rim.length)];
    s.relics[k] = { value: RELIC_WORTH.rim[i % 3], at: k };
  }
  // And one lesser relic for each thief, a ring further in, for anyone willing to carry more.
  const inner = ringPath(size - 1);
  for (let i = 0; i < players.length; i++) {
    const k = inner[Math.floor(((spin + (i + .5) / players.length) % 1) * inner.length)];
    s.relics[k] = { value: RELIC_WORTH.inner[i % 2], at: k };
  }
  s.players = players.map((p, seat) => {
    const deck = ownDeck(p);
    shuffle(s, deck);
    return { // old: points already on the cards brought in
      seat, name: p.name, bot: !!p.bot, old: deck.reduce((t, id) => t + CARDS[id].glory, 0), at: HOME, air: MAX_AIR, noise: 0, quiet: extra(p, 'quiet'), pearls: PURSE[players.length][seat] + extra(p, 'pearls'), relic: null, status: 'in',
      deck, hand: deck.splice(0, HAND + extra(p, 'cards')), discard: [], played: [], stays: [], steps: extra(p, 'steps'), moved: 0, slip: 0, swim: 0, next: 0, crew: 0, dared: 0, traps: TRAPS, springs: [], score: null, place: null,
    };
  });
  say(s, 'start', {});
  return s;
}
function ringPath(d) { let k = key(d, 0), out = []; for (const dir of [2, 3, 4, 5, 0, 1]) for (let i = 0; i < d; i++) { out.push(k); k = step(k, dir); } return out; }

function say(s, type, data) { s.log.push({ id: ++s.seq, round: s.round, type, ...data }); if (s.log.length > 60) s.log.shift(); }
const inRuin = s => s.players.filter(p => p.status === 'in');

function addNoise(s, p, n) {
  if (n <= 0) return;
  const soaked = Math.min(p.quiet, n);
  p.quiet -= soaked; p.noise += n - soaked;
  if (p.noise > NOISE_CAP) { p.noise = NOISE_CAP; if (!p.caved) { p.caved = 1; caveIn(s, p); } } // at most one a turn
}
/** Too much noise brings part of the ruin down: a doorway in or beside the thief's room becomes wall. The Landing never loses one. */
function caveIn(s, p) {
  const near = Object.keys(s.rooms).filter(k => k !== HOME && dist(k, p.at) <= 1);
  const doors = near.flatMap(k => s.rooms[k].doors.filter(d => passable(s, k, d)).map(d => [k, d]));
  if (!doors.length) return;
  const [k, d] = doors[int(s, doors.length)];
  s.rooms[k].doors = s.rooms[k].doors.filter(x => x !== d);
  say(s, 'cavein', { seat: p.seat, at: k, side: d });
}
function hush(p, n) { const gone = Math.min(p.noise, n); p.noise -= gone; p.quiet = Math.min(MAX_QUIET, p.quiet + n - gone); }
// Several relics can lie in one room. The best is on top (value); the others wait in under.
function dropRelic(s, k, value) {
  const r = s.relics[k], all = [value, ...(r ? [r.value, ...(r.under ?? [])] : [])].sort((a, b) => b - a);
  s.relics[k] = { value: all[0], at: k, ...(all.length > 1 ? { under: all.slice(1) } : {}) };
}
function hurt(s, p, n, why) {
  p.air -= n; say(s, 'hurt', { seat: p.seat, n, why });
  if (p.air > 0) return;
  p.air = 0; p.status = 'lost';
  if (p.relic) { for (const v of p.relic.all ?? [p.relic.value]) dropRelic(s, p.at, v); p.relic = null; }
  say(s, 'lost', { seat: p.seat });
}
function draw(s, p, n) {
  while (n-- > 0) {
    if (!p.deck.length) { p.deck = shuffle(s, p.discard); p.discard = []; }
    if (!p.deck.length) return;
    p.hand.push(p.deck.pop());
  }
}

export function met(s, p, cond) {
  if (cond === 'deep') return ring(p.at) >= 3;
  if (cond === 'hurt') return p.air <= 3;
  if (cond === 'haul') return !!p.relic;
  if (cond === 'loud') return p.noise >= 4;
  if (cond === 'mates') return p.crew > 0;
  return !p.relic && s.players.some(o => o !== p && (o.relic || o.status === 'escaped'));
}
function apply(s, p, f) {
  if (f.step) p.steps += f.step;
  if (f.pearl) p.pearls += f.pearl;
  if (f.noise) addNoise(s, p, f.noise);
  if (f.hush) hush(p, f.hush);
  if (f.air) p.air = Math.min(MAX_AIR, p.air + f.air);
  if (f.slip) p.slip = 1;
  if (f.swim) p.swim = 1;
  if (f.next) p.next++;
  if (f.draw) draw(s, p, f.draw);
  if (f.rivals) for (const o of inRuin(s)) if (o !== p) addNoise(s, o, f.rivals);
  if (f.toss) {
    const o = inRuin(s).filter(o => o !== p).sort((a, b) => b.noise - a.noise)[0];
    if (o) { const n = Math.min(p.noise, f.toss); p.noise -= n; addNoise(s, o, n); }
  }
  if (f.scrap) for (let i = 0; i < f.scrap; i++) for (const pile of [p.hand, p.discard]) {
    const j = pile.indexOf('wade'); if (j >= 0) { pile.splice(j, 1); break; }
  }
  if (f.calm) for (let i = 0; i < f.calm; i++) for (const pile of [p.hand, p.discard]) {
    const j = pile.indexOf('jitters'); if (j >= 0) { pile.splice(j, 1); break; }
  }
  if (f.shove && s.listener) for (let i = 0; i < f.shove; i++) {
    const far = walks(s, p.at), best = open(s, s.listener).sort((a, b) => far[b] - far[a])[0];
    if (best && far[best] > far[s.listener]) s.listener = best;
  }
  for (const c of CONDITIONS) if (f[c] && f[c + 'On']) apply(s, p, f[c]);
}
function useCard(s, p, id) {
  const f = { ...CARDS[id] };
  // Conditions are checked once, before the card does anything.
  for (const c of CONDITIONS) if (f[c]) f[c + 'On'] = met(s, p, c);
  apply(s, p, f);
}

// ---- moving
const SIDES = [0, 1, 2, 3, 4, 5];
export const MAX_RELICS = 3, SIGHT = 2, SHINY = ['pearls', 'spring'], RELIC_WORTH = { rim: [10, 12, 14], inner: [3, 4] };
/** How many relics a thief is carrying. */
export const carried = p => p.relic ? p.relic.all?.length ?? 1 : 0;
const clatter = p => Math.max(0, carried(p) - 1); // relics knock together: 1 noise a move for each one past the first
/** Is there a way through side d without squeezing? */
function passable(s, a, d) {
  const b = step(a, d), there = s.rooms[b];
  return ring(b) <= sizeOf(s) && s.rooms[a].doors.includes(d) && (!there || there.doors.includes((d + 3) % 6));
}
/** Cost of going from a to its neighbour through side d. walls=true when you must squeeze through. */
export function passage(s, a, d, slip) {
  const b = step(a, d);
  if (ring(b) > sizeOf(s)) return null;
  const there = s.rooms[b], door = passable(s, a, d);
  const wall = !door && !slip;
  return { to: b, wall, cost: wall ? 2 : 1, noise: (wall ? 2 : 0) + (there ? 0 : 1), fresh: !there };
}
/** All the noise a move will make for this thief: the way through, hurrying, chimes and a rival's rattle. w comes from passage(). */
export function noiseOf(s, p, w) {
  const room = s.rooms[w.to], kind = room?.kind ?? s.glimpse?.[w.to]; // a view knows the kind of an unopened room nearby
  return w.noise + clatter(p) + (p.moved >= 4 ? 1 : 0) + (kind === 'chimes' && !flooded(s, w.to) ? 2 : 0) + (room?.trap !== undefined && room.trap !== p.seat ? RATTLE_NOISE : 0);
}
// The Listener only uses rooms that are already open, and slides through walls.
const open = (s, k) => DIRS.map((_, d) => step(k, d)).filter(n => s.rooms[n]);

function walks(s, from) { // how many rooms the Listener must cross to reach a room, from every open room
  const far = { [from]: 0 }, q = [from];
  for (const k of q) for (const n of open(s, k)) if (!(n in far)) { far[n] = far[k] + 1; q.push(n); }
  return far;
}

function arrive(s, p, k) {
  p.at = k; p.lit = [...new Set([...(p.lit ?? []), ...SIDES.map(d => step(k, d))])];
  const room = s.rooms[k];
  if (room.kind === 'pearls' && !room.used) { room.used = true; p.pearls += room.n; say(s, 'pearls', { seat: p.seat, n: room.n }); }
  if (room.trap !== undefined && room.trap !== p.seat) { // someone else's rattle goes off, once
    const by = room.trap; delete room.trap; addNoise(s, p, RATTLE_NOISE); say(s, 'sprung', { seat: p.seat, by, n: RATTLE_NOISE });
  }
  if (room.kind === 'chimes' && !flooded(s, k)) { addNoise(s, p, 2); say(s, 'chimes', { seat: p.seat }); }
  if (room.kind === 'moss') hush(p, 1);
  if (room.kind === 'spring' && !p.springs.includes(k) && p.air < MAX_AIR) { p.springs.push(k); p.air++; say(s, 'spring', { seat: p.seat }); }
}
export function turnsThatFit(s, k, from) {
  const need = (from + 3) % 6, seen = new Set(), out = [];
  for (let r = 0; r < 6; r++) {
    const doors = SHAPES[s.pending.shape].map(x => (x + r) % 6).sort();
    if (!doors.includes(need) || seen.has(doors.join())) continue;
    seen.add(doors.join()); out.push(doors);
  }
  return out;
}

const ACTIONS = {
  play(s, p, { i }) {
    if (!whole(i, p.hand.length)) return 'You don\'t have that card';
    const id = p.hand[i], c = CARDS[id];
    p.hand.splice(i, 1);
    const times = p.next > 0 ? 2 : 1; if (p.next > 0) p.next--;
    say(s, 'play', { seat: p.seat, card: id });
    for (let t = 0; t < times; t++) useCard(s, p, id);
    if (c.crew) p.crew = (p.crew ?? 0) + 1;
    if (c.stay) p.stays.push(id); else if (!c.once) p.played.push(id);
  },
  move(s, p, { dir }) {
    if (!whole(dir, 6)) return 'That isn\'t a direction';
    const w = passage(s, p.at, dir, p.slip);
    if (!w) return 'The ruin ends there';
    if (p.steps < w.cost) return `That takes ${w.cost} step${w.cost > 1 ? 's' : ''}, and you have ${p.steps}`;
    p.steps -= w.cost; p.moved++;
    addNoise(s, p, w.noise + clatter(p) + (p.moved > 4 ? 1 : 0));
    if (w.fresh) {
      const t = s.relics[w.to] ? { kind: 'vault', shape: 5 } : s.below[w.to];
      s.pending = { at: w.to, dir, kind: t.kind, shape: t.shape };
      s.pending.options = turnsThatFit(s, w.to, dir);
      if (t.kind === 'pearls') s.pending.n = ring(w.to) >= 3 ? 3 : 2;
      if (s.pending.options.length === 1) return ACTIONS.turn(s, p, { option: 0 });
    } else { say(s, 'move', { seat: p.seat, wall: w.wall }); arrive(s, p, w.to); }
  },
  turn(s, p, { option }) {
    const t = s.pending; if (!t) return 'There is no room to turn';
    if (!whole(option, t.options.length)) return 'It doesn\'t fit that way';
    const doors = t.options[option];
    s.pending = null;
    s.rooms[t.at] = { doors, kind: t.kind, ...(t.n ? { n: t.n } : {}) };
    say(s, 'found', { seat: p.seat, kind: t.kind });
    arrive(s, p, t.at);
  },
  open(s, p) {
    const room = s.rooms[p.at];
    if (room.kind !== 'chest' || room.used) return 'There is no chest to open here';
    const afloat = flooded(s, p.at); // water floats the lid open: no step, no noise, and more inside
    if (!afloat && p.steps < 1) return 'Opening a chest takes a step';
    if (!afloat) { p.steps--; addNoise(s, p, 1); }
    room.used = true;
    const n = 2 + int(s, 3) + (ring(p.at) >= 3 ? 1 : 0) + (afloat ? AFLOAT : 0); p.pearls += n;
    say(s, 'chest', { seat: p.seat, n });
  },
  trap(s, p) {
    const no = trapBlock(s, p); if (no) return no;
    p.steps--; p.traps = trapsLeft(p) - 1; s.rooms[p.at].trap = p.seat;
    say(s, 'trap', { seat: p.seat, at: p.at });
  },
  take(s, p) {
    const r = s.relics[p.at];
    if (!r) return 'There is no relic here';
    if (carried(p) >= MAX_RELICS) return `You can only carry ${MAX_RELICS} relics`;
    delete s.relics[p.at]; const all = [...(p.relic ? p.relic.all ?? [p.relic.value] : []), r.value];
    p.relic = { value: all.reduce((a, b) => a + b, 0), all };
    for (const v of r.under ?? []) dropRelic(s, p.at, v);
    addNoise(s, p, 3);
    s.alert = Math.min(4, s.alert + 1);
    say(s, 'relic', { seat: p.seat, value: r.value, all: carried(p) });
  },
  buy(s, p, { i }) {
    if (!whole(i, s.row.length)) return 'That card is gone';
    const id = s.row[i], c = CARDS[id], cost = price(s, p, id);
    if (!canTake(s, p, id)) return !c.dare ? `You need ${cost} pearls` : p.dared ? 'One dare a turn is plenty' : 'You haven\'t met that dare';
    p.pearls -= cost;
    s.row.splice(i, 1); if (s.deck.length) s.row.splice(i, 0, s.deck.pop());
    say(s, c.dare ? 'dare' : c.grab ? 'grab' : 'buy', { seat: p.seat, card: id });
    if (c.dare) p.dared = 1;
    if (c.dare || c.grab) useCard(s, p, id); else p.discard.push(id);
  },
  leave(s, p) {
    if (p.at !== HOME) return 'You can only leave from the Landing';
    if (!p.relic) return 'You need a relic before you leave';
    p.status = 'escaped'; p.place = ++s.out;
    // The first one out sets the ruin sinking early, after a fair warning.
    if (s.out === 1) s.sinks = Math.min(WATER_START, s.round + WATER_WARNING);
    say(s, 'escaped', { seat: p.seat, place: p.place });
    return ACTIONS.end(s, p);
  },
  end(s, p) {
    if (p.status === 'in') for (const id of p.hand) if (id === 'jitters') addNoise(s, p, 1); // nerves you sat on still show
    // Drowning is checked where you finish your turn.
    if (p.status === 'in' && ring(p.at) >= s.water && (!p.swim || s.under)) hurt(s, p, DROWN + (s.under ?? 0), 'water');
    p.discard.push(...p.hand, ...p.played); p.hand = []; p.played = [];
    p.caved = 0; p.steps = p.moved = p.slip = p.swim = p.next = p.crew = p.dared = 0;
    draw(s, p, HAND);
    advance(s);
  },
};
export const TRAPS = 2, RATTLE_NOISE = 3, AFLOAT = 2;
export const flooded = (s, k) => ring(k) >= s.water;
export const trapsLeft = p => p.traps ?? TRAPS;
/** Why this thief can't set a rattle here, or nothing if they can. */
export function trapBlock(s, p) {
  if (p.at === HOME) return 'Rattles won\'t hold on the Landing';
  if (!trapsLeft(p)) return 'You have no rattles left';
  if (s.rooms[p.at].trap !== undefined) return 'There is already a rattle here';
  if (flooded(s, p.at)) return 'Water would silence a rattle here';
  if (p.steps < 1) return 'Setting a rattle takes a step';
}
export const price = (s, p, id) => CARDS[id].dare ? 0 : Math.max(1, CARDS[id].cost - (s.rooms[p.at].kind === 'peddler' ? 2 : 0));
const DARED = {
  deep: (s, p, n) => ring(p.at) >= n,
  noise: (s, p, n) => p.noise >= n,
  near: (s, p, n) => !!s.listener && dist(s.listener, p.at) <= n,
  flooded: (s, p) => flooded(s, p.at),
  broke: (s, p) => p.pearls === 0,
};
/** Can this thief buy, grab or claim this Market card right now? */
export function canTake(s, p, id) {
  const { dare } = CARDS[id];
  if (s.pending) return false;
  return dare ? !p.dared && Object.keys(dare).every(k => DARED[k](s, p, dare[k])) : p.pearls >= price(s, p, id);
}

function wake(s) { // the Listener starts in, and returns to, the open room farthest from everyone
  const ps = inRuin(s); let best = null, bd = 0; // with nowhere to go but someone's room, it stays asleep
  for (const k of Object.keys(s.rooms)) {
    if (k === HOME) continue;
    const d = ps.length ? Math.min(...ps.map(p => dist(k, p.at))) : 0;
    if (d > bd) { bd = d; best = k; }
  }
  s.listener = best;
}
function listen(s) {
  if (!s.listener) { if (s.round >= WAKES) { wake(s); if (s.listener) say(s, 'wake', {}); } return; }
  const prey = inRuin(s).filter(p => p.noise > 0 && !flooded(s, p.at)).sort((a, b) => b.noise - a.noise || dist(a.at, s.listener) - dist(b.at, s.listener))[0];
  const loudest = Math.max(0, ...inRuin(s).map(p => p.noise));
  for (const p of inRuin(s)) if (loudest && p.noise === loudest && flooded(s, p.at)) say(s, 'hidden', { seat: p.seat }); // the water saved them
  if (!prey) return;
  s.hunt = prey.seat;
  for (let i = 0; i < s.alert && s.listener !== prey.at; i++) s.listener = toward(s, s.listener, prey.at);
  say(s, 'hunt', { seat: prey.seat });
  if (s.listener === prey.at) {
    prey.noise = 0; hurt(s, prey, CATCH, 'listener');
    if (prey.status === 'in') { prey.discard.push('jitters'); say(s, 'jitters', { seat: prey.seat }); }
    wake(s);
  }
}
function toward(s, from, to) { // breadth-first through open rooms
  const back = { [to]: to }, q = [to];
  while (q.length) { const k = q.shift(); if (k === from) return back[k]; for (const n of open(s, k)) if (!(n in back)) { back[n] = k; q.push(n); } }
  return from;
}
function advance(s) {
  if (!inRuin(s).length) return finish(s);
  do {
    s.turn++;
    if (s.turn === s.players.length) {
      s.turn = 0;
      listen(s);
      s.round++;
      if (s.water > 0 && s.round >= sinks(s) && (s.round - sinks(s)) % WATER_EVERY === 0) { s.water--; for (const k in s.rooms) if (flooded(s, k)) delete s.rooms[k].trap; say(s, 'water', { ring: s.water }); }
      // Once the Landing itself has flooded, each round hurts more, so no race can go on for ever.
      else if (s.water === 0) s.under = (s.under ?? 0) + 1;
      if (!inRuin(s).length) return finish(s);
    }
  } while (s.players[s.turn].status !== 'in');
  const p = s.players[s.turn];
  for (const id of p.stays) useCard(s, p, id);
}
export const WATER_START = 12, WATER_EVERY = 2, WATER_WARNING = 3, WAKES = 2, DROWN = 2;
/** Points for being the first, second, third and fourth thief out. */
export const RACE = [40, 15, 5, 0];
/** Rounds until the water next rises. */
export const waterIn = s => s.round < sinks(s) ? sinks(s) - s.round : WATER_EVERY - ((s.round - sinks(s)) % WATER_EVERY);
/** The round the water starts to rise in. */
export const sinks = s => s.sinks ?? WATER_START;

export function scoreOf(p) {
  const all = [...p.deck, ...p.hand, ...p.discard, ...p.played, ...p.stays];
  const out = p.status === 'escaped';
  const b = {
    relic: out && p.relic ? p.relic.value : 0,
    pearls: out ? p.pearls : Math.floor(p.pearls / 2),
    cards: Math.max(0, all.reduce((t, id) => t + CARDS[id].glory, 0) - (p.old ?? 0)), // only what you picked up in this race
    race: out ? RACE[p.place - 1] : 0,
  };
  return { ...b, total: b.relic + b.pearls + b.cards + b.race };
}
function finish(s) {
  s.over = true;
  for (const p of s.players) p.score = scoreOf(p);
  const order = [...s.players].sort((a, b) => b.score.total - a.score.total || (a.place ?? 9) - (b.place ?? 9));
  s.winner = order[0].seat; say(s, 'over', { seat: s.winner });
}

export function act(state, seat, action) {
  if (state.over) return { error: 'This race is over' };
  if (state.turn !== seat) return { error: 'It isn\'t your turn' };
  if (!action || !Object.hasOwn(ACTIONS, action.type)) return { error: 'Unknown action' };
  if (state.pending && action.type !== 'turn') return { error: 'Turn the new room first' };
  const s = copy(state);
  const error = ACTIONS[action.type](s, s.players[seat], action);
  return error ? { error } : { state: s };
}

/** What one seat may see. Other hands, deck order, unopened rooms and the seed stay hidden. */
export function viewFor(s, seat) {
  const { rng, below, deck, ...open } = s, pub = copy(open);
  pub.me = seat; pub.roomsLeft = Object.keys(below).length + 1 - Object.keys(s.rooms).length;
  // Unopened rooms near an open one are dark shapes. Only things that shine show, and only to a thief who has stood next door.
  const p = s.players[seat], next = new Set([...(p?.lit ?? []), ...(p?.status === 'in' ? SIDES.map(d => step(p.at, d)) : [])]);
  pub.glimpse = {};
  for (const k in s.rooms) { const [q, r] = at(k); for (let a = -SIGHT; a <= SIGHT; a++) for (let b = Math.max(-SIGHT, -a - SIGHT); b <= Math.min(SIGHT, -a + SIGHT); b++) { const n = key(q + a, r + b); if (!s.rooms[n] && below[n] && !pub.glimpse[n] && s.pending?.at !== n) pub.glimpse[n] = s.relics[n] ? 'vault' : next.has(n) && SHINY.includes(below[n].kind) ? below[n].kind : 'dark'; } }
  pub.players = pub.players.map(p => {
    const { deck: d, hand, lit, ...rest } = p;
    const mine = p.seat === seat;
    return { ...rest, hand: mine ? hand : [], handSize: hand.length, deckSize: d.length, deckList: mine ? [...d].sort() : [] };
  });
  return pub;
}
