// Every drawing in the game, made from shapes. Rooms are 100 units from centre to corner.
export const COLORS = ['#ffd04a', '#6fcf7c', '#ff7a5c', '#9dbbff'];
const FLOOR = { landing: '#f6ead6', vault: '#ffd9ef', spring: '#cfeee8', moss: '#cfdba8', chimes: '#ecd3a0', peddler: '#f0c5a6' };
export const hex = r => Array.from({ length: 6 }, (_, i) => { const a = (i * 60 - 30) * Math.PI / 180; return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`; }).join(' ');
const pearl = (x, y) => `<circle cx="${x}" cy="${y}" r="9" fill="#fff" stroke="#8d7f86" stroke-width="3"/><circle cx="${x - 3}" cy="${y - 3}" r="2.5" fill="#d9c4d6"/>`;
export const gem = v => `<path d="M-24-8L-12-26H12L24-8L0 26Z" fill="#ff7fc4" stroke="#7c1f55" stroke-width="4" stroke-linejoin="round"/><path d="M-24-8H24M-12-26L-6-8L0 26L6-8L12-26" fill="none" stroke="#7c1f55" stroke-width="2.5"/>${v ? `<text y="58" text-anchor="middle" font-family="Rakkas,serif" font-size="38" fill="#ffd9ef" stroke="#3b0d28" stroke-width="7" paint-order="stroke">${v}</text>` : ''}`;
const ICON = {
  pearls: (r) => r.used ? '' : [[-14, 6], [12, 9], [0, -10], [22, -8]].slice(0, r.n + 1).map(p => pearl(...p)).join(''),
  chest: r => `<g stroke="#3d2718" stroke-width="4" stroke-linejoin="round"><path d="M-26-2H26V22H-26Z" fill="#a8683a"/><path d="${r.used ? 'M-26-6L-20-28H32L26-6Z' : 'M-26-2Q-26-22 0-22T26-2Z'}" fill="${r.used ? '#7a4a28' : '#c4824c'}"/><path d="M-5-4H5V8H-5Z" fill="#f3d27a"/></g>`,
  spring: () => `<circle r="24" fill="#4fb6b4" stroke="#2b7f82" stroke-width="5"/><path d="M-12 2q6-7 12 0t12 0M-8-9q4-5 8 0t8 0" stroke="#eafffb" stroke-width="4" fill="none"/>`,
  chimes: () => `<path d="M-28-24H28" stroke="#5a4020" stroke-width="6" stroke-linecap="round"/>${[-20, -7, 7, 20].map((x, i) => `<path d="M${x}-22V${[10, 20, 14, 24][i]}" stroke="#b07d1f" stroke-width="7" stroke-linecap="round"/>`).join('')}`,
  moss: () => [[-14, 4, 14], [10, 8, 17], [2, -10, 13]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#6b8f3c" stroke="#48662a" stroke-width="3"/>`).join(''),
  peddler: () => `<path d="M-28-6L-20-26H20L28-6Z" fill="#c8452f" stroke="#5b1d14" stroke-width="4"/><path d="M-9-26L-12-6M9-26L12-6" stroke="#fbe6cf" stroke-width="7"/><path d="M-24-4V24M24-4V24M-26 10H26" stroke="#5a3a24" stroke-width="5"/>`,
  landing: () => `<path d="M-30 6H30L20 24H-20Z" fill="#8a5434" stroke="#40240f" stroke-width="4"/><path d="M0 6V-28L22-2H0" fill="#fff" stroke="#40240f" stroke-width="4" stroke-linejoin="round"/>`,
  vault: () => '', plain: () => '',
};
const EDGE = d => { const a = d * Math.PI / 3; return [86.6 * Math.cos(a), 86.6 * Math.sin(a)]; };
/** busy lifts the picture so a thief standing in the room does not hide it. */
export function room(r, wet, busy) {
  const f = FLOOR[r.kind] ?? '#e2d3bd', lines = r.doors.map(d => { const [x, y] = EDGE(d); return `M0 0L${x.toFixed(1)} ${y.toFixed(1)}`; }).join('');
  const pic = ICON[r.kind]?.(r) ?? '', afloat = wet && r.kind === 'chest' && !r.used; // a closed chest floats on top of the water
  const icon = busy ? `<g transform="translate(0 -20) scale(.9)">${pic}</g>` : pic;
  return `<polygon points="${hex(97)}" fill="#5d5357" stroke="#352e33" stroke-width="5"/><path d="M-38-60l12 7M34-64l-9 9M66 14l-12 5M-70-8l10 8M-26 72l10-9M40 58l-12-6" stroke="#0003" stroke-width="5" stroke-linecap="round"/><path d="${lines}" stroke="#352e33" stroke-width="50"/><circle r="56" fill="#352e33"/><path d="${lines}" stroke="${f}" stroke-width="40"/><circle r="51" fill="${f}"/><path d="M-34 18l14 6M20-36l12 8M-12-40l-10 6" stroke="#0002" stroke-width="4" stroke-linecap="round"/>${afloat ? '' : icon}${wet ? `<polygon points="${hex(97)}" fill="#1689a0" opacity=".62"/><path d="M-60-30q15-14 30 0t30 0t30 0M-62 34q15-14 30 0t30 0t30 0" stroke="#dffaf6" stroke-width="5" fill="none" opacity=".7"/>` : ''}${afloat ? `<g class="bob">${icon}</g><path d="M-40 ${busy ? 4 : 24}q10-10 20 0t20 0t20 0t20 0" stroke="#dffaf6" stroke-width="6" fill="none"/>` : ''}`;
}
/** A rattle on the floor, in the colour of the thief who set it. Your own sits in a plain ring; a rival's has teeth. */
const TEETH = Array.from({ length: 20 }, (_, i) => { const a = i * Math.PI / 10, r = i % 2 ? 21 : 28; return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`; }).join(' ');
export const rattle = (c, own, big = 1) => `<g transform="translate(0 66) scale(${big})">${own ? `<circle r="21" fill="#08262c" stroke="${c}" stroke-width="4"/>` : `<polygon points="${TEETH}" fill="${c}" stroke="#08262c" stroke-width="3"/><circle r="18" fill="#08262c"/>`}<g color="${c}">${sign('rattle', 'x="-14" y="-14" width="28" height="28"')}</g></g>`;
/** Small one-colour signs for cards, badges and the scoreboard, on a 24 by 24 grid. */
const SIGN = {
  step: '<path d="M7 3h6v9l6 3q2 1 2 4H7Z" fill="currentColor"/><path d="M6 21.5h15" stroke="currentColor" stroke-width="2"/>',
  noise: '<path d="M4 9v6M9 6v12M14 3v18M19 8v8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  pearl: '<circle cx="12" cy="12" r="8.5" fill="currentColor"/><path d="M8 11q.5-3 3.5-3.5" stroke="#0007" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
  hush: '<path d="M3 12q3-4 6 0t6 0t6 0" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M7 18.5h10M7 5.5h10" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>',
  air: '<circle cx="9" cy="14.5" r="6" stroke="currentColor" stroke-width="2.6" fill="none"/><circle cx="17.5" cy="6.5" r="3.2" fill="currentColor"/>',
  trick: '<path d="M4 20L20 4M13 4h7v7" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="8" r="2.5" fill="currentColor"/>',
  deck: '<rect x="4" y="6" width="10" height="14" rx="2" fill="currentColor" opacity=".55"/><rect x="10" y="3" width="10" height="14" rx="2" fill="currentColor"/>',
  rattle: '<path d="M12 13v9" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/><circle cx="12" cy="9" r="6.5" fill="currentColor"/><path d="M8.5 9h7M12 5.5v7" stroke="#0008" stroke-width="1.6"/><path d="M3 4.500L1.500 9L3 13.500M21 4.500L22.500 9L21 13.500" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/>',
  relic: '<path d="M2.5 9.5L7.5 3h9l5 6.5L12 22Z" fill="currentColor"/><path d="M2.5 9.5h19" stroke="#0006" stroke-width="1.5"/>',
};
export const sign = (k, attr = 'class="sign"') => `<svg viewBox="0 0 24 24" aria-hidden="true" ${attr}>${SIGN[k]}</svg>`;
export const thief = (c, relic) => `<g class="bob"><ellipse cy="26" rx="20" ry="7" fill="#0006"/><path d="M-20 24Q-22-4-9-18Q0-36 9-18Q22-4 20 24Z" fill="${c}" stroke="#16201f" stroke-width="5" stroke-linejoin="round"/><ellipse cy="-9" rx="9" ry="10" fill="#16201f"/><circle cx="-3.5" cy="-9" r="2.4" fill="#fff"/><circle cx="4" cy="-9" r="2.4" fill="#fff"/>${Array.from({ length: +relic || 0 }, (_, i) => `<g transform="translate(20 ${6 - i * 17}) scale(.55)">${gem()}</g>`).join('')}</g>`; // relic: how many it carries
// The Listener: a pale spiral shell on thin legs, with one long feeler. No eyes.
export const listener = () => `<g class="bob"><path d="M-30 14L-46 38M-14 22L-20 44M14 22L22 44M30 12L48 36M-34 2L-54 14M34 0L56 10" stroke="#2a1b30" stroke-width="6" stroke-linecap="round"/><circle r="34" fill="#f4eef0" stroke="#2a1b30" stroke-width="6"/><path d="M0 0c6-6 14 2 8 10s-24 4-22-10S6-24 20-12s8 34-12 36" fill="none" stroke="#a07893" stroke-width="6" stroke-linecap="round"/><path d="M-20-28Q-34-56-14-62" fill="none" stroke="#2a1b30" stroke-width="5" stroke-linecap="round"/><circle cx="-13" cy="-62" r="6" fill="#ff7fc4"/></g>`;
export function scene() {
  // Drawn well past the 400 by 230 frame, so any window shape is filled.
  const arch = (x, y, w, c) => `<path d="M${x} 500V${y + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V500h${-w * .22}V${y + w / 2}a${w * .28} ${w * .28} 0 0 0 ${-w * .56} 0V500Z" fill="${c}"/>`;
  const wave = (y, c, o, cls) => `<path class="${cls}" d="M-700 ${y}${'q12.5-9 25 0t25 0'.repeat(36)}V900H-700Z" fill="${c}" opacity="${o}"/>`;
  return `<rect x="-700" y="-600" width="1800" height="1500" fill="#17636b"/><circle cx="200" cy="92" r="150" fill="#1d737c"/><circle cx="200" cy="92" r="108" fill="#23818a"/><circle cx="200" cy="92" r="64" fill="#3aa2a5"/>
  ${[-230, -110, 10, 314, 434, 554].map(x => arch(x, 64, 76, '#125059')).join('')}${[-190, -60, 86, 222, 368, 500].map(x => arch(x, 38, 92, '#0f434b')).join('')}
  <path d="M-700-600H1100V8H470L462 20H396L388 6H262L252 16H146L136 4H26L16 18H-64L-74 8H-700Z" fill="#0b3138"/><path d="M-300-22H700M-300-52H700M-300-82H700M40-22V2M118-22V2M330-22V4M160-52V-22M238-52V-22M80-52V-22M306-52V-22M120-82V-52M200-82V-52M280-82V-52" stroke="#124049" stroke-width="2.5"/><path d="M-700 8H-74M26 4H136M262 6H388M470 8H1100" stroke="#1b5963" stroke-width="3"/>
  <path d="M60 4q-6 20 2 34M66 4q4 12 0 22M330 6q6 22-2 40M322 6q-4 10 0 20M-150 8q-6 20 2 40M560 8q6 22-2 36" stroke="#3b7a55" stroke-width="4" fill="none" stroke-linecap="round"/>
  <g transform="translate(200 43) scale(.72) rotate(180)">${listener()}</g>
  <path d="M158 500V176H242V500Z" fill="#c9b99f"/><path d="M158 176H242V188H158Z" fill="#0002"/><path d="M146 162H254V178H146Z" fill="#f6ead6"/><path d="M172 200l14 6M222 196l-8 12" stroke="#0003" stroke-width="3" stroke-linecap="round"/>
  <circle cx="200" cy="130" r="40" fill="#ff7fc4" opacity=".16"/><g transform="translate(200 131) scale(1.15)">${gem()}</g>
  <g transform="translate(112 178) scale(1.25)">${thief(COLORS[0])}</g><g transform="translate(288 178) scale(1.25)">${thief(COLORS[2])}</g>
  ${wave(204, '#1689a0', .8, 'wave')}${wave(222, '#126f84', .8, 'wave back')}${wave(252, '#0f5868', .85, 'wave')}${wave(300, '#0d4652', .9, 'wave back')}`;
}
