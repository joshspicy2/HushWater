import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, act, viewFor, passage, canTake, price, scoreOf, HOME, RADIUS, NOISE_CAP, RACE, ring, step } from '../src/engine.js';
import { botAct, STYLES } from '../src/bot.js';
import { CARDS, MARKET, cardLines } from '../src/cards.js';
const two = seed => newGame({ seed, players: [{ name: 'A' }, { name: 'B' }] });
const hand = (s, seat, ...ids) => { s.players[seat].hand = ids; return s; };

test('the Market has 52 to 56 cards, with unique ids and names, every one readable', () => {
  assert.ok(MARKET.length >= 52 && MARKET.length <= 56); for (const k of ['id', 'name']) assert.equal(new Set(Object.values(CARDS).map(c => c[k])).size, Object.keys(CARDS).length);
  for (const c of MARKET) assert.ok(cardLines(c.id).length, c.id);
});
test('same seed, same race; act never changes its input', () => {
  assert.deepEqual(two(5), two(5));
  const s = two(5), before = JSON.stringify(s); act(s, 0, { type: 'play', i: 0 }); assert.equal(JSON.stringify(s), before);
});
test('bad actions are refused', () => {
  const s = two(1);
  for (const a of [null, {}, { type: 'constructor' }, { type: 'play', i: 99 }, { type: 'move', dir: 9 }, { type: 'move', dir: 'x' }, { type: 'buy', i: -1 }, { type: 'take' }, { type: 'leave' }, { type: 'turn', option: 0 }]) assert.ok(act(s, 0, a).error, JSON.stringify(a));
  assert.ok(act(s, 1, { type: 'end' }).error);
});
test('a view hides hands, decks and the seed', () => {
  const v = viewFor(two(3), 0);
  assert.equal(v.rng, undefined); assert.equal(v.below, undefined); assert.equal(v.deck, undefined);
  assert.deepEqual(v.players[1].hand, []); assert.equal(v.players[1].deck, undefined); assert.equal(v.players[0].hand.length, 5);
});
test('opening a room costs 1 step and 1 noise, and it connects', () => {
  let s = two(4); s.below[step(HOME, 0)] = { kind: 'plain', shape: 0 }; s.players[0].steps = 3;
  s = ok(s, 0, { type: 'move', dir: 0 });
  if (s.pending) { assert.ok(act(s, 0, { type: 'end' }).error); s = ok(s, 0, { type: 'turn', option: 0 }); }
  const p = s.players[0]; assert.equal(p.steps, 2); assert.equal(p.noise, 1); assert.equal(p.at, step(HOME, 0));
  assert.equal(passage(s, p.at, 3, 0).wall, false);
});
test('walking behind into a room a rival opened costs 1 step and 0 noise', () => {
  let s = two(4); s.below[step(HOME, 0)] = { kind: 'plain', shape: 0 }; s.players[0].steps = 1;
  s = ok(s, 0, { type: 'move', dir: 0 }); if (s.pending) s = ok(s, 0, { type: 'turn', option: 0 });
  s = ok(s, 0, { type: 'end' }); s.players[1].steps = 3; s = ok(s, 1, { type: 'move', dir: 0 });
  const p = s.players[1]; assert.equal(p.steps, 2); assert.equal(p.noise, 0); assert.equal(p.at, step(HOME, 0));
});
test('through a wall, opening costs 2 steps and 3 noise, and following costs 2 steps and 2 noise', () => {
  const s = two(4); s.rooms['1,0'] = { doors: [3], kind: 'plain' }; s.players[0].at = '1,0';
  let w = passage(s, '1,0', 0, 0); assert.deepEqual([w.cost, w.noise, w.fresh], [2, 3, true]);
  halls(s, '2,0'); w = passage(s, '1,0', 0, 0); assert.deepEqual([w.cost, w.noise, w.fresh], [2, 2, false]);
});
test('hush removes noise, then banks up to 3 quiet', () => {
  const s = hand(two(4), 0, 'stillwater', 'panic'); s.players[0].noise = 2;
  let t = act(s, 0, { type: 'play', i: 0 }).state; assert.equal(t.players[0].noise, 0); assert.equal(t.players[0].quiet, 2);
  t = act(t, 0, { type: 'play', i: 0 }).state; assert.equal(t.players[0].noise, 0); assert.equal(t.players[0].quiet, 0);
});
test('Do It Again doubles the next card only', () => {
  let s = hand(two(4), 0, 'twice', 'longstride', 'wade'); s = act(s, 0, { type: 'play', i: 0 }).state; const base = s.players[0].hand;
  s = act(s, 0, { type: 'play', i: base.indexOf('longstride') }).state; assert.equal(s.players[0].steps, 6);
  s = act(s, 0, { type: 'play', i: s.players[0].hand.indexOf('wade') }).state; assert.equal(s.players[0].steps, 7);
});
test('drowning drops the relic where you were', () => {
  const s = two(4), p = s.players[0]; s.water = 0; p.air = 2; p.relic = { value: 12 };
  const t = act(s, 0, { type: 'end' }).state; assert.equal(t.players[0].status, 'lost'); assert.equal(t.relics[HOME].value, 12);
});
test('leaving needs a relic and ends your race', () => {
  const s = two(4); assert.ok(act(s, 0, { type: 'leave' }).error); s.players[0].relic = { value: 12 };
  const t = act(s, 0, { type: 'leave' }).state; assert.equal(t.players[0].status, 'escaped'); assert.equal(t.turn, 1);
});
const ok = (s, seat, a) => { const r = act(s, seat, a); assert.ok(!r.error, r.error); return r.state; };
const types = s => s.log.map(e => e.type);
const halls = (s, ...ks) => { for (const k of ks) s.rooms[k] = { doors: [0, 1, 2, 3, 4, 5], kind: 'plain' }; return s; };

