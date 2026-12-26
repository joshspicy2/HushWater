// A season: a short run of races against the same bots, where starting decks change a little in between.
// Pure rules and plain JSON, like engine.js. No page, no clock, no chance beyond the season's own seed.
import { CARDS, STARTERS, MARKET } from './cards.js';
import { newGame } from './engine.js';

export const VERSION = 1, RACES = 5;
export const MAX_CHANGES = 3, MAX_DROPS = 2; // deck changes for the whole season, and how many of them may be removals
export const PAY = { race: 2, out: 1, win: 1, behind: 2 };
export const DROP_PRICE = 3, PERK_PRICE = 2;
const POINTS = [5, 3, 2, 1];
const MAX_COST = 5, MAX_GLORY = 2, MAX_STEP = 1; // dear cards would score in every race; quick ones would make every race shorter than the last
const STALL = { add: 3, drop: 1, perk: 2 };

// Perks last for the next race only. `gives` is what newGame() understands.
export const PERKS = [
  { id: 'borrowedpurse', name: 'Borrowed Purse', text: 'Start with 2 more pearls', gives: { pearls: 2 } },
  { id: 'tiptoelessons', name: 'Tiptoe Lessons', text: 'Start with 2 quiet', gives: { quiet: 2 } },
  { id: 'shovedoff', name: 'Shoved Off the Boat', text: '+1 step on your first turn', gives: { steps: 1 } },
  { id: 'packedearly', name: 'Packed Last Night', text: 'Draw 1 more card for your first turn', gives: { cards: 1 } },
];
const PERK = Object.fromEntries(PERKS.map(p => [p.id, p]));

const starterIds = () => STARTERS.flatMap(c => Array(c.copies).fill(c.id));
const isStarter = id => STARTERS.some(c => c.id === id);
/** Cards the stall may sell. Read from the card list each time, so new cards join by themselves. */
export const stock = () => MARKET.filter(c => c.cost > 0 && c.cost <= MAX_COST && c.glory <= MAX_GLORY && !(c.step > MAX_STEP) && !c.grab && !c.dare && c.id !== 'jitters').map(c => c.id);
const sells = id => typeof id === 'string' && stock().includes(id);

function dice(...parts) { // a small random stream for one purpose, so nothing depends on the order things are asked in
  let h = 0x51ed270b; for (const n of parts) { h = Math.imul(h ^ (n | 0), 0x5bd1e995); h ^= h >>> 15; }
  return n => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return Math.floor(((t ^ (t >>> 14)) >>> 0) / 4294967296 * n); };
}
const some = (roll, from, n) => { const a = [...from], out = []; while (out.length < n && a.length) out.push(...a.splice(roll(a.length), 1)); return out; };

/** thieves: [{ name, bot }]. Seat 0 is the person on this device. */
export function newSeason({ thieves, seed = 1 }) {
  if (thieves.length < 2 || thieves.length > 4) throw new Error('A season needs 2 to 4 thieves');
  return { v: VERSION, seed: seed | 0, race: 1, phase: 'race', thieves: thieves.map(t => ({ name: String(t.name), bot: !!t.bot, points: 0, drips: 0, adds: [], drops: [], perks: [], offers: [], last: null })) };
}
export const changesLeft = t => MAX_CHANGES - t.adds.length - t.drops.length;
/** The deck a thief starts the next race with. Built from today's starter cards, so an old save keeps working. */
export function deckOf(t) {
  const deck = starterIds();
  for (const id of t.drops) { const i = deck.indexOf(id); if (i >= 0) deck.splice(i, 1); }
  return [...deck, ...t.adds];
}
/** Points for finishing in a place (0 is first). The last race counts double. */
export const pointsFor = (race, place) => (POINTS[place] ?? 0) * (race === RACES ? 2 : 1);
const placed = g => [...g.players].sort((a, b) => (b.seat === g.winner) - (a.seat === g.winner) || b.score.total - a.score.total || (a.place ?? 9) - (b.place ?? 9)).map(p => p.seat);
/** Seats from first to last. Level points go to the better finish in the latest race. */
export const standings = s => s.thieves.map((_, i) => i).sort((a, b) => { const x = s.thieves[a], y = s.thieves[b]; return y.points - x.points || (x.last?.place ?? 0) - (y.last?.place ?? 0) || a - b; });

