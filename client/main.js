import { newGame, act, viewFor, passage, ring, price, parse, HOME, sizeOf, MAX_AIR, WATER_START, CATCH, WATER_WARNING, WATER_EVERY, waterIn, sinks, flooded, trapBlock, trapsLeft, noiseOf, carried, MAX_RELICS } from './src/engine.js';
import * as engine from './src/engine.js';
import { botAct } from './src/bot.js';
import { CARDS, cardLines } from './src/cards.js';
import { paceOf } from './src/pace.js';
import { createSound } from './sound.js';
import { seasonRun } from './season.js';
import { createHelp } from './help.js';
import { createChat } from './chat.js';
import { createInside } from './minimap.js';
import { rattle, COLORS, hex, room, thief, listener, gem, scene, sign } from './art.js';

const $ = id => document.getElementById(id);
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const wide = () => innerWidth >= 900;
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const still = matchMedia('(prefers-reduced-motion: reduce)');

let game = null;     // full state, only for races against bots on this device
let v = null;        // what this seat may see; everything on screen comes from it
let ws = null, table = null, seat = store.get('hushwater-seat');
let timer = 0, turned = 0, whole = null, opening = false, warn = '', hurry = false;
let seen = 0, wasMine = false; // what the big announcements have already covered
const keepSeat = s => { seat = s; store.set('hushwater-seat', s); };

// ---- where actions go
function send(action) {
  warn = '';
  if (!game) return tellHost({ t: 'act', action });
  const r = act(game, 0, action);
  if (r.error) { warn = r.error; return draw(); }
  game = r.state; show();
}
function tellHost(m) {
  if (ws?.readyState === 1) return ws.send(JSON.stringify(m));
  warn = 'Not connected yet. One moment.'; draw();
}
// Bots pause longest after the things worth noticing (src/pace.js).
let paced = 0;
function show() {
  v = viewFor(game, 0); if (game.season) run.keep(game); else store.set('hushwater-race-3', game.over ? null : game); clearTimeout(timer);
  if (mine()) hurry = false;
  draw(); const linger = paceOf(v.log, paced); paced = v.log.at(-1)?.id ?? 0;
  if (!game.over && game.turn !== 0) timer = setTimeout(() => {
    const at = game.turn, r = act(game, at, botAct(viewFor(game, at)));
    game = r.state ?? act(game, at, game.pending ? { type: 'turn', option: 0 } : { type: 'end' }).state; show();
  }, hurry ? 30 : v.players[0].status === 'in' ? linger : Math.min(linger, 900));
}
function begin(state) {
  if (ws) { const old = ws; ws = null; old.close(); keepSeat(null); chat.off(); }
  game = state; v = null; enter(); show();
}
function enter() {
  whole = wide(); opening = true; warn = ''; hurry = false; seen = 0; heard = 0; paced = 0; wasMine = false; eye = null; fresh = true;
  $('menu').hidden = true; $('game').hidden = false; $('pawns').innerHTML = ''; $('call').innerHTML = ''; $('shop').classList.remove('open');
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
}
function leave() {
  clearTimeout(timer); clearTimeout(ending); ending = 0; const old = ws; ws = null; old?.close(); keepSeat(null); chat.off();
  game = v = table = null;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  $('game').hidden = true; $('menu').hidden = false; $('lobby').hidden = true; $('solo').hidden = false; $('online').hidden = !ONLINE; offerResume(); run.refresh();
}

// ---- drawing
const S = 100, at = k => { const [q, r] = parse(k); return [S * Math.sqrt(3) * (q + r / 2), S * 1.5 * r]; };
const tr = k => { const [x, y] = at(k); return `translate(${x.toFixed(1)} ${y.toFixed(1)})`; };
const mine = () => v.turn === v.me && !v.over && v.players[v.me].status === 'in';

