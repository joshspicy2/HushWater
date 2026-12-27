// The Dry Room: the screen between the races of a season, and the season's row in the menu.
// The rules are in src/season.js. This file draws, listens and remembers.
import { CARDS, STARTERS, cardLines } from './src/cards.js';
import { RACES, MIN_DECK, MAX_DECK, DEPTHS, PERKS, newSeason, startRace, recordRace, leaveHideout, reviveSeason, standings, refusal, sorted, sizeProblem, belongs } from './src/season.js';
import { COLORS, sign, thief } from './art.js';

const SEASON = 'hushwater-season', RACE = 'hushwater-season-race-2', RIVALS = ['Mags', 'Old Finch', 'Pipkin'];
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const nth = p => ['1st', '2nd', '3rd', '4th'][p] ?? '';
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, x) => { try { x == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(x)); } catch { /* private mode: the season lasts until the page closes */ } };

const drip = '<svg viewBox="0 0 24 24" aria-hidden="true" class="sign"><path d="M12 2Q19 11 19 15.5A7 7 0 0 1 5 15.5Q5 11 12 2Z" fill="currentColor"/><path d="M8.6 15.5a3.6 3.6 0 0 0 3 3.6" stroke="#0006" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
/** Everyone's coat on the line, dripping into a row of pots. */
function coats(thieves) {
  const gap = 300 / thieves.length;
  return `<svg viewBox="0 0 360 150" aria-hidden="true"><path d="M-600 -60H960V8H-600Z" fill="#0b3138"/><path d="M-600 8H960" stroke="#1b5963" stroke-width="3"/><path d="M-600 126H960V400H-600Z" fill="#0b3138"/><path d="M-600 126H960" stroke="#1b5963" stroke-width="3"/>
  <path d="M-600 24Q180 40 960 24" fill="none" stroke="#e2d3bd" stroke-width="3"/>${thieves.map((t, i) => {
    const x = 30 + gap * (i + .5), wet = i * .7;
    return `<g transform="translate(${x.toFixed(0)} 31)${thieves.length > 3 ? ' scale(.86 1)' : ''}"><path d="M-9 3Q-30 6-40 34L-28 40L-21 28Q-20 46-25 64Q0 72 25 64Q20 46 21 28L28 40L40 34Q30 6 9 3Q0 11-9 3Z" fill="${COLORS[i]}" stroke="#16201f" stroke-width="4" stroke-linejoin="round"/><path d="M0 9V67" stroke="#16201f" stroke-width="3"/><path d="M-7-5V7M7-5V7" stroke="#8a5434" stroke-width="5" stroke-linecap="round"/><circle cx="6" cy="28" r="2.2" fill="#16201f"/><circle cx="6" cy="44" r="2.2" fill="#16201f"/><path class="s-fall" style="animation-delay:-${wet}s" d="M-10 70q5 7 0 10q-5-3 0-10M12 71q4 6 0 9q-4-3 0-9" fill="#7fd3dd"/><path d="M-20 88H20L15 104H-15Z" fill="#a8683a" stroke="#3d2718" stroke-width="4" stroke-linejoin="round"/><path d="M-16 90H16" stroke="#7fd3dd" stroke-width="4" stroke-linecap="round"/></g>`; }).join('')}</svg>`;
}
// The same signs and colours the race uses.
const look = c => c.pearl ? ['pearl', '#8a4a74'] : c.shove || c.rivals || c.toss ? ['trick', '#8f3b2a'] : c.air ? ['air', '#935620'] : c.hush ? ['hush', '#2f6b4f'] : c.step ? ['step', '#22616e'] : ['deck', '#4d4a7a'];
const GIVES = { pearls: ['pearl', '#8a4a74'], quiet: ['hush', '#2f6b4f'], steps: ['step', '#22616e'], cards: ['deck', '#4d4a7a'] };
const perkOf = id => PERKS.find(p => p.id === id);
const nameOf = o => o.type === 'perk' ? perkOf(o.id).name : CARDS[o.id].name;
const KIND = { add: 'Add to your deck', perk: 'Next race only' };