const tag = s => `${s.seed}:${s.race}`;
/** The next race, ready for act(). It carries a tag, so a saved race can be matched to its season. */
export function startRace(s) {
  const players = s.thieves.map(t => {
    const perks = {}; for (const id of t.perks) for (const [k, n] of Object.entries(PERK[id].gives)) perks[k] = (perks[k] ?? 0) + n;
    return { name: t.name, bot: t.bot, deck: deckOf(t), perks };
  });
  return { ...newGame({ players, seed: dice(s.seed, s.race, 7)(2 ** 31) }), season: tag(s) };
}
export const belongs = (s, game) => !!s && !!game && s.phase === 'race' && game.season === tag(s) && game.players?.length === s.thieves.length;

/** Count a finished race: points, drips, a fresh stall for everyone. Bots shop at once. A race never counts twice. */
export function recordRace(season, game) {
  if (!belongs(season, game) || !game.over) return season;
  const s = structuredClone(season), order = placed(game);
  order.forEach((seat, place) => {
    const t = s.thieves[seat], points = pointsFor(s.race, place);
    t.points += points; t.perks = []; t.offers = [];
    t.last = { place, points, score: game.players[seat].score.total, out: game.players[seat].status === 'escaped' };
  });
  if (s.race >= RACES) { s.phase = 'done'; return s; }
  s.phase = 'hideout';
  standings(s).forEach((seat, rank) => {
    const t = s.thieves[seat];
    t.last.pay = { race: PAY.race, out: t.last.out ? PAY.out : 0, win: t.last.place ? 0 : PAY.win, behind: Math.min(PAY.behind, rank) };
    t.drips += Object.values(t.last.pay).reduce((a, b) => a + b, 0);
    t.offers = stall(s, seat);
  });
  s.thieves.forEach((t, i) => { if (t.bot) s.thieves[i] = { ...pay(t, botPicks(t)), offers: [] }; });
  return s;
}
function stall(s, seat) {
  const t = s.thieves[seat], roll = dice(s.seed, s.race, seat, 11);
  return [
    ...some(roll, stock().filter(id => !t.adds.includes(id)), STALL.add).map(id => ({ type: 'add', id, price: CARDS[id].cost })),
    ...some(roll, new Set(deckOf(t).filter(isStarter)), STALL.drop).map(id => ({ type: 'drop', id, price: DROP_PRICE })),
    ...some(roll, PERKS, STALL.perk).map(p => ({ type: 'perk', id: p.id, price: PERK_PRICE })),
  ];
}
/** Why offer i cannot join the offers already picked, or '' if it can. */
export function refusal(t, picks, i) {
  const o = t.offers[i]; if (!o) return 'That is gone';
  if (picks.includes(i)) return 'You already have that';
  const got = picks.map(k => t.offers[k]), spent = got.reduce((n, x) => n + x.price, 0), of = k => got.filter(x => x.type === k).length;
  if (o.type !== 'perk' && changesLeft(t) - of('add') - of('drop') < 1) return 'No deck changes left';
  if (o.type === 'drop' && t.drops.length + of('drop') >= MAX_DROPS) return `Only ${MAX_DROPS} removals a season`;
  if (t.drips - spent < o.price) return `${o.price - t.drips + spent} more needed`;
  return '';
}
function pay(t, picks) {
  const n = structuredClone(t), done = [];
  for (const i of picks) {
    const why = refusal(t, done, i); if (why) throw new Error(why);
    const o = t.offers[i]; done.push(i); n.drips -= o.price;
    n[{ add: 'adds', drop: 'drops', perk: 'perks' }[o.type]].push(o.id);
  }
  n.bought = done.map(i => ({ type: t.offers[i].type, id: t.offers[i].id }));
  return n;
}
/** Seat 0 takes these offers (by position) and everyone sets off for the next race. */
export function leaveHideout(season, picks = []) {
  if (season.phase !== 'hideout') return season;
  const s = structuredClone(season);
  s.thieves[0] = pay(s.thieves[0], picks); for (const t of s.thieves) t.offers = [];
  s.race++; s.phase = 'race'; return s;
}

