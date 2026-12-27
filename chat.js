// The chat at an online table: one button, one panel, and new lines that drift by while it is closed.
// How it behaves follows Ember Isle's table chat by Jarrod Johnson; the drawing is our own.
const QUICK = [['👍', 'Thumbs up'], ['😂', 'Laugh'], ['😱', 'Scream'], ['🤫', 'Hush'], ['💎', 'Relic'], ['🌊', 'Water']];

export function createChat({ panel, peek, esc, colors, send, blip }) {
  let lines = [], unread = 0, last = 0, on = false, open = false, opener = null;
  panel.innerHTML = `<header><h2 id="chattitle">Table chat</h2><button type="button" class="plain" data-chat-shut>Close</button></header>
  <ul role="log" aria-label="Chat" tabindex="0"></ul>
  <div class="quick">${QUICK.map(([e, name]) => `<button type="button" data-say="${e}" aria-label="Send ${name}">${e}</button>`).join('')}</div>
  <form><input aria-label="Message" placeholder="Say something" maxlength="200" autocomplete="off" enterkeyhint="send"><button class="go">Send</button></form>`;
  const list = panel.querySelector('ul'), input = panel.querySelector('input');
  const row = l => `<li${l.you ? ' class="you"' : ''}><b style="--c:${colors[l.seat] ?? '#fff'}">${esc(l.name)}</b> ${esc(l.text)}</li>`;
  const atEnd = () => list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  function show(stick = true) {
    list.innerHTML = lines.map(row).join('') || '<li class="none">Nobody has said anything yet.</li>';
    if (stick) list.scrollTop = list.scrollHeight;
  }
  function put(html, stick) { // add one line without redrawing the rest, which a screen reader would read out again
    list.querySelector('.none')?.remove(); list.insertAdjacentHTML('beforeend', html);
    while (list.children.length > 50) list.firstElementChild.remove(); if (stick) list.scrollTop = list.scrollHeight;
  }
  /** Buttons are redrawn by other parts of the page, so this can be called at any time. */
  function buttons() {
    for (const b of document.querySelectorAll('[data-chat]')) {
      b.hidden = !on; b.innerHTML = `Chat${unread ? `<i>${unread > 9 ? '9+' : unread}</i>` : ''}`;
      b.setAttribute('aria-label', unread ? `Chat, ${unread} new` : 'Chat'); b.setAttribute('aria-expanded', open);
    }
  }
  function toggle(want = !open) {
    if (want === open) return; open = want && on; panel.hidden = !open;
    if (open) { opener = document.activeElement; unread = 0; peek.innerHTML = ''; show(); input.focus({ preventScroll: true }); }
    else if (opener?.isConnected) opener.focus({ preventScroll: true });
    buttons();
  }
  function drift(l) { // a closed chat still shows who said what, for a few seconds
    const p = document.createElement('p'); p.innerHTML = row(l).replace(/^<li[^>]*>|<\/li>$/g, ''); peek.append(p);
    while (peek.children.length > 3) peek.firstChild.remove(); setTimeout(() => p.remove(), 6000);
  }
  panel.addEventListener('submit', e => { e.preventDefault(); const text = input.value.trim(); if (text && send(text)) input.value = ''; });
  panel.addEventListener('click', e => { const b = e.target.closest('[data-say],[data-chat-shut]'); if (!b) return; if (b.dataset.say) send(b.dataset.say); else toggle(false); });
  panel.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && e.repeat) e.preventDefault(); if (e.key === 'Escape') { e.preventDefault(); toggle(false); } });
  return {
    buttons, toggle,
    /** Everything said so far: on sitting down, and again after a lost connection. */
    load(all) { const fresh = on ? all.filter(l => l.id > last && !l.you).length : 0, stick = atEnd(); on = true; lines = all; last = all.at(-1)?.id ?? 0; if (!open) unread += fresh; show(stick); buttons(); },
    add(l) {
      if (l.note) return put(`<li class="none">${esc(l.note)}</li>`, true); // only for us, and not kept
      if (l.id <= last) return; last = l.id; const stick = atEnd(); lines = [...lines, l].slice(-50);
      if (open) put(row(l), stick || l.you); else if (!l.you) { unread++; drift(l); }
      if (!l.you) blip(); buttons();
    },
    /** Leaving the table. */
    off() { toggle(false); on = false; lines = []; unread = last = 0; peek.innerHTML = ''; input.value = ''; show(); buttons(); },
  };
}