const canSet = (p, my) => my && !v.pending && !trapBlock(v, p);
const stat = (k, n, word, cls = '') => `<span class="stat ${cls}">${sign(k)}<b>${n}</b><i>${word}</i></span>`;
const sound = createSound({ volume: store.get('hushwater-volume') ?? .7 });
let heard = 0, heardTurn = false;
/** Plays whatever has been logged since last time, and tells the sound where the Listener is. */
function listen() {
  const top = v.log.at(-1)?.id ?? 0, first = !heard || top < heard, news = first ? [] : v.log.filter(e => e.id > heard), my = mine(); heard = top;
  sound.hear(news, { brief: hurry, cardOf: id => CARDS[id], wetAt: s => flooded(v, v.players[s].at) });
  if (my && !heardTurn && !first && !news.some(e => e.type === 'hurt')) setTimeout(() => sound.play('turn'), news.length ? 500 : 0); heardTurn = my;
  if (flat || !deep) placeListener();
}
function placeListener() {
  const p = v.players[v.me], on = v.listener && p.status === 'in' && !v.over, hunted = on && p.noise > 0 && !flooded(v, p.at) && p.noise >= Math.max(...v.players.filter(x => x.status === 'in').map(x => x.noise));
  if (!on) return sound.listener(99, 0, false);
  if (deep && !flat) return sound.listener(deep.danger, deep.side, hunted);
  const [q, r] = parse(v.listener), [a, b] = parse(p.at); sound.listener(engine.dist(v.listener, p.at), (q - a + (r - b) / 2) / 3, hunted);
}
function draw() {
  listen();
  const p = v.players[v.me], my = mine(), focus = document.activeElement?.closest?.('#game [data-play],#game [data-buy],#game [data-do],#game [data-spin],#game [data-dir]');
  $('thieves').className = 'n' + v.players.length;
  $('thieves').innerHTML = v.players.map(t => `<div class="thief${t.seat === v.turn && !v.over ? ' on' : ''}${t.status !== 'in' ? ' gone' : ''}" style="--c:${COLORS[t.seat]}"><strong><span>${esc(t.name)}</span>${t.relic && t.status === 'in' ? stat('relic', t.relic.value, carried(t) > 1 ? `from ${carried(t)}` : 'relic', carried(t) > 1 ? `from ${carried(t)} relics` : 'relic') : ''}</strong>${t.status === 'escaped' ? `<p>Got out ${t.relic ? stat('relic', t.relic.value, 'relic', 'relic') : ''}</p>` : t.status === 'lost' ? '<p>Lost below</p>' : `<div class="air" role="img" aria-label="Air ${t.air} of ${MAX_AIR}">${Array.from({ length: MAX_AIR }, (_, i) => `<i${i < t.air ? ' class="full"' : ''}></i>`).join('')}</div><p>${stat('noise', t.noise, 'noise')}${stat('pearl', t.pearls, t.pearls === 1 ? 'pearl' : 'pearls')}${t.quiet ? stat('hush', t.quiet, 'quiet') : ''}</p>`}</div>`).join('');
  const reach = drawRuin(p, my), left = waterIn(v);
  $('tide').innerHTML = `<b>Round ${v.round}</b> ${v.water <= 0 ? 'The ruin is under water' : left === 1 ? 'Water rises after this round' : `Water rises in ${left} rounds`}`;
  $('tide').classList.toggle('soon', left <= 2);
  zoomLabel();
  drawNews(p, my);

  const here = v.rooms[p.at], b = [], deed = [];
  const market = '<button class="go shopbtn" data-shop>Market</button>';
  if (my && v.pending) b.push('<button class="go" data-spin>Turn room</button><button class="go hot" data-keep>Keep it</button>');
  else if (my) {
    if (v.relics[p.at] && carried(p) < MAX_RELICS) deed.push(`<button class="go hot" data-do="take">${p.relic ? 'Take another relic: louder steps' : 'Take the relic'}</button>`);
    if (here.kind === 'chest' && !here.used) deed.push(`<button class="go hot" data-do="open"${p.steps || flooded(v, p.at) ? '' : ' disabled'}>${flooded(v, p.at) ? 'Open the floating chest' : p.steps ? 'Open the chest' : 'Chest: needs a step'}</button>`);
    if (p.at === HOME && p.relic) deed.push('<button class="go hot" data-do="leave">Get out</button>');
    if (p.hand.length > 1) b.push('<button class="go" data-all>Play all</button>');
    b.push(market, `<button class="go${p.hand.length || reach || deed.length ? '' : ' hot'}" data-do="end">End turn</button>`);
  } else if (v.over) b.push('<button class="go hot" data-results>Results</button>');
  else b.push(market, game && !hurry ? '<button class="go" data-hurry>Skip ahead</button>' : '');
  $('deed').innerHTML = deed.join('');
  $('snare').innerHTML = canSet(p, my) ? `<button class="plain" data-do="trap" aria-label="Set a rattle in this room, 1 step, ${trapsLeft(p)} left">${sign('rattle')}<span>Set rattle<small>1 step, ${trapsLeft(p)} left</small></span></button>` : '';
  const turn = v.players[v.turn];
  $('bar').innerHTML = `<span class="steps">${my ? many(p.steps, 'step') : v.over ? 'Race over' : `<i style="--c:${COLORS[turn.seat]}"></i>${esc(turn.name)}`}<small id="clock"></small></span>${b.join('')}`; tick();
  $('hand').innerHTML = p.hand.map((id, i) => card(id, `data-play="${i}"`, my && !v.pending)).join('') || `<p>${p.status === 'escaped' ? `You are out, with your relic${carried(p) > 1 ? 's' : ''}. Watch the others race the water.` : p.status === 'lost' ? 'You ran out of air. Watch how the others do.' : my ? 'Every card played. Walk, buy a card, or end your turn.' : ''}</p>`;
  $('hand').classList.toggle('wait', !my);
  $('deck').innerHTML = p.status !== 'in' ? '' : `Deck ${p.deckSize} &nbsp; Discard ${p.discard.length}${p.stays.length ? ` &nbsp; In play: ${p.stays.map(id => CARDS[id].name).join(', ')}` : ''}`;
  $('purse').textContent = `You have ${many(p.pearls, 'pearl')}`;
  $('row').innerHTML = v.row.map((id, i) => { const c = price(v, p, id); return card(id, `data-buy="${i}"`, my && !v.pending && canTake(p, id, c), { cost: c, short: p.pearls < c }); }).join('') || '<p>The Market has sold out.</p>';
  if (focus && !focus.isConnected) { const [k, x] = Object.entries(focus.dataset)[0]; document.querySelector(`#game [data-${k}${x ? `="${x}"` : ''}]:not(:disabled)`)?.focus({ preventScroll: true }); }
  announce(my);
  if (v.over && !ending && !$('end').open) ending = setTimeout(finish, 900);
}
let ending = 0;
let due = 0; // when the host stops waiting for whoever's turn it is
function tick() { const s = Math.ceil((due - Date.now()) / 1000), c = $('clock'); if (c) c.textContent = ws && due && s > 0 && s < 60 && !v?.over ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : ''; }
setInterval(tick, 1000);
// Each card is marked with the sign and colour of the main thing it does.
const canTake = (p, id, cost) => engine.canTake ? !!engine.canTake(v, p, id) : p.pearls >= cost;
const look = c => c.id === 'jitters' ? ['noise', '#66645f'] : c.pearl || c.id === 'racket' ? ['pearl', '#8a4a74'] : c.shove || c.rivals || c.toss ? ['trick', '#8f3b2a'] : c.air ? ['air', '#935620'] : c.hush ? ['hush', '#2f6b4f'] : c.step ? ['step', '#22616e'] : ['deck', '#4d4a7a'];
const card = (id, attr, on, sale) => {
  const c = CARDS[id], [k, tint] = look(c);
  return `<button class="card${id === 'jitters' ? ' dull' : ''}${sale && c.dare ? ' dare' : ''}" style="--k:${tint}" ${attr}${on ? '' : ' disabled'}><span class="top">${sign(k)}<span>${esc(c.name)}</span>${c.crew ? '<em>Crew</em>' : ''}</span><ul>${cardLines(id).map(l => `<li>${esc(l)}</li>`).join('')}</ul>${sale ? `<span class="cost">${c.dare ? `<span class="tag">${on ? 'Dare: claim it' : 'Dare'}</span>` : `<span${sale.short ? ' class="short"' : ''}>${many(sale.cost, 'pearl')}</span>`}${c.grab ? '<span class="tag">Use now</span>' : ''}${c.glory ? `<span>${many(c.glory, 'point')}</span>` : ''}</span>` : ''}</button>`;
};

