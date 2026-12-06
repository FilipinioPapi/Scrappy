// Floating mini player (approved mock, Dec 6): when you leave Music or Audiobooks, the music
// player (#tplayer, mplayer.js) or book player (#tbook, bplayer.js) floats at the bottom right
// instead of sitting in the top bar. It always appears minimized as a slim Pill; the arrow opens
// the full player and folds it back. The X closes it and pauses until you open Music or
// Audiobooks again. Pure CSS reshapes the same player, so nothing is drawn twice.

const svg = (d, s = 14) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CHEV = { min: '<path d="M6 9l6 6 6-6"/>', up: '<path d="M6 15l6-6 6 6"/>' };

const host = document.createElement('div');
host.id = 'fplayer'; host.className = 'fp off';
host.innerHTML = `<div class="fp-ctl">
    <button type="button" class="gb fp-min" title="Minimize player" aria-label="Minimize player">${svg(CHEV.min)}</button>
    <button type="button" class="gb fp-x" title="Close player" aria-label="Close player">${svg('<path d="M6 6l12 12M18 6 6 18"/>', 13)}</button>
  </div>
  <button type="button" class="gb fp-up" title="Show the full player" aria-label="Show the full player">${svg(CHEV.up, 16)}</button>`;
document.body.appendChild(host);

let minimized = true, closed = false, shownAs = '';
const active = () => host.querySelector('.tp:not(.off)');

/** Put a player (the .tp element) into the floating host. */
export function mountFloat(el) { if (el.parentElement !== host) host.insertBefore(el, host.firstChild); }

/** How far through the song or chapter (0-1), for the Bubble ring and the Pill's thin line. */
export function setProg(f) { host.style.setProperty('--p', String(Math.max(0, Math.min(1, f || 0)))); }

/** Set a song or book title; long ones scroll across (unless Reduce motion is on). */
export function setTitle(el, text) {
  text = text || '';
  if (el.dataset.t === text) return;
  el.dataset.t = text;
  el.classList.remove('mq');
  el.innerHTML = '<span class="mq-in"><span></span></span>';
  el.querySelector('.mq-in span').textContent = text;
  fitTitle(el);
}
function fitTitle(el) {
  requestAnimationFrame(() => {
    const inner = el.querySelector('.mq-in'); if (!inner || !el.clientWidth) return;
    const first = inner.firstElementChild;
    const long = inner.children.length > 1 || el.scrollWidth > el.clientWidth + 1;
    if (long === el.classList.contains('mq')) return;
    el.classList.toggle('mq', long);
    if (long) { const copy = first.cloneNode(true); copy.setAttribute('aria-hidden', 'true'); inner.appendChild(copy); }
    else while (inner.children.length > 1) inner.lastElementChild.remove();
  });
}
const refitTitles = () => host.querySelectorAll('.tp-t').forEach((t) => { t.classList.remove('mq'); const i = t.querySelector('.mq-in'); while (i && i.children.length > 1) i.lastElementChild.remove(); fitTitle(t); });

/** Called by both players after they show or hide themselves. */
export function syncFloat() {
  // Opening Music or Audiobooks brings a closed player back.
  if (document.body.classList.contains('tab-music')) closed = false;
  const act = active();
  const show = !!act && !closed;
  // Every time it appears it starts as the Pill.
  if (show && !shownAs) minimized = true;
  const want = `fp${show ? '' : ' off'}${minimized ? ' min' : ''}`;
  if (host.className.replace(' swap', '') !== want) {
    const wasMin = host.classList.contains('min');
    host.className = want;
    // Pill <-> full player: a quick settle so the change doesn't jump.
    if (show && wasMin !== minimized && !host.classList.contains('off')) { void host.offsetWidth; host.classList.add('swap'); }
  }
  document.body.classList.toggle('has-fp', show);
  const now = show ? `${act.id}:${minimized}` : '';
  if (now !== shownAs) { shownAs = now; if (show) refitTitles(); }
}

function minimize() { minimized = true; syncFloat(); }
function restore() { minimized = false; syncFloat(); }
function closeIt() {
  // Pause first, then slide away. The play button shows "pause" only while it's playing.
  const play = active()?.querySelector('.tp-play');
  if (play && play.dataset.st === 'true') play.click();
  closed = true; syncFloat();
}
host.querySelector('.fp-min').addEventListener('click', minimize);
host.querySelector('.fp-x').addEventListener('click', closeIt);
host.querySelector('.fp-up').addEventListener('click', restore);
host.addEventListener('animationend', (e) => { if (e.target === host) host.classList.remove('swap'); });
// Pill: clicking the cover or the title opens the full player instead of going to Music.
host.addEventListener('click', (e) => {
  if (!minimized || !(e.target.closest('.tp-cv') || e.target.closest('.tp-txt'))) return;
  e.preventDefault(); e.stopPropagation(); restore();
}, true);
window.addEventListener('resize', () => { if (shownAs) refitTitles(); });