test('only whole numbers in range are accepted as choices', () => {
  const s = two(1), odd = [-1, 1.5, '0', '1', 'length', '__proto__', null, undefined, NaN, Infinity, [0], {}, true, 99];
  s.players[0].steps = 9; s.players[0].pearls = 50;
  for (const x of odd) for (const a of [{ type: 'play', i: x }, { type: 'move', dir: x }, { type: 'buy', i: x }]) assert.ok(act(s, 0, a).error, JSON.stringify([a, String(x)]));
  let t = s; for (let d = 0; d < 6 && !t.pending; d++) t = ok(s, 0, { type: 'move', dir: d });
  assert.ok(t.pending); for (const x of odd) assert.ok(act(t, 0, { type: 'turn', option: x }).error, String(x));
});
test('relics dropped in one room are all kept, best on top', () => {
  let s = two(4); s.relics = { [HOME]: { value: 13, at: HOME } }; s.water = 0;
  s.players[0].air = 2; s.players[0].relic = { value: 17 }; s.players[1].relic = { value: 15 };
  s = ok(s, 0, { type: 'end' }); assert.deepEqual(s.relics[HOME], { value: 17, at: HOME, under: [13] });
  s.players[1].relic = null; s = ok(s, 1, { type: 'take' });
  assert.equal(s.players[1].relic.value, 17); assert.deepEqual(s.relics[HOME], { value: 13, at: HOME });
});
test('pushing the Listener makes its walk longer, never shorter', () => {
  const s = hand(halls(two(4), '1,0', '2,0', '3,0', '4,0'), 0, 'saltline', 'saltline'); s.listener = '2,0';
  let t = ok(s, 0, { type: 'play', i: 0 }); assert.equal(t.listener, '4,0');
  // The end of a long loop: its only neighbour is farther off on the map, but nearer on foot.
  t = hand(halls(two(4), '0,1', '0,2', '-1,3', '-2,3', '-3,3', '-3,2', '-3,1', '-2,0'), 0, 'saltline'); t.listener = '-2,0';
  assert.equal(ok(t, 0, { type: 'play', i: 0 }).listener, '-2,0');
});
test('the Listener stays asleep while there is nowhere to wake but someone\'s room', () => {
  let s = two(4); for (let i = 0; i < 6; i++) { s.players[s.turn].noise = 5; s = ok(s, s.turn, { type: 'end' }); }
  assert.equal(s.listener, null); assert.ok(s.players.every(p => p.air === 7));
});
test('Do It Again with a card that stays, and with one that works once', () => {
  let s = hand(two(4), 0, 'secondlegs', 'floorboards'); s.players[0].next = 1; s.players[0].pearls = 0;
  s = ok(s, 0, { type: 'play', i: 0 }); assert.equal(s.players[0].steps, 2); assert.deepEqual(s.players[0].stays, ['secondlegs']);
  s.players[0].next = 1; s = ok(s, 0, { type: 'play', i: 0 }); assert.equal(s.players[0].pearls, 2 * CARDS.floorboards.pearl);
  assert.ok(!JSON.stringify(s.players[0]).includes('floorboards')); assert.equal(s.players[0].stays.length, 1);
});
test('a thief lost to the Listener never gets the turn', () => {
  let s = halls(newGame({ seed: 4, players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] }), '1,0'); s.round = 3; s.turn = 2; s.listener = '1,0';
  Object.assign(s.players[0], { air: 1, noise: 6, relic: { value: 13 } });
  s = ok(s, 2, { type: 'end' }); assert.equal(s.players[0].status, 'lost'); assert.equal(s.turn, 1); assert.equal(s.relics[HOME].value, 13);
  assert.ok(!types(s).includes('jitters'));
});
test('grabs work at once and never join the deck', () => {
  let s = two(4); s.row[0] = 'lunch'; Object.assign(s.players[0], { air: 3, pearls: 5 });
  s = ok(s, 0, { type: 'buy', i: 0 }); assert.equal(s.players[0].air, 3 + CARDS.lunch.air); assert.equal(s.players[0].pearls, 5 - CARDS.lunch.cost);
  assert.ok(!s.players[0].discard.includes('lunch')); assert.equal(s.row.length, 5); assert.equal(s.log.at(-1).type, 'grab');
  s.row[0] = 'lunch'; s.players[0].pearls = 0; assert.equal(canTake(s, s.players[0], 'lunch'), false); assert.ok(act(s, 0, { type: 'buy', i: 0 }).error);
});
test('dares are free, need their condition, and come one a turn', () => {
  let s = two(4); s.row = ['shoutname', 'nothingtolose', 'touchbottom', 'waveatit', 'lastdive']; const p = s.players[0]; p.pearls = 1;
  for (const id of s.row) { assert.equal(price(s, p, id), 0); assert.equal(canTake(s, p, id), false, id); }
  p.noise = 6; const v = viewFor(s, 0); assert.equal(canTake(v, v.players[0], 'shoutname'), true);
  let t = ok(s, 0, { type: 'buy', i: 0 }); assert.equal(t.players[0].pearls, 1 + CARDS.shoutname.pearl); assert.equal(t.log.at(-1).type, 'dare');
  t.players[0].pearls = 0; assert.equal(canTake(t, t.players[0], 'nothingtolose'), false); // already dared
  t = ok(ok(t, 0, { type: 'end' }), 1, { type: 'end' }); t.players[0].pearls = 0; assert.equal(canTake(t, t.players[0], 'nothingtolose'), true);
  p.pearls = 1; p.at = '4,0'; assert.equal(canTake(s, p, 'touchbottom'), true); s.listener = '4,1'; assert.equal(canTake(s, p, 'waveatit'), true);
  s.water = 4; assert.equal(canTake(s, p, 'lastdive'), true);
});
test('crew cards do more after another crew card, but not on their own', () => {
  let s = hand(two(4), 0, 'auntie', 'bigwen'); s.players[0].pearls = 0;
  s = ok(s, 0, { type: 'play', i: 0 }); assert.equal(s.players[0].steps, CARDS.auntie.step);
  s = ok(s, 0, { type: 'play', i: 0 }); assert.equal(s.players[0].pearls, CARDS.bigwen.pearl + CARDS.bigwen.mates.pearl);
  s = ok(s, 0, { type: 'end' }); assert.equal(s.players[0].crew, 0);
  s = hand(two(4), 0, 'auntie'); s.players[0].next = 1; assert.equal(ok(s, 0, { type: 'play', i: 0 }).players[0].steps, 2 * CARDS.auntie.step);
});
test('being caught costs air and gives Jitters, which go off even if you sit on them', () => {
  let s = halls(two(4), '1,0', '2,0', '3,0'); s.round = 3; s.turn = 1; s.listener = '1,0'; s.players[0].noise = 5;
  s = ok(s, 1, { type: 'end' }); const p = s.players[0]; assert.equal(p.air, 5); assert.deepEqual(p.discard, ['jitters']); assert.ok(types(s).includes('jitters'));
  hand(s, 0, 'jitters', 'steadyhands'); p.noise = 0;
  assert.equal(ok(s, 0, { type: 'end' }).players[0].noise, 1);
  const t = ok(s, 0, { type: 'play', i: 1 }); assert.ok(!t.players[0].hand.includes('jitters')); assert.ok(!t.players[0].played.includes('jitters'));
});
test('noise past the cap shuts a doorway nearby, and never traps anyone', () => {
  let s = hand(halls(two(4), '1,0', '2,0', '1,1'), 0, ...Array(12).fill('panic')); s.players[0].at = '1,0';
  let falls = 0;
  while (s.players[0].hand.length) { if (falls === 1) { const n = s.log.filter(e => e.type === 'cavein').length, again = ok(s, 0, { type: 'play', i: 0 }); assert.equal(again.log.filter(e => e.type === 'cavein').length, n); } s.players[0].caved = 0; s = ok(s, 0, { type: 'play', i: 0 }); assert.ok(s.players[0].noise <= NOISE_CAP); if (s.log.at(-1).type === 'cavein') { falls++; const e = s.log.at(-1); assert.equal(e.seat, 0); assert.ok(s.rooms[e.at] && !s.rooms[e.at].doors.includes(e.side)); } }
  assert.ok(falls >= 6); assert.equal(s.rooms[HOME].doors.length, 6);
  for (const k of Object.keys(s.rooms)) for (let d = 0; d < 6; d++) assert.ok(passage(s, k, d, 0).cost <= 3);
});
test('a race ends even if someone can always hold their breath', () => {
  let s = two(4), n = 0; for (const p of s.players) { p.deck = Array(10).fill('airbladder'); p.hand = []; }
  while (!s.over) { assert.ok(++n < 2000); const p = s.players[s.turn]; s = ok(s, s.turn, p.hand.length ? { type: 'play', i: 0 } : { type: 'end' }); }
  assert.ok(s.players.every(p => p.status === 'lost'));
});
test('scoring: the lost keep half their pearls and their cards, but no relic or race points', () => {
  const p = { status: 'escaped', place: 1, relic: { value: 15 }, pearls: 7, deck: ['goldtooth'], hand: ['wade'], discard: [], played: [], stays: ['siltsieve'] };
  const cards = CARDS.goldtooth.glory + CARDS.siltsieve.glory;
  assert.deepEqual(scoreOf(p), { relic: 15, pearls: 7, cards, race: RACE[0], total: 22 + cards + RACE[0] });
  assert.deepEqual(scoreOf({ ...p, status: 'lost', relic: null, place: null }), { relic: 0, pearls: 3, cards, race: 0, total: 3 + cards });
});
test('every style of bot finishes races without a refused action, from the view alone', () => {
  for (const style of Object.keys(STYLES)) for (let g = 0; g < 8; g++) {
    let s = newGame({ seed: g * 977 + 3, players: Array.from({ length: 2 + g % 3 }, () => ({ name: 'B' })) });
    while (!s.over) { const v = viewFor(s, s.turn), was = JSON.stringify(v), a = botAct(v, style); assert.equal(JSON.stringify(v), was); s = ok(s, s.turn, a); }
  }
});
test('60 bot races finish, with cards accounted for and nothing negative', () => {
  for (let g = 0; g < 60; g++) {
    let s = newGame({ seed: g * 31 + 7, players: Array.from({ length: 2 + g % 3 }, (_, i) => ({ name: 'B' + i })) }), n = 0;
    while (!s.over) {
      assert.ok(++n < 3000); const r = act(s, s.turn, botAct(viewFor(s, s.turn))); assert.ok(!r.error, r.error); s = r.state;
      for (const p of s.players) { assert.ok(p.pearls >= 0 && p.noise >= 0 && p.steps >= 0 && p.air >= 0 && p.air <= 7); for (const id of p.hand) assert.ok(CARDS[id]); }
      for (const k of Object.keys(s.rooms)) assert.ok(ring(k) <= RADIUS);
    }
    assert.ok(s.players.every(p => p.score));
  }
});

