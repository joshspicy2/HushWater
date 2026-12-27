// How to play, the full rules and every card. Numbers and card text are read from the rules, so they can't go out of date.
import * as E from './src/engine.js';
import { CARDS, STARTERS, MARKET, cardLines } from './src/cards.js';
import * as S from './src/season.js';
import { room, sign, gem } from './art.js';

const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`, or = a => a.length < 2 ? `${a}` : `${a.slice(0, -1).join(', ')} or ${a.at(-1)}`;
const list = (tag, items) => `<${tag}>${items.map(x => `<li>${x}</li>`).join('')}</${tag}>`;
const pic = kind => `<svg viewBox="-104 -104 208 208" aria-hidden="true">${room({ kind, doors: [0, 2, 4], n: 3 })}${kind === 'vault' ? gem() : ''}</svg>`;
const START = STARTERS.map(c => `${c.copies} ${c.name}`).join(', '), OUT = E.RACE.filter(Boolean);

const steps = () => `<p class="lead">You are a thief in a sinking ruin. Find a relic, carry it home, and finish with the most points.</p>` + list('ol', [
  '<b>Play your cards.</b> Tap a card in your hand, or tap Play all. Cards give you steps to move, pearls to spend and hush to stay quiet.',
  '<b>Look around.</b> Dark shapes are rooms nobody has opened. From next door you can spot pearls and springs, because they shine. Pink gems at the edge of the picture point to relics. Drag to look, pinch or scroll to zoom, and tap Follow me to come back.',
  '<b>See it through your thief\'s eyes.</b> Tap First person to stand in the ruin, and From above to come back. Drag or tap the arrows to turn. A number on an arrow counts the ways to go on that side. The small map keeps the way you face at the top.',
  '<b>Tap a glowing room to move.</b> The number is its cost in steps. The pink number is the noise you will make.',
  '<b>Open new rooms.</b> Walk into the dark, tap Turn room until the doorways suit you, then tap Keep it. Whoever opens a room gets first pick of what is inside.',
  '<b>Buy better cards.</b> Tap Market and spend pearls. Most new cards go to your discard pile and turn up in your hand later.',
  '<b>End your turn.</b> You drop your hand and draw a new one. Spare steps are lost, but pearls are kept.',
  '<b>Stay quieter than the others.</b> After every round the Listener creeps toward the noisiest thief. If it catches you, you lose air.',
  '<b>Take a relic.</b> Stand on it and tap Take the relic. That is loud, and it makes the Listener faster.',
  `<b>Run home or get greedy.</b> You can carry up to ${E.MAX_RELICS}, but each extra one makes you louder.`,
  '<b>Get out.</b> Walk back to the Landing, where you started, and tap Get out. The first thief out gets a big bonus, and the water comes for everyone else.',
]) + `<h3>Good to know on your first race</h3>` + list('ul', [
  'Watch your air. At 0 you are lost.',
  'Go for one relic first. Think about a second one when you are holding it.',
  'The way home takes about as many steps as the way in. Turn back before the water does.',
  'Hush cards are best played after a noisy move.',
]);

const rules = () => [
  ['Winning', list('ul', [
    'You need a relic to get out. Without one, the Landing won\'t let you go.',
    'The race ends when every thief is out or lost. The most points wins. If two are level, the one who got out first wins.',
    `<b>If you get out</b> you score your relics, 1 for each pearl, the points on cards you gained in this race and still have, and ${OUT.join(', ')} for getting out first, second or third. The fourth gets nothing extra.`,
    '<b>If you run out of air</b> you score half your pearls, rounded down, and your card points. Your relics fall where you stood, and anyone can take them.',
  ])],
  ['Your turn', list('ul', [
    'Do things in any order and as often as you like: play cards, move, open chests, buy cards, set rattles.',
    `You start with ${START}. You draw ${E.HAND} cards a turn. When your deck runs out, your discard pile is shuffled into a new one.`,
    'Pearls, noise and quiet carry over to your next turn. Spare steps, unplayed cards and "this turn" effects don\'t.',
    'Thieves who go later in the round start with 1 to 3 pearls, to make it fair.',
  ])],
  ['Moving', list('ul', [
    'Going through a doorway costs 1 step.',
    'Walking into an unopened room costs the same, and adds 1 noise.',
    'Squeezing through a wall costs 2 steps instead of 1, and adds 2 noise.',
    'Hurrying is loud: from your fifth room in one turn, each makes 1 extra noise.',
    'Rooms nobody has opened are dark. Relics always show. Pearls and springs shine, so you spot them once you have stood next door. Chests, chimes, moss and peddlers stay a surprise until you open the room.',
    'A noise number with a + means the room is dark, and could be louder than that.',
  ])],
  ['What rooms do', '<ul class="rooms">' + [
    ['pearls', 'Loose pearls', '2 pearls for the first thief in, or 3 if the room is 3 or more rooms from the Landing.'],
    ['chest', 'Chest', '1 step and 1 noise to open. Holds 2 to 4 pearls, and 1 more if it is 3 or more rooms out. Opens once.'],
    ['spring', 'Spring', `Gives you 1 air, once per thief. You can't hold more than ${E.MAX_AIR}, so if you are full it waits for you.`],
    ['chimes', 'Chimes', 'Make 2 noise every time you walk in.'],
    ['moss', 'Moss', 'Hush 1 every time you walk in.'],
    ['peddler', 'Peddler', 'Cards cost 2 pearls less while you stand here, but never less than 1.'],
    ['vault', 'Relic vault', 'Where the relics lie.'],
  ].map(([k, n, t]) => `<li>${pic(k)}<div><b>${n}</b> ${t}</div></li>`).join('') + '</ul>'],
  ['Relics', list('ul', [
    `The best relics lie on the outer edge and are worth ${or(E.RELIC_WORTH.rim)}. There is one more of them than there are thieves.`,
    `One ring further in lies a lesser relic for each thief, worth ${or(E.RELIC_WORTH.inner)}.`,
    'Taking a relic costs no step but makes 3 noise, and the Listener moves 1 room further each round from then on.',
    `You can carry ${E.MAX_RELICS}. Each one past the first adds 1 noise to every move.`,
  ])],
  ['Noise and hush', list('ul', [
    'Noise stays with you, turn after turn, until you hush it, throw it onto a rival with a card, or get caught.',
    `Hush takes noise away. Hush you don't need is saved as quiet, up to ${E.MAX_QUIET}, and soaks up your next noise. It keeps until you need it.`,
    `Noise stops at ${E.NOISE_CAP}. Go past that and a doorway near you caves in, at most once a turn. You can still squeeze through.`,
  ])],
  ['The Listener', list('ul', [
    `It wakes at the end of round ${E.WAKES}, in an open room far from everyone, and starts hunting a round later.`,
    'At the end of each round it heads for the noisiest thief. If two are level, it picks the nearer. If nobody has any noise, it stays put.',
    'It moves 1 room a round at first, 1 more for each relic taken, and never more than 4. It slides through walls but only enters open rooms.',
    `If it reaches you, you lose ${E.CATCH} air, your noise drops to 0, and a Jitters card goes into your discard pile. Then it slips off to a far room.`,
    'It only catches the thief it is hunting. It passes everyone else by.',
  ])],
  ['Air and water', list('ul', [
    `You start with ${E.MAX_AIR} air.`,
    `The water starts to rise in round ${E.WATER_START}, or ${E.WATER_WARNING} rounds after the first thief gets out if that is sooner. It takes the outer ring first, then one more ring every ${E.WATER_EVERY} rounds.`,
    `End your turn in a flooded room and you lose ${E.DROWN} air. Walking through one is safe.`,
    `In a flooded room the Listener can't hear you, chimes are silent, and opening a chest takes no step, makes no noise and gives ${E.AFLOAT} extra pearls.`,
    'The Landing floods last. From the round after that, the water takes 1 more air each round, and no card can stop you drowning.',
  ])],
  ['Rattles', list('ul', [
    `You have ${E.TRAPS} each race. Set one in the room you are in for 1 step. The next rival to walk in makes ${E.RATTLE_NOISE} noise.`,
    'Your own never go off under you. Each rattle is in its owner\'s colour, and a pink badge warns you before you walk into a rival\'s.',
    'You can\'t set one on the Landing, in a flooded room, or where there already is one. Water washes them away.',
  ])],
  ['The Market', list('ul', [
    'Five cards are for sale, and you can buy from anywhere on your turn. A sold card is replaced at once.',
    '<b>Use now</b> cards work the moment you buy them and never join your deck.',
    '<b>Dares</b> are free if you meet their condition right now. One a turn.',
    '<b>Crew</b> cards do more if you already played another crew card this turn.',
    '<b>Cards that stay in play</b> repeat at the start of every turn.',
    '<b>Jitters</b> come from being caught. Each one in your hand makes 1 noise, played or not. Some cards can remove them, or Wades, from your hand or discard pile.',
  ])],
  ['Seasons', list('ul', [
    `A season is ${S.RACES} races against the same bots. Places are worth 5, 3, 2 and 1 points, and the last race counts double. If two end level, the better finish in the last race wins.`,
    'Get out and your whole deck comes home, with everything you bought. Only Jitters stay behind. Run out of air and you keep only the deck you took in.',
    'Old cards don\'t score again. Only cards gained in a race count toward it.',
    `Between races you sort your deck in the Dry Room. Trash what you like for free, but set off with ${S.MIN_DECK} to ${S.MAX_DECK} cards. If you come home with fewer, free ${CARDS.wade.name} cards fill the gap.`,
    `You earn drips for racing (${S.PAY.race}), getting out (${S.PAY.out}), winning (${S.PAY.win}) and trailing in the season (up to ${S.PAY.behind}). Spend them on cards, or on help for the next race. What you don't spend is kept.`,
    'Later ruins go deeper, and the Listener starts faster.',
  ])],
  ['Playing with friends', list('ul', [
    'One of you opens a table and shares the 4-letter code. Up to four can play, and nobody new can join once the race starts. If you start alone, you race a bot.',
    'Tap Chat to talk, before and during the race. Only people at your table can see it, and it is gone when the table closes.',
    'If someone loses their connection, the race waits up to 45 seconds, then a bot plays for them until they come back.',
    'If someone picks Leave the race, a bot takes their place for good.',
    'Take too long while others wait and a bot finishes your turn. You are back in on your next one.',
  ])],
].map(([h, body], i) => `<details${i ? '' : ' open'}><summary>${h}</summary>${body}</details>`).join('');