function offer(t, picks, i) {
  const o = t.offers[i], on = picks.includes(i), why = on ? '' : refusal(t, picks, i);
  const [k, tint] = o.type === 'perk' ? GIVES[Object.keys(perkOf(o.id).gives)[0]] : look(CARDS[o.id]);
  const lines = o.type === 'perk' ? [perkOf(o.id).text] : cardLines(o.id);
  return `<button type="button" class="card s-offer s-${o.type}" style="--k:${tint}" data-offer="${i}" aria-pressed="${on}"${why ? ' disabled' : ''}><span class="s-kind">${on ? 'Picked' : KIND[o.type]}</span><span class="top">${sign(k)}<span>${esc(nameOf(o))}</span>${o.type !== 'perk' && CARDS[o.id].crew ? '<em>Crew</em>' : ''}</span><ul>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul><span class="cost"><span>${many(o.price, 'drip')}</span>${why ? `<span class="short">${esc(why)}</span>` : o.type === 'add' && CARDS[o.id].glory ? `<span>${many(CARDS[o.id].glory, 'point')}</span>` : ''}</span></button>`;
}
const chip = o => `<li class="s-${o.type}">${esc(nameOf(o))}</li>`;
function table(s) {
  return `<table class="s-table"><thead><tr><th>Thief</th><th>Last race</th><th>Points</th></tr></thead><tbody>${standings(s).map(i => {
    const t = s.thieves[i], got = t.bot && s.phase === 'hideout' ? t.bought ?? [] : [];
    return `<tr${i ? '' : ' class="me"'}><td><i style="--c:${COLORS[i]}"></i><b>${esc(t.name)}</b>${got.length ? `<ul aria-label="Took from the stall">${got.map(chip).join('')}</ul>` : ''}</td><td>${t.last ? `${nth(t.last.place)} <small>+${t.last.points}</small>` : ''}</td><td><b>${t.points}</b></td></tr>`; }).join('')}</tbody></table>`;
}
const WHY = [['race', 'for racing'], ['out', 'for getting out'], ['win', 'for winning'], ['behind', 'for trailing in the season']];
function wrung(t) {
  const p = t.last.pay ?? {}, sum = Object.values(p).reduce((a, b) => a + b, 0);
  return `You came ${nth(t.last.place)}. Your coat wrung out <b>${many(sum, 'drip')}</b>: ${WHY.filter(([k]) => p[k]).map(([k, w]) => `${p[k]} ${w}`).join(', ')}.`;
}
const isStarter = id => STARTERS.some(c => c.id === id);
/** Your whole deck, one row for each kind of card, with buttons to throw copies out and take them back. */
function satchel(t, trash) {
  const n = {}, out = {}, fresh = {}, add = (o, ids) => { for (const id of ids) o[id] = (o[id] ?? 0) + 1; }; add(n, t.deck); add(out, trash); add(fresh, t.fresh);
  const rows = Object.keys(n).sort((a, b) => !!fresh[b] - !!fresh[a] || isStarter(a) - isStarter(b) || CARDS[a].name.localeCompare(CARDS[b].name));
  return `<ul class="s-sort">${rows.map(id => {
    const c = CARDS[id], [k, tint] = look(c), keep = n[id] - (out[id] ?? 0);
    return `<li class="${keep ? '' : 's-out'}" style="--k:${tint}">${sign(k)}<div><b>${esc(c.name)}</b>${fresh[id] ? '<em>New</em>' : ''}<small>${esc(cardLines(id).join('. '))}</small></div><div class="s-step"><button type="button" data-out="${id}" aria-label="Trash one ${esc(c.name)}"${keep ? '' : ' disabled'}>&minus;</button><span aria-label="Keeping ${keep} of ${n[id]}">${keep}<small>/${n[id]}</small></span><button type="button" data-back-in="${id}" aria-label="Keep one more ${esc(c.name)}"${out[id] ? '' : ' disabled'}>+</button></div></li>`; }).join('')}</ul>`;
}

/**
 * Draws the season's screen into `container`.
 * onRace(picks, trash) sets off for the next race with the picked offers, without the trashed cards; onMenu() leaves; onNew(bots) starts another season.
 * Nothing is spent or thrown out until onRace, so all of it can be taken back. Returns { destroy }.
 */