test('the first escape gives a warning, then the water rises at its usual pace', async () => {
  const { WATER_EVERY, WATER_WARNING, RADIUS: R, waterIn } = await import('../src/engine.js');
  let s = two(4); s.round = 5; s.players[0].relic = { value: 13 }; s.listener = null; s.players[1].air = 7;
  s = act(s, 0, { type: 'leave' }).state; assert.equal(waterIn(s), WATER_WARNING);
  const rose = []; let water = s.water; assert.equal(water, R + 1);
  while (!s.over && s.round < 13) { const said = waterIn(s), was = s.round; s = act(s, 1, { type: 'end' }).state; if (s.water < water) { assert.equal(said, 1); rose.push(s.round); water = s.water; } assert.ok(s.round > was || s.over); }
  assert.deepEqual(rose.slice(0, 3), [5 + WATER_WARNING, 5 + WATER_WARNING + WATER_EVERY, 5 + WATER_WARNING + 2 * WATER_EVERY]);
});
test('a late first escape does not hold the water back', async () => {
  const { WATER_START, sinks } = await import('../src/engine.js');
  const s = two(4); s.round = WATER_START - 1; s.players[0].relic = { value: 13 };
  assert.equal(sinks(act(s, 0, { type: 'leave' }).state), WATER_START);
});

