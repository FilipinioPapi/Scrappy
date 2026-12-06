// Floating mini player (approved mock, Dec 6): when you leave Music or Audiobooks, the music
// player (#tplayer, mplayer.js) or book player (#tbook, bplayer.js) floats at the bottom right
// instead of sitting in the top bar. The corner arrow minimizes it to a Pill, Bubble or Side tab
// (Settings > Look & feel > Mini player); the X closes it and pauses until you open Music or
// Audiobooks again. Pure CSS reshapes the same player, so nothing is drawn twice.
import { pref, onPref } from './prefs.js';

const svg = (d, s = 14) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const CHEV = { min: '<path d="M6 9l6 6 6-6"/>', side: '<path d="M9 6l6 6-6 6"/>', up: '<path d="M6 15l6-6 6 6"/>', left: '<path d="M15 6l-6 6 6 6"/>' };

const host = document.createElement('div');
host.id = 'fplayer'; host.className = 'fp off';
host.innerHTML = `<div class="fp-ctl">
    <button type="button" class="gb fp-min" title="Minimize player" aria-label="Minimize player">${svg(CHEV.min)}</button>
    <button type="button" class="gb fp-x" title="Close player" aria-label="Close player">${svg('<path d="M6 6l12 12M18 6 6 18"/>', 13)}</button>
  </div>
  <button type="button" class="gb fp-up" title="Show the full player" aria-label="Show the full player">${svg(CHEV.up, 16)}</button>
  <span class="fp-left" aria-hidden="true">${svg(CHEV.left)}</span>`;
document.body.appendChild(host);

let minimized = false, closed = false, shownAs = '';
const STYLES = ['pill', 'bubble', 'tab'];
const style = () => (STYLES.includes(pref('miniStyle')) ? pref('miniStyle') : 'pill');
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
  const s = style();
  const want = `fp${show ? '' : ' off'}${minimized ? ' min' : ''} s-${s}`;
  if (host.className.replace(' swap', '') !== want) {
    const wasMin = host.classList.contains('min'), hadStyle = host.className.match(/s-(\w+)/)?.[1];
    host.className = want;
    // Full <-> minimized (or a new style): a quick settle so the change doesn't jump.
    if (show && (wasMin !== minimized || (minimized && hadStyle && hadStyle !== s))) { void host.offsetWidth; host.classList.add('swap'); }
  }
  host.querySelector('.fp-min').innerHTML = svg(s === 'tab' ? CHEV.side : CHEV.min);
  document.body.classList.toggle('has-fp', show);
  const now = show ? `${act.id}:${minimized}:${s}` : '';
  if (now !== shownAs) { shownAs = now; if (show) refitTitles(); }
}

function minimize() { minimized = true; syncFloat(); }
function restore() { minimized = false; syncFloat(); }
function closeIt() {
  // Pause first, then slide away. The play button shows "pause" only while it's playing.
  const play = active()?.querySelector('.tp-play');
  if (play && play.dataset.st === 'true') play.click();
  closed = true; minimized = false; syncFloat();
}
host.querySelector('.fp-min').addEventListener('click', minimize);
host.querySelector('.fp-x').addEventListener('click', closeIt);
host.querySelector('.fp-up').addEventListener('click', restore);
host.addEventListener('animationend', (e) => { if (e.target === host) host.classList.remove('swap'); });
// Minimized: clicking the cover (or anywhere on a Bubble or Side tab that isn't a button) opens it
// back up instead of going to Music. In a Bubble the play button still works.
host.addEventListener('click', (e) => {
  if (!minimized) return;
  const s = style();
  const onCover = e.target.closest('.tp-cv'), onBtn = e.target.closest('button');
  if (onCover || (s === 'pill' && e.target.closest('.tp-txt')) || (s !== 'pill' && (!onBtn || onBtn.classList.contains('tp-cv')))) {
    e.preventDefault(); e.stopPropagation(); restore();
  }
}, true);
onPref('miniStyle', syncFloat);
window.addEventListener('resize', () => { if (shownAs) refitTitles(); });