const DEPTH = ['#114a53', '#114a53', '#10454e', '#0f4049', '#0d3a43', '#0c343c', '#0b2f37', '#0a2a32', '#09262d'];
let eye = null, roll = 0; // where the camera is: x, y, width, height
function lookAt(to) {
  cancelAnimationFrame(roll); const from = eye, t0 = performance.now(), set = b => { eye = b; $('board').setAttribute('viewBox', b.map(n => n.toFixed(1)).join(' ')); };
  if (!from || still.matches || Math.abs(from[2] / from[3] - to[2] / to[3]) > .01) return set(to);
  if (from.every((n, i) => Math.abs(n - to[i]) < .5)) return set(to);
  const go = t => { const x = Math.min(1, Math.max(0, (t - t0) / 380)), e = 1 - (1 - x) ** 3; set(from.map((n, i) => n + (to[i] - n) * e)); if (x < 1) roll = requestAnimationFrame(go); };
  roll = requestAnimationFrame(go);
}
/** Every step this thief could take now, with its price in words. */
function movesFor(p, my) {
  if (!my || v.pending) return [];
  return [0, 1, 2, 3, 4, 5].map(d => ({ d, w: passage(v, p.at, d, p.slip) })).filter(({ w }) => w && w.cost <= p.steps).map(({ d, w }) => {
    const dark = w.fresh && (v.glimpse?.[w.to] ?? 'dark') === 'dark', trap = (v.rooms[w.to]?.trap ?? v.me) !== v.me, lit = v.glimpse?.[w.to], loudness = noiseOf(w.fresh && lit ? { ...v, rooms: { ...v.rooms, [w.to]: { kind: lit } } } : v, p, w) + (dark ? '+' : ''); // it could hold chimes
    return { ...w, d, trap, dark, loudness, why: `${w.fresh ? `Open ${KIND[v.glimpse?.[w.to]] ?? 'a new room'}` : 'Move'}${w.wall ? ' through the wall' : ''}, ${many(w.cost, 'step')}${loudness ? `, ${parseInt(loudness)} noise${dark ? ', or more' : ''}` : ''}${trap ? `, sets off ${esc(v.players[v.rooms[w.to].trap].name)}'s rattle` : ''}` };
  });
}

// ---- the ruin in 3D, with the flat map behind it for devices that can't, or people who would rather not
let light = store.get('hushwater-light') ?? 100;
let deep = null, deepLoading = null, flat = !!store.get('hushwater-flat'), fresh = true, reachable = [];
const inner = createInside({ deep: () => flat ? null : deep, start: !!store.get('hushwater-inside'), onSwitch: on => { store.set('hushwater-inside', on || null); draw(); } }); // the first-person view
function in3d() {
  if (flat) return false; if (deep) return true;
  deepLoading ??= import('./ruin3d.js').then(m => {
    deep = m.createRuin($('deep'), { calm: () => still.matches, onLook: zoomLabel, onTap: k => {
      if (!v || !mine()) return; if (v.pending) { if (k === v.pending.at) { turned++; sound.play('spin'); draw(); } return; }
      const m = reachable.find(x => x.to === k); if (deep.roomSize < 62) return deep.follow(); if (m) { $('call').innerHTML = ''; turned = 0; send({ type: 'move', dir: m.d }); }
    } });
    deep.light = light / 100; deep.onFrame(placeSigns); if (v) draw();
  }).catch(e => { console.warn('3D is not available here, so the flat map is used.', e); flat = true; $('look').hidden = true; if (v) draw(); });
  return false;
}
function zoomLabel() { $('zoom').textContent = flat || !deep ? (whole ? 'Closer' : 'Whole ruin') : deep.following ? 'Whole ruin' : 'Follow me'; $('look').textContent = flat ? 'Show the ruin in 3D' : 'Show the flat map'; }
function draw3d(p, my) {
  reachable = movesFor(p, my); if (v.pending) turned %= v.pending.options.length;
  inner.draw(v, v.pending?.options[my ? turned : 0]); deep.draw(v, { moves: reachable, doors: v.pending?.options[my ? turned : 0], hurry, fresh }); fresh = false;
  $('tags').innerHTML = reachable.map(m => `<button class="tag3${m.trap ? ' snap' : ''}${m.wall ? ' wall' : ''}" data-dir="${m.d}" data-at="${m.to}" aria-label="${m.why}" title="${m.why}"><b>${m.cost}</b>${m.loudness ? `<i>${sign(m.trap ? 'rattle' : 'noise')}${m.loudness}</i>` : ''}</button>`).join('');
  const far = v.listener ? [[v.listener, 'ear', `<svg viewBox="-60 -72 120 124" aria-hidden="true">${listener()}</svg>`, '']] : []; if (p.relic || p.status !== 'in') far.push([HOME, 'home', sign('step'), '']);
  far.push(...near(p).map(r => [r.at, 'gem', sign('relic'), r.value])); // in order of importance: placeSigns drops a later one that would cover an earlier one
  $('far').innerHTML = far.map(([k, c, art, n]) => `<span class="${c}" data-at="${k}"><u></u>${art}${n ? `<b>${n}</b>` : ''}</span>`).join('');
  return reachable.length;
}
let signs = 0;
function placeSigns() { // after every picture: keep the badges on their rooms, and the signs at the edge
  const { W, H } = deep.size, low = H < 480 ? 50 : 92, put = (e, x, y) => { e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; };
  deep.margins(H < 400 ? 40 : 56, low); $('far').classList.toggle('near', deep.danger < 2.3); if (v && !(++signs % 15)) placeListener();
  if (inner.place($('tags').children, $('far').children, low)) return;
  const from = v?.players[v.me].at, small = deep.roomSize < 62; // too far away to tap one room: a tap brings you closer
  const t = $('talk'), side = t.offsetLeft + t.offsetWidth, under = t.offsetTop + t.offsetHeight, over = t.offsetTop; // the Chat button, all 0 when there is none
  for (const e of $('tags').children) {
    const s = deep.between(from, e.dataset.at, deep.roomSize < 110 ? .8 : .6, .1); e.hidden = small || s.behind || s.x < 0 || s.y < 40 || s.x > W || s.y > H; let { x, y } = s;
    const right = side + (e.children.length > 1 ? 40 : 24) - x, down = under + 24 - y; if (side && right > 0 && down > 0 && y > over - 24) right < down ? x += right : y += down; // step out from behind Chat, the short way
    put(e, x, y);
  }
  const shown = []; for (const e of $('far').children) { // the Listener and home come first, then the nearest relic
    const s = deep.place(e.dataset.at, .5), cx = W / 2, cy = (70 + H - low) / 2, dx = (s.x - cx) * (s.behind ? -1 : 1), dy = (s.y - cy) * (s.behind ? -1 : 1), f = Math.max(Math.abs(dx) / (cx - 30), Math.abs(dy) / (cy - 70 - 32));
    e.hidden = !s.behind && (f <= 1.06 || (s.x > 22 && s.x < W - 22 && s.y > 76 && s.y < H - 40)); if (e.hidden) continue; let x = cx + dx / f, y = cy + dy / f; if (x > W - 170 && y < 124 && !$('snare').hidden) y = 124; if (side && x < side + 24 && y < under + 26) y = under + 26;
    const hit = () => shown.some(([a, b]) => Math.hypot(a - x, b - y) < 46);
    if (hit() && e.className === 'gem') { e.hidden = true; continue; } for (let i = 0, by = x > cx ? -46 : 46; i < 3 && hit(); i++) x += by;
    shown.push([x, y]); put(e, x, y); e.firstChild.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(2)}rad)`;
  }
}
/** Draws the ruin and returns how many rooms you can step into. */
function drawRuin(p, my) {
  const deepOn = in3d(); $('deep').hidden = $('tags').hidden = $('far').hidden = !deepOn; $('board').toggleAttribute('hidden', deepOn);
  if (deepOn) return draw3d(p, my); inner.draw(null);
  const box = $('ruin').getBoundingClientRect(), ratio = Math.max(1, box.width) / Math.max(1, box.height);
  const size = sizeOf(v); let cx = 0, cy = 0, h = S * (3 * size + 2.6), w = S * (Math.sqrt(3) * (2 * size + 1) + .55);
  if (!whole) { const f = p.status === 'in' ? p.at : v.players.find(x => x.status === 'in')?.at ?? HOME; [cx, cy] = at(f); w = S * 7.4; h = S * 6.4; }
  if (whole) { // leave room for the news at the bottom, and on a low screen for the signs at the top
    const top = box.height < 400 ? 46 : 0, low = 34, u = Math.max(w / Math.max(1, box.width), h / Math.max(1, box.height - top - low));
    w = u * Math.max(1, box.width); h = u * Math.max(1, box.height); cy = u * (low - top) / 2;
  } else if (w / h < ratio) w = h * ratio; else h = w / ratio;
  const u = w / Math.max(1, box.width), tiny = S * 1.73 / u < 44; // rooms too small to tap: a tap brings you closer instead
  if (opening) { opening = false; if (whole && tiny) { whole = false; return drawRuin(p, my); } } // a deep ruin starts close up
  $('board').classList.toggle('tiny', tiny);

  let o = '';
  for (let q = -size; q <= size; q++) for (let r = -size; r <= size; r++) {
    const k = `${q},${r}`; if (ring(k) > size || v.rooms[k]) continue;
    o += `<polygon transform="${tr(k)}" points="${hex(94)}" fill="${ring(k) >= v.water ? '#1689a0' : DEPTH[ring(k)] ?? '#09262d'}" stroke="#1b6670" stroke-width="3"/>`;
  }
  const busy = k => v.players.some(t => t.status === 'in' && t.at === k), wet = k => ring(k) >= v.water;
  for (const [k, r] of Object.entries(v.rooms)) o += `<g transform="${tr(k)}">${room(r, wet(k), busy(k))}</g>`;
  if (v.pending) { const opts = v.pending.options; turned %= opts.length; o += `<g transform="${tr(v.pending.at)}"${my && !tiny ? ' class="can" data-spin' : ''}>${room({ ...v.pending, doors: opts[my ? turned : 0] })}<polygon class="spot" points="${hex(92)}" fill="none" stroke="#ff7fc4" stroke-width="10"/></g>`; }
  for (const k in v.glimpse) if (v.glimpse[k] === 'dark') o += `<polygon transform="${tr(k)}" points="${hex(92)}" fill="#0a2a30" stroke="#22525a" stroke-width="5"/>`; else o += `<g transform="${tr(k)}" opacity=".62">${room({ kind: v.glimpse[k], doors: [], n: 2 })}</g>`;
  for (const r of Object.values(v.relics)) o += `<g transform="${tr(r.at)}">${v.rooms[r.at] ? '' : '<circle r="56" fill="#ff7fc4" opacity=".2"/>'}<g transform="translate(0 ${busy(r.at) ? -30 : v.rooms[r.at]?.trap === undefined ? -8 : -20})${tiny ? ' scale(1.5)' : ''}">${gem(r.value)}${r.under?.length ? `<text x="34" y="-14" font-family="Rakkas,serif" font-size="30" fill="#fff" stroke="#3b0d28" stroke-width="6" paint-order="stroke">+${r.under.length}</text>` : ''}</g></g>`;
  const traps = Object.entries(v.rooms).filter(([, r]) => r.trap !== undefined).map(([k, r]) => `<g transform="${tr(k)}">${rattle(COLORS[r.trap], r.trap === v.me, tiny ? Math.min(2.3, .34 * u) : 1)}</g>`).join('');
  let marks = '', badges = '', reach = 0;
  for (const { d, trap, dark, loudness, why, ...w } of movesFor(p, my)) {
    reach++;
    o += `<g class="can"${tiny ? '' : ` data-dir="${d}" role="button" tabindex="0" aria-label="${why}"`} transform="${tr(w.to)}"><title>${why}</title><polygon points="${hex(94)}" fill="#0000"/><polygon class="spot" points="${hex(86)}" fill="none" stroke="${w.wall ? '#ffb199' : '#fff'}" stroke-width="8"${w.wall ? ' stroke-dasharray="18 14"' : ''}/></g>`;
    const ink = trap ? '#3b0d28' : '#ff9ad0'; // a rattle fills the noise half of the badge, so nobody walks into one unwarned
    if (!tiny) badges += `<g transform="${tr(w.to)} translate(0 -62) scale(${Math.max(1, .42 * u).toFixed(2)})"><rect x="${loudness ? -46 : -23}" y="-21" width="${loudness ? dark ? 108 : 92 : 46}" height="42" rx="12" fill="#08262c" stroke="#e2d3bd" stroke-width="2"/>${trap ? '<path d="M-6-21H34a12 12 0 0 1 12 12V9a12 12 0 0 1-12 12H-6Z" fill="#ff7fc4"/>' : ''}<text x="${loudness ? -25 : 0}" text-anchor="middle" y="11" font-family="Rakkas,Georgia,serif" font-size="34" fill="#fff">${w.cost}</text>${loudness ? `<g color="${ink}">${sign(trap ? 'rattle' : 'noise', 'x="-6" y="-12" width="24" height="24"')}</g><text x="${dark ? 38 : 31}" text-anchor="middle" y="11" font-family="Rakkas,Georgia,serif" font-size="34" fill="${ink}">${loudness}</text>` : ''}</g>`;
  }
  $('rooms').innerHTML = o;
  // Pawns stay in the page so they glide between rooms.
  const place = (id, k, dx, dy, art, sig) => { let g = $(id); if (!g) { g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.id = id; $('pawns').append(g); } const [x, y] = at(k); g.style.transform = `translate(${x + dx}px,${y + dy}px)`; if (g.dataset.sig !== sig) { g.dataset.sig = sig; g.innerHTML = art; } };
  const shared = k => v.listener === k;
  for (const t of v.players) {
    if (t.status !== 'in') { $('pawn' + t.seat)?.remove(); continue; }
    const mates = v.players.filter(x => x.status === 'in' && x.at === t.at), i = mates.indexOf(t), n = mates.length;
    place('pawn' + t.seat, t.at, n > 1 ? (i - (n - 1) / 2) * 38 : 0, shared(t.at) ? 42 : 28, thief(COLORS[t.seat], carried(t)), 'r' + carried(t));
  }
  if (v.listener) place('listener', v.listener, 0, busy(v.listener) ? -26 : 0, listener(), 'l');
  if (!whole) { // signs at the edge point to what is out of sight
    const pad = { x: 28 * u, top: 74 * u, low: (box.height < 400 ? 52 : 96) * u }, far = [], shown = []; // most important first, as in 3D
    if (v.listener) far.push([v.listener, `<g transform="scale(.42)">${listener()}</g>`, '#f4eef0', '']);
    if (p.relic || p.status !== 'in') far.push([HOME, `<g transform="scale(.8)">${sign('step', 'x="-16" y="-16" width="32" height="32" color="#f6ead6"')}</g>`, '#f6ead6', '']);
    for (const r of near(p)) far.push([r.at, `<g transform="scale(.62)">${gem()}</g>`, '#ff7fc4', r.value]);
    for (const [k, art, c, n] of far) {
      const [x, y] = at(k), dx = x - cx, dy = y - cy, rx = w / 2 - pad.x, ry = h / 2 - (dy < 0 ? pad.top : pad.low);
      const f = Math.max(Math.abs(dx) / rx, Math.abs(dy) / ry); if (f <= 1 || (Math.abs(dx) < w / 2 - 6 * u && dy > 62 * u - h / 2 && dy < h / 2 - 8 * u)) continue;
      let px = dx / f, py = dy / f; if (canSet(p, my) && px > w / 2 - 162 * u && py < 124 * u - h / 2) py = 124 * u - h / 2; // step out from behind the rattle button, and Chat
      const t = $('talk'), low = (t.offsetTop + t.offsetHeight + 24) * u - h / 2; if (t.offsetWidth && px < (t.offsetLeft + t.offsetWidth + 24) * u - w / 2 && py < low) py = low;
      const hit = () => shown.some(([a, b]) => Math.hypot(a - px, b - py) < 40 * u); if (hit() && n) continue;
      for (let i = 0, by = (px > 0 ? -42 : 42) * u; i < 3 && hit(); i++) px += by; shown.push([px, py]);
      const a = Math.atan2(dy, dx) * 180 / Math.PI;
      marks += `<g transform="translate(${(cx + px).toFixed(1)} ${(cy + py).toFixed(1)}) scale(${(u * .72).toFixed(2)})"><path transform="rotate(${a.toFixed(0)})" d="M22-11L35 0L22 11Z" fill="${c}"/><circle r="24" fill="#08262c" stroke="${c}" stroke-width="3"/>${art}${n ? `<text text-anchor="middle" y="21" font-family="Rakkas,Georgia,serif" font-size="21" fill="#fff" stroke="#3b0d28" stroke-width="5" paint-order="stroke">${n}</text>` : ''}</g>`;
    }
  }
  $('marks').innerHTML = traps + marks + badges; // over the pawns, so a thief never hides a rattle
  lookAt([cx - w / 2, cy - h / 2, w, h]);
  return reach;
}
/** The closest relics still worth a sign at the edge of the picture. */
const near = p => p.status !== 'in' || carried(p) >= MAX_RELICS ? [] : Object.values(v.relics).sort((a, b) => engine.dist(a.at, p.at) - engine.dist(b.at, p.at)).slice(0, p.relic ? 2 : 4);
const KIND = { dark: 'a dark room', plain: 'an empty room', pearls: 'loose pearls', chest: 'a chest', spring: 'a spring of clean air', chimes: 'a room full of chimes', moss: 'a mossy room', peddler: 'a peddler: cards cost 2 less here', vault: 'a relic vault' };
function line(e) {
  const you = e.seat === v.me, who = e.seat == null ? '' : you ? 'You' : v.players[e.seat].name;
  switch (e.type) {
    case 'start': return 'Play your cards, then step into the dark.';
    case 'play': return `${who} played ${e.cards.map(([id, n]) => CARDS[id].name + (n > 1 ? ` \u00d7${n}` : '')).join(', ')}`;
    case 'buy': return `${who} bought ${CARDS[e.card].name}${you ? '. It goes to your discard pile.' : ''}`;
    case 'move': return `${who} ${e.wall ? 'squeezed through a wall' : e.times > 1 ? `moved ${e.times} rooms` : 'moved'}`;
    case 'found': return `${who} found ${KIND[e.kind] ?? 'a room'}`;
    case 'pearls': case 'chest': return `${who} picked up ${many(e.n, 'pearl')}`;
    case 'chimes': return `${who} rattled the chimes`;
    case 'spring': return `${who} took a breath at the spring`;
    case 'relic': return `${who} took a relic worth ${e.value}! ${e.all > 1 ? `That makes ${e.all}. ` : ''}The Listener speeds up.`;
    case 'hurt': return e.why === 'water' ? `${who} swallowed water: ${e.n} air lost` : `The Listener caught ${you ? 'you' : who}: ${e.n} air lost`;
    case 'lost': return `${who} ran out of air`;
    case 'escaped': return `${who} got out!${e.place === 1 && v.round < sinks(v) ? ` The water starts rising in ${many(waterIn(v), 'round')}.` : ''}`;
    case 'hidden': return `The Listener lost ${you ? 'you' : who} in the water`;
    case 'hunt': return `The Listener is hunting ${you ? 'you' : who}`;
    case 'trap': return you ? 'You set a rattle. The next rival in here makes noise.' : `${who} set a rattle`;
    case 'sprung': return `${who} set off ${e.by === v.me ? 'your' : `${v.players[e.by].name}'s`} rattle: ${e.n} noise`;
    case 'cavein': return 'Part of the ruin has caved in';
    case 'dare': return `${who} met a dare: ${CARDS[e.card]?.name ?? 'a card'}`;
    case 'grab': return `${who} grabbed ${CARDS[e.card]?.name ?? 'a card'} and used it at once`;
    case 'jitters': return `${who} got the jitters`;
    case 'wake': return 'Something in the dark has woken up. It hears noise.';
    case 'water': return 'The water rises';
    default: return '';
  }
}
const BIG = ['hurt', 'lost', 'relic', 'escaped', 'wake', 'water'];
const DONE = ['play', 'buy', 'move', 'found', 'pearls', 'chest', 'chimes', 'spring', 'relic', 'dare', 'grab', 'trap', 'sprung'];
const ours = e => e.type === 'sprung' && (e.seat === v.me || e.by === v.me); // a rattle you set, or walked into
const loud = e => BIG.includes(e.type) || ((e.type === 'hunt' || e.type === 'hidden') && e.seat === v.me) || ours(e);
function drawNews(p, my) {
  // Runs of the same thing become one line: "Mags played Wade x2, Loose Change".
  const all = [];
  for (const e of v.log) {
    if (e.type === 'move' && all.at(-1)?.type === 'sprung' && all.at(-1).seat === e.seat) continue; // the rattle already says they moved
    const last = all.at(-1), same = last && last.type === e.type && last.seat === e.seat;
    if (e.type === 'play') {
      if (!same) { all.push({ ...e, cards: [[e.card, 1]] }); continue; }
      const c = last.cards.find(x => x[0] === e.card); if (c) c[1]++; else last.cards.push([e.card, 1]);
    } else if (e.type === 'move' && same && !e.wall && !last.wall) last.times++;
    else if (e.type !== 'over') all.push({ ...e, times: 1 });
  }
  // Since your last action: whatever matters, then the newest.
  const mark = all.findLastIndex(e => e.seat === v.me && DONE.includes(e.type)), since = all.slice(mark + 1);
  let pick = since.length ? since.filter((e, i) => loud(e) || i >= since.length - 2).slice(-3) : all.slice(-1);
  const tip = warn || (my && v.pending ? `You found ${KIND[v.pending.kind] ?? 'a room'}. Which way should it face?`
    : my && flooded(v, p.at) ? `The Listener can't hear you in the water.${p.swim && !v.under ? '' : ' End your turn here and you lose air.'}` : '');
  if (tip) pick = pick.filter(e => loud(e) || (e.type === 'chest' && e.seat === v.me)).slice(-1);
  const rows = pick.map(e => `<p class="${loud(e) ? 'loud' : ''}">${esc(line(e))}</p>`);
  if (tip) rows.push(`<p class="tip">${esc(tip)}</p>`);
  $('news').innerHTML = rows.join('');
  const say = tip || (pick.length ? line(pick.at(-1)) : ''); if ($('said').textContent !== say) $('said').textContent = say;
}
let calling = 0;
function announce(my) { // big words over the ruin for the moments nobody should miss
  const top = v.log.at(-1)?.id ?? 0, first = !seen; if (top < seen) seen = 0;
  const news = first ? [] : v.log.filter(e => e.id > seen && (BIG.includes(e.type) || ours(e))), yours = my && !wasMine;
  seen = top; wasMine = my;
  if (v.over || (!news.length && !yours)) return;
  const bite = news.filter(e => e.type === 'hurt' && e.seat === v.me).reduce((t, e) => t + e.n, 0);
  const said = news.map(line), snap = news.find(e => e.type === 'sprung');
  const title = bite ? `${bite} air lost` : snap ? (snap.seat === v.me ? 'It was a rattle!' : 'Your rattle went off') : yours ? 'Your turn' : said.shift().replace(/! .*|\. .*/, '');
  $('call').innerHTML = `<div class="${bite || snap?.seat === v.me ? 'ouch' : ''}"><strong>${esc(title)}</strong>${said.slice(-3).map(t => `<span>${esc(t)}</span>`).join('')}</div>`;
  clearTimeout(calling); calling = setTimeout(() => { $('call').innerHTML = ''; }, 1400 + said.length * 800);
}
function finish() {
  ending = 0; if (!v?.over) return;
  const list = [...v.players].sort((a, b) => b.score.total - a.score.total || (a.place ?? 9) - (b.place ?? 9)), w = v.players[v.winner], me = v.players[v.me];
  const again = game?.season ? '<button class="go hot" data-season>To the Dry Room</button>' : game || table?.host ? '<button class="go hot" data-again>Race again</button>' : '<span>Waiting for the host to start another race.</span>';
  $('end').innerHTML = `<svg viewBox="-46 -42 92 78" aria-hidden="true">${thief(COLORS[w.seat], w.status === 'escaped')}</svg><h2>${w.seat === v.me ? 'You won' : `${esc(w.name)} won`}</h2><p>${me.status === 'escaped' ? `You got out${me.place === 1 ? ' first' : ''} with ${many(me.score.total, 'point')}.` : `You never made it out, but kept ${many(me.score.total, 'point')}.`}</p>
  <table><tr><th>Thief</th><th>Relics</th><th>Pearls</th><th>Cards</th><th>Exit</th><th>Total</th></tr>${list.map(t => `<tr${t.seat === v.me ? ' class="me"' : ''}><td><i style="--c:${COLORS[t.seat]}"></i>${esc(t.name)}</td><td>${t.score.relic}</td><td>${t.score.pearls}</td><td>${t.score.cards}</td><td>${t.score.race}</td><td><b>${t.score.total}</b></td></tr>`).join('')}</table><div class="row">${again}${table ? '<button class="go" data-chat>Chat</button>' : ''}<button class="go" data-menu>Menu</button></div>`;
  chat.buttons(); if (!$('end').open) $('end').showModal();
}