const inRoom = (s, seat, k, kind = 'plain') => { s.rooms[k] = { doors: [0, 1, 2, 3, 4, 5], kind }; s.players[seat].at = k; };
test('a rattle costs a step, spares its owner, and goes off once for a rival', () => {
  let s = two(4); inRoom(s, 0, '1,0'); s.players[0].steps = 3; s.players[1].at = '0,0';
  s = act(s, 0, { type: 'trap' }).state; assert.equal(s.rooms['1,0'].trap, 0); assert.equal(s.players[0].steps, 2); assert.equal(s.players[0].traps, 1);
  assert.match(act(s, 0, { type: 'trap' }).error, /already/);
  s = act(s, 0, { type: 'move', dir: 3 }).state; s = act(s, 0, { type: 'move', dir: 0 }).state; assert.equal(s.players[0].noise, 0); assert.equal(s.rooms['1,0'].trap, 0);
  s.turn = 1; s.players[1].steps = 1; s.players[1].quiet = 0;
  s = act(s, 1, { type: 'move', dir: 0 }).state; assert.equal(s.players[1].noise, 3); assert.equal(s.rooms['1,0'].trap, undefined);
});
test('no rattles on the Landing, in water, without a step, or past the second', () => {
  const s = two(4), p = s.players[0]; p.steps = 5; assert.match(act(s, 0, { type: 'trap' }).error, /Landing/);
  inRoom(s, 0, '2,0'); s.water = 2; assert.match(act(s, 0, { type: 'trap' }).error, /Water/);
  s.water = 6; p.steps = 0; assert.match(act(s, 0, { type: 'trap' }).error, /step/);
  p.steps = 5; p.traps = 0; assert.match(act(s, 0, { type: 'trap' }).error, /no rattles/);
});
test('water hides a thief from the Listener, floats chests, stills chimes and washes rattles away', () => {
  let s = two(4); s.water = 2; s.round = 5; inRoom(s, 0, '2,0', 'chest'); inRoom(s, 1, '-1,0'); s.rooms['1,0'] = { doors: [0, 3], kind: 'chimes' };
  s.players[0].noise = 7; s.players[1].noise = 1; s.players[0].steps = 0; s.listener = '1,0'; const had = s.players[0].pearls;
  s = act(s, 0, { type: 'open' }).state; assert.equal(s.players[0].noise, 7); assert.ok(s.players[0].pearls >= had + 4);
  s = act(s, 0, { type: 'end' }).state; s = act(s, 1, { type: 'end' }).state; assert.equal(s.hunt, 1); assert.equal(s.players[0].noise, 7);
  let t = two(4); t.water = 1; inRoom(t, 0, '1,0'); t.rooms['2,0'] = { doors: [0, 3], kind: 'chimes' }; t.players[0].steps = 1;
  t = act(t, 0, { type: 'move', dir: 0 }).state; assert.equal(t.players[0].noise, 0);
  let u = two(4); u.round = 11; u.water = 3; u.rooms['2,0'] = { doors: [0, 3], kind: 'plain', trap: 0 }; u.rooms['1,0'] = { doors: [0, 3], kind: 'plain', trap: 0 };
  u = act(act(u, 0, { type: 'end' }).state, 1, { type: 'end' }).state; assert.equal(u.water, 2); assert.equal(u.rooms['2,0'].trap, undefined); assert.equal(u.rooms['1,0'].trap, 0);
});