const cards = look => {
  const line = c => { const [k, tint] = look(c); return `<li style="--k:${tint}">${sign(k)}<div><b>${c.name}</b> ${cardLines(c.id).join('. ')}.${c.cost || c.glory ? `<small>${[c.cost ? `Costs ${many(c.cost, 'pearl')}` : '', c.glory ? `worth ${many(c.glory, 'point')}` : ''].filter(Boolean).join(', ')}</small>` : ''}</div></li>`; };
  const set = (h, all) => all.length ? `<h3>${h}</h3><ul class="cards">${[...all].sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name)).map(line).join('')}</ul>` : '';
  const deck = MARKET.filter(c => !c.grab && !c.dare);
  return '<p class="lead">Every card in the game. The points only count if you gain the card during the race.</p>' + set('Your starting deck', STARTERS) + set('Market: join your deck', deck) + set('Market: use now', MARKET.filter(c => c.grab)) + set('Market: dares', MARKET.filter(c => c.dare)) + set('From the Listener', [CARDS.jitters]);
};

const TABS = [['how', 'How to play', steps], ['rules', 'Rules', rules], ['cards', 'Cards', cards]];
/** Fills the help window. Returns open(tab). look(card) gives a card's sign and colour. */
export function createHelp(box, look) {
  box.innerHTML = `<header><div role="tablist" aria-label="Help">${TABS.map(([id, name]) => `<button type="button" role="tab" id="tab-${id}" aria-controls="page-${id}" data-tab="${id}">${name}</button>`).join('')}</div></header>
  ${TABS.map(([id, , make]) => `<section role="tabpanel" id="page-${id}" aria-labelledby="tab-${id}" tabindex="0">${make(look)}</section>`).join('')}<footer><button class="go" data-close>Got it</button></footer>`;
  const pick = tab => { for (const [id] of TABS) { const b = box.querySelector(`#tab-${id}`), here = id === tab; b.setAttribute('aria-selected', here); b.tabIndex = here ? 0 : -1; box.querySelector(`#page-${id}`).hidden = !here; } };
  box.querySelector('[role=tablist]').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) pick(t.dataset.tab); });
  box.querySelector('[role=tablist]').addEventListener('keydown', e => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!by) return; e.preventDefault();
    const i = TABS.findIndex(([id]) => id === document.activeElement?.dataset.tab), id = TABS[(i + by + TABS.length) % TABS.length][0]; pick(id); box.querySelector(`#tab-${id}`).focus();
  });
  pick('how');
  return tab => { const id = TABS.some(t => t[0] === tab) ? tab : 'how'; pick(id); if (!box.open) box.showModal(); box.querySelector(`#page-${id}`).scrollTop = 0; box.querySelector(`#tab-${id}`).focus(); };
}