// ---- taps
async function playAll() { // draws can add cards, so keep going until the hand is empty
  if (!game) return tellHost({ t: 'all' });
  while (game && mine() && game.players[0].hand.length) { const h = game.players[0].hand, a = first(h); let r; for (const i of [a, ...h.keys()]) { r = act(game, 0, { type: 'play', i }); if (r.state) break; } if (!r.state) break; game = r.state; } // a card that cannot be played is passed over
  show();
}
const first = h => { const i = h.findIndex(id => CARDS[id].next); return i >= 0 ? i : 0; };
document.addEventListener('click', e => {
  if (e.target.closest('#board.tiny')) { whole = false; return draw(); }
  const t = e.target.closest('[data-bots],[data-help],[data-chat],[data-close],[data-do],[data-play],[data-buy],[data-dir],[data-spin],[data-keep],[data-all],[data-shop],[data-hurry],[data-results],[data-again],[data-menu],[data-start],[data-back],[data-season]');
  if (!e.target.closest('#shop,[data-shop]')) $('shop').classList.remove('open');
  if (!t) return;
  const d = t.dataset; $('call').innerHTML = '';
  if (d.bots) race(+d.bots);
  else if ('help' in d) { openHelp(d.help); }
  else if ('chat' in d) { const over = $('end').open; if (over) $('end').close(); chat.toggle(over || undefined); }
  else if ('close' in d) t.closest('dialog').close();
  else if ('again' in d) game ? race(v.players.length - 1) : tellHost({ t: 'start' });
  else if ('season' in d) { leave(); run.open(); }
  else if ('menu' in d) leave();
  else if ('start' in d) tellHost({ t: 'start' });
  else if ('back' in d) { $('moved').close(); if (seat) connect({ t: 'rejoin', ...seat }); }
  else if ('shop' in d) $('shop').classList.toggle('open');
  else if ('hurry' in d) { hurry = true; show(); }
  else if ('results' in d) finish();
  else if (!v || !mine()) return;
  else if (d.do) send({ type: d.do });
  else if (d.play) send({ type: 'play', i: +d.play });
  else if (d.buy) { $('shop').classList.remove('open'); send({ type: 'buy', i: +d.buy }); }
  else if (d.dir) { turned = 0; send({ type: 'move', dir: +d.dir }); }
  else if ('spin' in d) { turned++; sound.play('spin'); draw(); }
  else if ('keep' in d) sound.play('settle'), send({ type: 'turn', option: turned });
  else if ('all' in d) playAll();
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.dir) { e.preventDefault(); turned = 0; send({ type: 'move', dir: +e.target.dataset.dir }); } });
$('shut').onclick = () => $('shop').classList.remove('open');
$('zoom').onclick = () => { if (deep && !flat) deep.following ? deep.overview() : deep.follow(); else { whole = !whole; draw(); } };
$('loud').value = Math.round(sound.volume * 100); $('bright').value = light;
$('loud').oninput = e => { sound.volume = e.target.value / 100; store.set('hushwater-volume', sound.volume); };
$('loud').onchange = () => sound.play('pearls');
$('bright').oninput = e => { light = +e.target.value; store.set('hushwater-light', light); if (deep) deep.light = light / 100; };
$('look').onclick = () => { flat = !flat; store.set('hushwater-flat', flat || null); fresh = true; $('rest').close(); draw(); zoomLabel(); };
$('pause').onclick = () => { $('restnote').textContent = game ? (game.over ? 'This race is over.' : 'If you leave, you can continue this race from the menu.') : 'If you leave, a bot takes your place at this table.'; $('rest').showModal(); };
// A dialog tapped outside its edges closes, except the one that says you moved.
for (const id of ['help', 'rest']) $(id).addEventListener('click', e => { if (e.target === $(id)) $(id).close(); });
$('moved').addEventListener('cancel', e => e.preventDefault());
new ResizeObserver(() => v && !$('game').hidden && draw()).observe($('ruin'));
const race = n => begin(newGame({ seed: crypto.getRandomValues(new Int32Array(1))[0], players: [{ name: 'You' }, ...['Mags', 'Old Finch', 'Pipkin'].slice(0, n).map(name => ({ name, bot: true }))] }));