test('noiseOf says exactly what a move will cost in noise', async () => {
  const { noiseOf } = await import('../src/engine.js');
  for (const [kind, moved, trap] of [['plain', 0], ['chimes', 0], ['plain', 4], ['chimes', 5, 1], ['plain', 0, 0]]) {
    const s = two(4), p = s.players[0]; inRoom(s, 0, '1,0'); s.rooms['2,0'] = { doors: [0, 1, 2, 3, 4, 5], kind, ...(trap === undefined ? {} : { trap }) };
    p.steps = 3; p.moved = moved; const said = noiseOf(s, p, passage(s, '1,0', 0, 0));
    assert.equal(act(s, 0, { type: 'move', dir: 0 }).state.players[0].noise, said, `${kind} ${moved} ${trap}`);
  }
});
test('unopened chimes stay a surprise: the room looks dark, the preview gives the least noise, and the move makes more', async () => {
  const { passage, noiseOf } = await import('../src/engine.js');
  let s = two(4); const k = step(HOME, 0); s.below[k] = { kind: 'chimes', shape: 0 }; delete s.relics[k]; s.players[0].steps = 1; s.players[0].noise = s.players[0].quiet = 0;
  const v = viewFor(s, 0); assert.equal(v.glimpse[k], 'dark'); assert.equal(noiseOf(v, v.players[0], passage(v, HOME, 0)), 1);
  s = ok(s, 0, { type: 'move', dir: 0 }); if (s.pending) s = ok(s, 0, { type: 'turn', option: 0 }); assert.equal(s.players[0].noise, 3);
});
test('the log says when the water hid the loudest thief', () => {
  let s = two(4); s.water = 2; s.round = 5; inRoom(s, 0, '2,0'); inRoom(s, 1, '-1,0'); s.players[0].noise = 6; s.listener = '1,0'; s.rooms['1,0'] = { doors: [0, 3], kind: 'plain' };
  s = act(act(s, 0, { type: 'end' }).state, 1, { type: 'end' }).state;
  assert.ok(s.log.some(e => e.type === 'hidden' && e.seat === 0)); assert.ok(!s.log.some(e => e.type === 'hidden' && e.seat === 1));
});

