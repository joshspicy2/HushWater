// Every sound in Hushwater, made on the spot from tones and noise. There are no recordings and no music files.
// Nothing plays until the first tap, because browsers insist on that.
const rand = (a, b) => a + Math.random() * (b - a);

export function createSound({ volume = .7 } = {}) {
  let ac = null, out, fx, wet, hiss, legs, level = volume, near = { rooms: 99, pan: 0, hunting: false }, timers = [], quiet = false, ahead = 0; // ahead: seconds to hold a sound back, on the audio clock, so a slow picture never bunches them up

  function start() {
    if (ac) { if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {}); return; }
    const AC = window.AudioContext ?? window.webkitAudioContext; if (!AC) return;
    try { ac = new AC(); } catch { return; }
    out = ac.createGain(); out.gain.value = level ** 1.6; const press = ac.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; out.connect(press).connect(ac.destination); fx = ac.createGain(); fx.gain.value = 2; fx.connect(out); // fx: everything but the swamp's hum
    // One second of noise to cut every rough sound from, and the echo of a big wet stone room.
    hiss = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const h = hiss.getChannelData(0); for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
    const n = Math.floor(ac.sampleRate * 2.6), room = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = room.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { const x = i / n; low += ((Math.random() * 2 - 1) - low) * (.55 - x * .42); d[i] = low * (1 - x) ** 3.2 * (i < 700 ? i / 700 : 1); } }
    const echo = ac.createConvolver(); echo.buffer = room; wet = ac.createGain(); wet.gain.value = .9; wet.connect(echo).connect(fx);
    legs = ac.createStereoPanner?.() ?? ac.createGain(); legs.connect(fx); legs.connect(wet);
    swamp(); if (ac.state !== 'running') ac.resume().catch(() => {});
  }
  const live = () => ac && ac.state === 'running' && level > 0 && !quiet;

  // ---- the two building blocks
  /** A tone that slides from one pitch to another and dies away. */
  function tone(from, to, long, loud, { type = 'sine', at = 0, attack = .006, echo = .4, into = fx, wobble = 0 } = {}) {
    const t = ac.currentTime + ahead + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + long);
    if (wobble) { const w = ac.createOscillator(), d = ac.createGain(); w.frequency.value = wobble; d.gain.value = from * .05; w.connect(d).connect(o.frequency); w.start(t); w.stop(t + long + .1); }
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + long); o.connect(g); send(g, into, echo); o.start(t); o.stop(t + long + .05);
  }
  /** A puff of noise through a filter that slides: footsteps, splashes, falling stone. */
  function puff(from, to, long, loud, { type = 'bandpass', q = 1, at = 0, attack = .004, echo = .35, into = fx } = {}) {
    const t = ac.currentTime + ahead + at, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = hiss; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + long);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + long); s.connect(f).connect(g); send(g, into, echo); s.start(t, Math.random() * .8); s.stop(t + long + .05);
  }
  function send(g, into, echo) { g.connect(into); if (echo && into === fx) { const e = ac.createGain(); e.gain.value = echo; g.connect(e).connect(wet); } }

  // ---- the swamp, always there
  function swamp() {
    const bed = ac.createBufferSource(), low = ac.createBiquadFilter(), g = ac.createGain(), slow = ac.createOscillator(), depth = ac.createGain();
    const long = ac.createBuffer(1, ac.sampleRate * 6, ac.sampleRate), d = long.getChannelData(0); let x = 0; for (let i = 0; i < d.length; i++) { x = (x + (Math.random() * 2 - 1) * .02) / 1.02; d[i] = x * 3.2; } const fade = 4000; for (let i = 0; i < fade; i++) d[i] = d[i] * i / fade + d[d.length - fade + i] * (1 - i / fade);
    bed.buffer = long; bed.loop = true; bed.loopEnd = (d.length - fade) / ac.sampleRate; low.type = 'lowpass'; low.frequency.value = 260; g.gain.value = .085; slow.frequency.value = .07; depth.gain.value = .03; slow.connect(depth).connect(g.gain); bed.connect(low).connect(g).connect(out); bed.start(); slow.start();
    const again = (f, a, b) => { const go = () => { if (live()) f(); timers.push(setTimeout(go, rand(a, b))); if (timers.length > 40) timers = timers.slice(-8); }; timers.push(setTimeout(go, rand(a, b) / 2)); };
    again(() => { const p = rand(700, 1500); tone(p, p * 1.7, .09, rand(.02, .06), { echo: 1.5 }); if (Math.random() < .3) tone(p * 1.1, p * 1.9, .07, .03, { at: .13, echo: 1.5 }); }, 900, 4200); // drips
    again(() => { for (let i = 0; i < 3 + Math.random() * 4; i++) tone(rand(90, 150), rand(200, 330), .1, .05, { at: i * rand(.07, .15), echo: .5 }); }, 5000, 13000); // bubbles
    again(() => { const p = rand(62, 92); for (let i = 0; i < 2 + Math.random() * 2; i++) tone(p, p * .82, .32, .035, { type: 'sawtooth', at: i * .42, attack: .05, wobble: 27, echo: .9 }); }, 14000, 38000); // something croaks
    again(() => tone(rand(150, 210), rand(95, 130), 3.2, .018, { type: 'triangle', attack: 1.4, wobble: 4, echo: 1.6 }), 21000, 52000); // a far-off groan
    crawl(); heart();
  }
  // The Listener: dry clicks that come faster and louder the closer it is, from the side it is on.
  function crawl() {
    const r = near.rooms, close = Math.max(0, 1 - (r - .5) / 5.5);
    if (live() && close > 0) { if (legs.pan) legs.pan.value = Math.max(-.9, Math.min(.9, near.pan)); const n = near.hunting ? 5 : 2 + Math.round(close * 2); for (let i = 0; i < n; i++) puff(rand(1900, 3600), rand(900, 1500), .028, close ** 2 * rand(.12, .3) + .004, { q: 5, at: i * rand(.045, .08), attack: .001, into: legs }); }
    timers.push(setTimeout(crawl, near.hunting ? 420 : 500 + (1 - close) * 1900 + Math.random() * 500));
  }
  function heart() { if (live() && near.rooms < 2.3) { tone(62, 38, .16, .42, { echo: 0 }); tone(54, 34, .2, .32, { at: .2, echo: 0 }); } timers.push(setTimeout(heart, near.rooms < 1.3 ? 640 : 980)); }

  // ---- things that happen
  const PLAY = {
    /** A card slapped on stone, then a hint of what it does. */
    card: c => {
      puff(3400, 1100, .08, .42, { q: .7, echo: .2 }); tone(190, 95, .09, .22, { echo: .2 }); if (!c) return; const at = .06;
      if (c.step) puff(520, 240, .12, .3, { at });
      if (c.pearl) tone(2050, 2040, .3, .075, { at, echo: .8 });
      if (c.hush) puff(5200, 1400, .5, .13, { at, q: .5, attack: .08 });
      if (c.air) puff(700, 1700, .45, .15, { at, attack: .2 });
      if (c.draw) for (let i = 0; i < 4; i++) puff(3000 + i * 300, 1600, .035, .2, { at: at + i * .045 });
      if (c.noise) puff(1300, 420, .22, .3, { at, q: 3 });
      if (c.stay || c.next || c.slip) tone(392, 523, .5, .06, { at, type: 'triangle', echo: 1.2 });
      if (c.shove || c.toss || c.rivals) tone(240, 480, .28, .1, { at, type: 'sawtooth', echo: .7 });
    },
    /** Turning a room: stone grinding round on stone. */
    spin: () => { puff(260, 480, .42, .5, { q: 1.6, attack: .05 }); for (let i = 0; i < 7; i++) puff(rand(700, 1500), 500, .04, rand(.1, .24), { q: 3, at: .03 + i * .052 }); tone(88, 66, .12, .32, { at: .38 }); },
    /** Letting it drop into place. */
    settle: () => { tone(96, 40, .34, .6, { echo: .6 }); puff(900, 180, .3, .4, { type: 'lowpass' }); puff(2400, 1100, .12, .1, { at: .07 }); },
    step: wetFeet => { for (const at of [0, .19]) wetFeet ? (puff(500, 1500, .18, .34, { at, q: .7 }), tone(230, 420, .09, .1, { at: at + .03 })) : (puff(420, 130, .08, .75, { at, q: .8 }), tone(120, 62, .07, .24, { at, echo: .2 }), puff(2300, 1300, .03, .1, { at })); tone(2900, 2880, .12, .014, { at: .1 }); },
    squeeze: () => { puff(300, 700, .5, .16, { q: 2, attack: .15 }); puff(1500, 500, .3, .07, { at: .2 }); },
    found: () => { puff(90, 210, 1, .5, { type: 'lowpass', attack: .25 }); puff(500, 1700, .55, .11, { at: .5, attack: .12 }); tone(70, 48, .4, .28, { at: .75 }); },
    pearls: (n = 2) => { for (let i = 0; i < Math.min(5, n); i++) { const p = rand(1700, 2500); tone(p, p * .995, .32, .065, { at: i * .085, echo: .8 }); tone(p * 2.76, p * 2.75, .13, .02, { at: i * .085 }); } },
    chest: () => { tone(170, 300, .5, .035, { type: 'sawtooth', wobble: 17, attack: .1 }); tone(90, 60, .16, .3, { at: .5 }); },
    spring: () => { tone(260, 620, .5, .07, { attack: .15, echo: 1 }); puff(900, 2200, .5, .05, { attack: .2 }); },
    buy: () => { for (const [p, at] of [[1250, 0], [1680, .08]]) { tone(p, p * .99, .2, .06, { at, type: 'triangle' }); } puff(3000, 2000, .05, .06); },
    relic: () => { for (const [i, p] of [146.8, 220, 233.1, 329.6].entries()) tone(p, p * 1.006, 2.6, .07, { type: 'triangle', attack: .25 + i * .14, echo: 1.3, wobble: 5 }); tone(1180, 1174, 1.8, .035, { at: .3, echo: 1.6 }); },
    trap: () => { puff(1500, 800, .035, .22); puff(1900, 1000, .03, .16, { at: .14 }); },
    sprung: () => { for (let i = 0; i < 17; i++) puff(rand(3600, 6200), rand(2600, 3800), .045, .3 * (1 - i / 24), { q: 2.5, at: i * .052 + rand(0, .012), echo: .7 }); tone(310, 170, .3, .14, { type: 'square', echo: .6 }); },
    chimes: () => { for (let i = 0; i < 6; i++) { const p = rand(780, 1650), at = i * rand(.06, .13); tone(p, p, 1.5, .055, { at, echo: 1.1 }); tone(p * 2.41, p * 2.4, .7, .018, { at }); } },
    cavein: () => { puff(700, 60, 1.7, .9, { type: 'lowpass', attack: .02, echo: .7 }); for (let i = 0; i < 9; i++) tone(rand(70, 130), rand(38, 55), .17, rand(.15, .4), { at: .1 + i * rand(.07, .15) }); },
    water: () => { puff(110, 420, 2.5, .5, { type: 'lowpass', attack: 1.1, echo: .6 }); tone(46, 62, 2.4, .26, { attack: .9 }); for (let i = 0; i < 8; i++) tone(rand(110, 170), rand(260, 420), .11, .055, { at: .6 + i * rand(.13, .22) }); },
    wake: () => { tone(48, 74, 2.4, .32, { type: 'sawtooth', attack: .9, wobble: 7, echo: 1 }); puff(240, 900, 2, .12, { attack: 1.1, q: 3 }); for (let i = 0; i < 12; i++) puff(rand(1800, 3400), 1100, .03, .11, { q: 5, at: 1.1 + i * .075, attack: .001 }); },
    hunt: () => { tone(98, 82, 1.1, .12, { type: 'sawtooth', attack: .3, wobble: 11, echo: 1 }); },
    hidden: () => { puff(600, 200, .9, .1, { attack: .3 }); tone(300, 180, .7, .045, { attack: .2, echo: 1.2 }); },
    caught: () => { for (const [a, b, k] of [[1750, 300, .08], [2330, 410, .055], [1240, 190, .065]]) tone(a, b, .75, k, { type: 'sawtooth', wobble: 38, echo: .9 }); puff(3800, 500, .5, .19, { q: .7 }); tone(82, 34, .6, .5, { at: .06, echo: .3 }); },
    gulp: () => { puff(900, 240, .5, .22); for (let i = 0; i < 7; i++) tone(rand(170, 260), rand(420, 700), .09, .1, { at: .08 + i * .075 }); },
    jitters: () => { for (let i = 0; i < 9; i++) puff(2900, 2500, .024, .24, { q: 6, at: i * .055 }); },
    dare: () => { for (const [i, p] of [294, 370, 494].entries()) tone(p, p, .35, .07, { type: 'triangle', at: i * .09, echo: .7 }); },
    escaped: () => { for (const [i, p] of [196, 246.9, 293.7, 392].entries()) tone(p, p, 1.3, .08, { type: 'triangle', at: i * .15, attack: .03, echo: 1.1 }); puff(400, 1600, .9, .07, { at: .4, attack: .3 }); },
    lost: () => { tone(210, 52, 2.2, .16, { type: 'triangle', attack: .1, wobble: 3, echo: 1.3 }); for (let i = 0; i < 10; i++) tone(rand(120, 200), rand(260, 460), .1, .065 * (1 - i / 13), { at: .5 + i * .16 }); },
    chat: () => { tone(620, 780, .09, .07, { echo: .5 }); tone(930, 930, .16, .05, { at: .08, echo: .7 }); },
    turn: () => { tone(330, 330, .5, .05, { type: 'triangle', echo: .8 }); tone(440, 440, .6, .05, { type: 'triangle', at: .13, echo: .8 }); },
  };
  const NAME = { play: 'card', buy: 'buy', grab: 'buy', caveins: 'cavein' }, BIG = ['relic', 'cavein', 'water', 'wake', 'hurt', 'escaped', 'lost', 'sprung'];
  /** Plays what just happened. news: log entries. wetAt(seat): is that thief standing in water? brief: only the big things. */
  function hear(news, { wetAt = () => false, cardOf = () => null, brief = false } = {}) {
    if (!live()) return; let at = 0, slaps = 0; const done = new Set();
    for (const e of news) {
      if (brief && !BIG.includes(e.type)) continue;
      const name = e.type === 'move' ? (e.wall ? 'squeeze' : 'step') : e.type === 'hurt' ? (e.why === 'listener' ? 'caught' : 'gulp') : NAME[e.type] ?? e.type;
      if (name === 'card') { if (slaps++ < 12) { ahead = at / 1000; PLAY.card(cardOf(e.card)); ahead = 0; at += 130; } continue; } // every card is heard, one after another
      if (!PLAY[name] || done.has(name) || done.size > 4) continue; done.add(name);
      const late = name === 'caught' ? 560 : at; ahead = late / 1000; PLAY[name](name === 'step' ? wetAt(e.seat) : e.n); ahead = 0; at += 140; // the pounce lands about half a second in
    }
  }
  for (const t of ['pointerup', 'click', 'keydown', 'touchend']) addEventListener(t, start, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (!ac) return; document.hidden ? ac.suspend().catch(() => {}) : ac.resume().catch(() => {}); });
  return {
    hear, play: name => { if (live()) PLAY[name]?.(); },
    /** Where the Listener is: rooms away from you, -1 (left) to 1 (right), and whether it is after you. */
    listener(rooms, pan, hunting) { near = { rooms, pan, hunting }; },
    get volume() { return level; }, set volume(x) { level = x; if (ac) out.gain.setTargetAtTime(x ** 1.6, ac.currentTime, .05); },
    get state() { return ac?.state ?? 'not started'; }, names: Object.keys(PLAY), get context() { return ac; }, get output() { return out; },
  };
}