// ---- how bots shop: the best value they can afford, and only what beats an ordinary starter card
const gain = f => (f.step ?? 0) * 1.5 + (f.pearl ?? 0) * 1.1 + (f.hush ?? 0) * 0.6 + (f.air ?? 0) * 0.8 + (f.draw ?? 0) * 1.4 - (f.noise ?? 0) * 0.8
  + (f.shove ?? 0) * 0.4 + (f.rivals ?? 0) + (f.toss ?? 0) * 0.5 + (f.next ? 1 : 0) + (f.slip ? 0.6 : 0) + (f.swim ? 0.4 : 0);
function appeal(o) {
  if (o.type === 'perk') return 0.7;
  const c = CARDS[o.id]; let v = gain(c);
  for (const k of ['deep', 'hurt', 'haul', 'loud', 'trail']) if (c[k]) v += gain(c[k]) * 0.4;
  v *= (c.stay ? 2 : 1) * (c.once ? 0.6 : 1);
  return o.type === 'add' ? v - 1.5 : 2.4 - v; // a drop is worth more the weaker the card
}
export function botPicks(t) {
  const picks = [];
  for (const { i } of t.offers.map((o, i) => ({ i, v: appeal(o) })).filter(x => x.v > 0.4).sort((a, b) => b.v - a.v)) if (!refusal(t, picks, i)) picks.push(i);
  return picks;
}

// ---- saved seasons
const whole = (x, max) => Number.isSafeInteger(x) && x >= 0 && x <= max;
/** Turns whatever was saved back into a season, or null. Cards that no longer exist are left out, and their deck change is given back. */
export function reviveSeason(raw) {
  try {
    if (!raw || raw.v !== VERSION || !Number.isInteger(raw.seed) || !whole(raw.race, RACES) || !raw.race || !['race', 'hideout', 'done'].includes(raw.phase)) return null;
    if (!Array.isArray(raw.thieves) || raw.thieves.length < 2 || raw.thieves.length > 4) return null;
    const s = { v: VERSION, seed: raw.seed | 0, race: raw.race, phase: raw.phase, thieves: [] };
    for (const t of raw.thieves) {
      if (typeof t.name !== 'string' || ![t.points, t.drips].every(n => whole(n, 999))) return null;
      const last = t.last && { place: +t.last.place || 0, points: +t.last.points || 0, score: +t.last.score || 0, out: !!t.last.out, ...(t.last.pay ? { pay: Object.fromEntries(Object.keys(PAY).map(k => [k, +t.last.pay[k] || 0])) } : {}) };
      if (!last && (raw.phase !== 'race' || raw.race > 1)) return null;
      const adds = t.adds.filter(sells).slice(0, MAX_CHANGES), known = o => o.type === 'add' ? sells(o.id) : o.type === 'drop' ? isStarter(o.id) : o.type === 'perk' && Object.hasOwn(PERK, o.id);
      s.thieves.push({
        name: t.name.slice(0, 40), bot: !!t.bot, points: t.points, drips: t.drips, adds, last: last ?? null,
        drops: t.drops.filter(isStarter).slice(0, Math.min(MAX_DROPS, MAX_CHANGES - adds.length)),
        perks: [...new Set(t.perks)].filter(id => Object.hasOwn(PERK, id)),
        offers: t.offers.filter(known).map(o => ({ type: o.type, id: o.id, price: o.type === 'add' ? CARDS[o.id].cost : o.type === 'drop' ? DROP_PRICE : PERK_PRICE })),
        ...(Array.isArray(t.bought) ? { bought: t.bought.filter(known).map(o => ({ type: o.type, id: o.id })) } : {}),
      });
    }
    return s;
  } catch { return null; }
}