test('a thief can carry three relics, louder with each, and drops them all', () => {
  let s = two(4); const p = () => s.players[0]; s.relics = {}; s.rooms['1,0'] = { doors: [0, 1, 2, 3, 4, 5], kind: 'plain' }; p().at = '1,0';
  for (const [i, value] of [13, 9, 11].entries()) { s.relics['1,0'] = { value, at: '1,0' }; s = ok(s, 0, { type: 'take' }); assert.equal(p().relic.all.length, i + 1); }
  assert.equal(p().relic.value, 33); s.relics['1,0'] = { value: 5, at: '1,0' }; assert.match(act(s, 0, { type: 'take' }).error, /3 relics/); s.relics = {};
  p().noise = 0; p().quiet = 0; p().steps = 1; s = ok(s, 0, { type: 'move', dir: 3 }); assert.equal(p().noise, 2);
  s.water = 0; p().air = 1; s = ok(s, 0, { type: 'end' }); assert.deepEqual(s.relics[HOME], { value: 13, at: HOME, under: [11, 9] });
});
test('unopened rooms are dark, and only shine for a thief who has stood next door', () => {
  let s = two(8); const v = viewFor(s, 0), near = [0, 1, 2, 3, 4, 5].map(d => step(HOME, d)); assert.equal(Object.keys(v.glimpse).length, 18);
  for (const k in v.glimpse) assert.equal(v.glimpse[k], s.relics[k] ? 'vault' : near.includes(k) && ['pearls', 'spring'].includes(s.below[k].kind) ? s.below[k].kind : 'dark');
  // walking on lights up the next rooms for you, not for the others, and nobody learns where the others have been
  s.rooms['1,0'] = { doors: [0, 1, 2, 3, 4, 5], kind: 'plain' }; delete s.relics['2,0']; s.below['2,0'].kind = 'spring'; s.below['1,1'].kind = 'chimes'; delete s.relics['1,1']; s.players[0].steps = 2;
  s = ok(s, 0, { type: 'move', dir: 0 }); assert.equal(viewFor(s, 0).glimpse['2,0'], 'spring'); assert.equal(viewFor(s, 0).glimpse['1,1'], 'dark'); assert.equal(viewFor(s, 1).glimpse['2,0'], 'dark');
  assert.ok(!JSON.stringify(viewFor(s, 1)).includes('"lit"'));
  s = ok(s, 0, { type: 'move', dir: 3 }); assert.equal(viewFor(s, 0).glimpse['2,0'], 'spring'); // remembered
});