export function mount(container, { season, onRace, onMenu, onNew }) {
  let picks = [], trash = [];
  const me = season.thieves[0], done = season.phase === 'done', stop = new AbortController();
  const order = standings(season), first = order[0], shop = season.phase === 'hideout';
  const title = !done ? 'The Dry Room' : first === 0 ? 'You won the season' : `${season.thieves[first].name} won the season`;
  const intro = done ? (first === 0 ? `${many(me.points, 'point')} from ${RACES} races. The best peg on the line is yours.` : `You finished ${nth(order.indexOf(0))} with ${many(me.points, 'point')}. Every coat dries out in the end.`)
    : shop ? wrung(me) : `Race ${season.race} of ${RACES} is next.`;
  container.innerHTML = `<div class="s-top${done ? ' s-done' : ''}">${done ? `<svg viewBox="-46 -42 92 78" aria-hidden="true">${thief(COLORS[first], true)}</svg>` : coats(season.thieves)}</div>
  <div class="s-page"><section class="s-side"><p class="s-count">${done ? 'Season over' : shop ? `Race ${season.race} of ${RACES} is over` : 'Season'}</p><h1 tabindex="-1">${esc(title)}</h1><p>${intro}</p>${table(season)}
    ${shop ? `<p class="s-note">${`${DEPTHS[season.race] > DEPTHS[season.race - 1] ? 'The next ruin goes deeper. ' : ''}${season.race + 1 === RACES ? 'It is the last race, and counts double.' : 'The last race counts double.'}`}</p>` : ''}</section>
  ${shop ? '<section class="s-main"><h2>Your satchel</h2><p class="s-size"></p><div class="s-mine"></div><h2 id="s-stall">The stall</h2><p>Spend your drips. Nothing is final until you set off.</p><div class="s-offers" role="group" aria-labelledby="s-stall"></div></section>' : ''}</div>
  <div class="s-bar"><p class="s-purse" role="status"></p><button type="button" class="plain" data-s-menu>Menu</button>${done ? '<button type="button" class="go hot" data-s-new>New season</button>' : `<button type="button" class="go hot" data-s-go>Start race ${season.race + (shop ? 1 : 0)}</button>`}</div>`;
  const at = q => container.querySelector(q);
  function draw() {
    if (!shop) return;
    const spent = picks.reduce((n, i) => n + me.offers[i].price, 0), size = sorted(me.deck, trash).length + picks.filter(i => me.offers[i].type === 'add').length, bad = sizeProblem(size);
    at('.s-offers').innerHTML = me.offers.map((_, i) => offer(me, picks, i)).join('');
    at('.s-mine').innerHTML = satchel(me, trash);
    at('.s-size').innerHTML = `${me.last.out ? me.fresh.length ? `You got out with ${many(me.fresh.length, 'new card')}.` : 'You got out with the deck you took in.' : 'You ran out of air, so the cards you bought are still down there.'} Your satchel holds ${MIN_DECK} to ${MAX_DECK} cards. Trash what you don't want.`;
    at('.s-purse').innerHTML = `<b>${drip}${many(me.drips - spent, 'drip')}</b><span${bad ? ' class="short"' : ''}>${bad || `${size} cards packed`}</span>`;
    at('[data-s-go]').disabled = !!bad;
  }
  container.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !container.contains(b)) return;
    if (b.dataset.offer) {
      const i = +b.dataset.offer; picks = picks.includes(i) ? picks.filter(k => k !== i) : [...picks, i];
      draw(); at(`[data-offer="${i}"]`)?.focus({ preventScroll: true });
    } else if (b.dataset.out || b.dataset.backIn) {
      const id = b.dataset.out ?? b.dataset.backIn, dir = b.dataset.out ? 'out' : 'back-in';
      if (b.dataset.out) trash.push(id); else trash.splice(trash.indexOf(id), 1);
      draw(); const same = at(`[data-${dir}="${id}"]`); (same?.disabled ? at(`[data-${dir === 'out' ? 'back-in' : 'out'}="${id}"]`) : same)?.focus({ preventScroll: true });
    } else if ('sGo' in b.dataset) onRace?.(picks, trash);
    else if ('sNew' in b.dataset) onNew?.(season.thieves.length - 1);
    else if ('sMenu' in b.dataset) onMenu?.();
  }, { signal: stop.signal });
  draw(); scrollTo(0, 0); at('h1').focus({ preventScroll: true });
  return { destroy() { stop.abort(); container.innerHTML = ''; } };
}

/**
 * Runs a season for main.js. `page` is the menu, `row` the place in it for the season buttons, `screen` the Dry Room.
 * begin(game) puts a race on screen; toMenu() goes back to the menu and must call refresh().
 */
export function seasonRun({ page, row, screen, begin, toMenu }) {
  let season = reviveSeason(read(SEASON)), shown = null, asking = false;
  const save = s => { season = s; write(SEASON, s); };
  const close = () => { shown?.destroy(); shown = null; screen.hidden = true; };
  function start(bots) {
    save(newSeason({ seed: crypto.getRandomValues(new Int32Array(1))[0], thieves: [{ name: 'You' }, ...RIVALS.slice(0, bots).map(name => ({ name, bot: true }))] }));
    write(RACE, null); go();
  }
  function go() {
    close(); let g = read(RACE);
    try { if (!belongs(season, g) || g.over) g = null; } catch { g = null; }
    begin(g ?? startRace(season));
  }
  function open() { // wherever the season had got to
    if (!season) return;
    if (season.phase === 'race') return go();
    close(); page.hidden = true; screen.hidden = false;
    shown = mount(screen, { season, onRace: (picks, trash) => { save(leaveHideout(season, picks, trash)); go(); }, onMenu: toMenu, onNew: start });
  }
  function refresh() {
    close(); const on = season && season.phase !== 'done', at = on && (season.phase === 'race' ? season.race : season.race + 1);
    row.innerHTML = on && !asking ? `<span>Your season, race ${at} of ${RACES}</span><button type="button" class="go" data-r="on">Continue the season</button><button type="button" class="plain" data-r="ask">Start over</button>`
      : `<span>${on ? 'Drop this season and start again against' : `Or a season of ${RACES} races, where the deck you escape with comes home`}</span>${[1, 2, 3].map(n => `<button type="button" class="go" data-r="${n}" aria-label="Season against ${many(n, 'bot')}">${many(n, 'bot')}</button>`).join('')}${on ? '<button type="button" class="plain" data-r="back">Keep it</button>' : ''}`;
  }
  row.addEventListener('click', e => {
    const r = e.target.closest('[data-r]')?.dataset.r; if (!r) return;
    if (r === 'on') return open();
    asking = r === 'ask'; if (+r) return start(+r);
    refresh(); row.querySelector('button').focus();
  });
  refresh();
  return {
    open, refresh,
    /** Call after every change to a season race: saves it, and counts it once it is over. */
    keep(game) { if (game.over) { if (belongs(season, game)) save(recordRace(season, game)); write(RACE, null); } else write(RACE, game); },
  };
}