// ---- online tables (only when the page comes from server/host.js)
const ONLINE = document.documentElement.hasAttribute('data-online');
function connect(hello) {
  const old = ws, sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); ws = sock; old?.close();
  sock.onopen = () => sock.send(JSON.stringify(hello));
  sock.onmessage = m => {
    if (ws !== sock) return;
    const d = JSON.parse(m.data);
    if (d.t === 'err') {
      if (d.gone) { leave(); lobbyNote(d.msg); }
      else if (v) { warn = d.msg; draw(); } else lobbyNote(d.msg);
    }
    if (d.t === 'chats') chat.load(d.lines);
    if (d.t === 'chat') chat.add(d.line);
    if (d.t === 'lobby') { table = d; keepSeat({ code: d.code, token: d.token }); if (!v) lobby(); else if ($('end').open) finish(); }
    if (d.t === 'view') { const fresh = !v || (v.over && !d.view.over); v = d.view; warn = ''; due = d.left > 0 ? Date.now() + d.left : 0; if (fresh) enter(); draw(); }
  };
  sock.onclose = e => {
    if (ws !== sock) return;
    if (e.code === 4001) { ws = null; if (!$('moved').open) $('moved').showModal(); return; } // another tab has this seat now
    if (!seat) { ws = null; if (e.code === 1000) return; return lobbyNote('The table could not be reached. Try again.'); }
    if (v) { warn = 'Connection lost. Trying again.'; draw(); } else lobbyNote('Connection lost. Trying again.');
    setTimeout(() => ws === sock && connect({ t: 'rejoin', ...seat }), 1500);
  };
}
const chat = createChat({ panel: $('chat'), peek: $('peek'), esc, colors: COLORS, blip: () => sound.play('chat'), send: text => { if (ws?.readyState !== 1) return false; ws.send(JSON.stringify({ t: 'chat', text })); return true; } });
new ResizeObserver(([e]) => { e.target.scrollTop = e.target.scrollHeight; }).observe($('chat').querySelector('ul')); // a keyboard that shrinks the page must not hide the newest line
const lobbyNote = t => { $('lobby').hidden = false; $('lobby').innerHTML = `<p class="note">${esc(t)}</p>`; };
function lobby() {
  $('lobby').hidden = false; $('online').hidden = $('solo').hidden = $('resume').hidden = true;
  $('lobby').innerHTML = `<span>Table code</span><strong>${esc(table.code)}</strong><p>Friends open this page and type the code to join.</p><ul>${table.seats.map((n, i) => `<li><i style="--c:${COLORS[i]}"></i>${esc(n)}</li>`).join('')}</ul>${table.host ? (table.seats.length < 2 ? '<p>If nobody joins, you will race a bot.</p>' : '') : '<p>Waiting for the host to start.</p>'}<div class="row">${table.host ? '<button type="button" class="go hot" data-start>Start the race</button>' : ''}<button type="button" class="go" data-chat>Chat</button><button type="button" class="plain" data-menu>Leave table</button></div>`;
  chat.buttons();
}
function offerResume() {
  let saved = store.get('hushwater-race-3');
  try { if (saved && (saved.over || !viewFor(saved, 0).players[0].hand)) saved = null; } catch { saved = null; } // from an older version
  $('resume').hidden = !saved; $('resume').onclick = () => begin(saved);
}
const run = seasonRun({ page: $('menu'), row: $('seasonmenu'), screen: $('season'), begin, toMenu: leave });
$('scene').innerHTML = scene(); in3d();
const openHelp = createHelp($('help'), look);
offerResume();
if (ONLINE) {
  $('online').hidden = false; $('nick').value = store.get('hushwater-name') ?? '';
  const name = () => { const n = $('nick').value.trim() || 'Thief'; store.set('hushwater-name', n); return n; };
  $('host').onclick = () => connect({ t: 'host', name: name() });
  const join = () => { const code = $('code').value.trim().toUpperCase(); if (code.length < 4) { lobbyNote('Type the 4-letter table code first.'); return $('code').focus(); } connect({ t: 'join', code, name: name() }); };
  $('online').onsubmit = e => { e.preventDefault(); join(); };
  if (seat) connect({ t: 'rejoin', ...seat });
}
