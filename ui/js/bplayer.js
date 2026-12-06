// Audiobooks: the playback session with Audiobookshelf and the bottom bar for books.
// Books play on the same audio-only mpv as Music. While a book plays, mplayer.js
// steps aside (mode.book) and this file owns mpv's events and the bar.
//
// Audiobookshelf keeps your spot: we open a "play session" when a book starts,
// send the position every 15 seconds and on pause, and close it when you stop.
import { api, listen, IMG_BASE } from './api.js';
const { emit } = window.__TAURI__.event;
import { esc, toast } from './components.js';
import { pref, on, onPref } from './prefs.js';
import { followHTML, followBind, followActive, followRoot, openSettings, FOLLOW_ICON, POP_ICON } from './follow.js';
import { loadBookmarks, bookmarksFor, onBookmarks, addBookmark, listHtml, wireList, actionToast, MARK } from './bookmarks.js';
import { mountFloat, syncFloat, setTitle, setProg } from './fplayer.js';
import { mode, enterBookMode, music as M, setVolume, toggleMute, onMusic, IC } from './mplayer.js';

const { invoke } = window.__TAURI__.core;

// ---------- Small helpers shared with the Audiobooks pages ----------
export const absCover = (item, w = 400) => (item?.id ? `${IMG_BASE}/abs/${encodeURIComponent(item.id)}?w=${w}&u=${encodeURIComponent(item.updatedAt || '')}` : '');
export const absAuthorImg = (a, w = 300) => (a?.id && a.imagePath ? `${IMG_BASE}/absa/${encodeURIComponent(a.id)}?w=${w}&u=${encodeURIComponent(a.updatedAt || '')}` : '');
export const absSend = (method, path, body = null) => invoke('abs_send', { method, path, body });
/** "4h 12m", "12m", "45s" */
export const hm = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}h ${m}m` : m ? `${m}m` : `${s}s`; };
/** "1:02:03" or "2:03" */
export const clock = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : m) + ':' + String(x).padStart(2, '0'); };
export const chapterAt = (chapters, t) => { let i = -1; (chapters || []).forEach((c, j) => { if (c.start <= t + 0.25) i = j; }); return i; };

const line = (d, n = 20) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const BI = {
  back10: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4a8 8 0 1 1-8 8"/><path d="M14.4 1.7 12 4l2.4 2.3"/><text x="12.4" y="15.3" text-anchor="middle" font-size="7.6" font-weight="700" font-family="Inter,sans-serif" fill="currentColor" stroke="none">10</text></svg>',
  fwd10: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4a8 8 0 1 0 8 8"/><path d="M9.6 1.7 12 4 9.6 6.3"/><text x="11.6" y="15.3" text-anchor="middle" font-size="7.6" font-weight="700" font-family="Inter,sans-serif" fill="currentColor" stroke="none">10</text></svg>',
  moon: line('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
  chapters: line('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'),
  tortoise: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><g transform="translate(24 0) scale(-1 1)"><path d="M4.2 13.2C4.2 9.6 7.3 7 11.2 7s7 2.6 7 6.2z"/><rect x="3.4" y="14" width="15.6" height="1.9" rx=".95"/><path d="M17.6 11.4c.5-.9 1.4-1.5 2.5-1.5 1.5 0 2.5 1.1 2.5 2.4s-1 2.3-2.4 2.3h-2.4z"/><rect x="5.6" y="16.4" width="2.8" height="2.8" rx="1.1"/><rect x="13.4" y="16.4" width="2.8" height="2.8" rx="1.1"/><path d="M3.6 14.1 1.6 15.2c-.3.2-.2.6.1.6h2z"/></g></svg>',
  hare: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><ellipse cx="15.2" cy="5.9" rx="1.25" ry="3.9" transform="rotate(-28 15.2 5.9)"/><ellipse cx="17.6" cy="6.1" rx="1.15" ry="3.5" transform="rotate(-12 17.6 6.1)" opacity=".55"/><circle cx="17.6" cy="11.4" r="2.9"/><path d="M3.8 14.6c0-3 3-5.2 6.9-5.2 2.7 0 4.9 1 6 2.6l.9 2.6c0 2.3-2.2 3.6-5 3.6H8.2c-2.6 0-4.4-1.5-4.4-3.6z"/><circle cx="3.2" cy="12.9" r="1.6"/><rect x="13.2" y="16.6" width="5.4" height="2.1" rx="1.05"/><rect x="4.6" y="17.1" width="6" height="2.1" rx="1.05"/></svg>',
  check: line('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16),
};

// ---------- State ----------
const SPEED_MIN = 0.9, SPEED_MAX = 2, SPEED_STEP = 0.05;
const B = {
  item: null, session: null, tracks: [], chapters: [], duration: 0,
  pos: 0, track: 0, playing: false, started: false, loading: false,
  speed: 1, sleep: null, listened: 0, lastSync: 0,
};
export const book = B;
const subs = new Set();
/** Pages listen for changes (playing, position) with this. Returns an unsubscribe function. */
export const onBook = (f) => { subs.add(f); return () => subs.delete(f); };
const notify = () => { draw(); subs.forEach((f) => { try { f(B); } catch {} }); };

const slim = (it) => it && ({ id: it.id, updatedAt: it.updatedAt, libraryId: it.libraryId, media: { duration: it.media?.duration, chapters: it.media?.chapters || [], metadata: { title: it.media?.metadata?.title, authorName: it.media?.metadata?.authorName, authors: it.media?.metadata?.authors || [] } } });
function save() {
  try { localStorage.setItem('bstate', JSON.stringify({ item: slim(B.item), pos: B.pos, speed: B.speed, duration: B.duration })); } catch {}
}
try {
  const v = JSON.parse(localStorage.getItem('bstate') || 'null');
  if (v) { B.item = v.item || null; B.pos = v.pos || 0; B.speed = v.speed || 1; B.duration = v.duration || v.item?.media?.duration || 0; B.chapters = v.item?.media?.chapters || []; }
} catch {}

function deviceId() {
  let d = localStorage.getItem('absDevice');
  if (!d) { d = 'scrappy-' + Math.random().toString(36).slice(2, 10); try { localStorage.setItem('absDevice', d); } catch {} }
  return d;
}
function fail(e) {
  const msg = String(e);
  if (msg === 'ABS_SESSION_EXPIRED') { toast('Your Audiobookshelf sign-in expired. Please sign in again.', true); location.hash = '#/servers/audiobookshelf'; return; }
  toast(msg, true);
}
const trackAt = (t) => { let i = 0; B.tracks.forEach((tr, j) => { if (tr.startOffset <= t + 0.01) i = j; }); return i; };
const curChapter = () => B.chapters[chapterAt(B.chapters, B.pos)] || null;

// ---------- Playback ----------
/** Start (or switch to) a book. `at` = seconds into the book; default is where you left off. */
export async function playBook(itemId, opts = {}) {
  try {
    await closeSession();
    const item = await api.abs(`/api/items/${encodeURIComponent(itemId)}?expanded=1&include=progress`);
    const sess = await absSend('POST', `/api/items/${encodeURIComponent(itemId)}/play`, {
      deviceInfo: { clientName: 'Scrappy', clientVersion: '1.0', deviceId: deviceId(), manufacturer: 'Scrappy', model: 'Desktop' },
      supportedMimeTypes: ['audio/flac', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/x-m4b', 'audio/aac', 'audio/ogg', 'audio/opus', 'audio/webm', 'audio/wav'],
      mediaPlayer: 'mpv', forceDirectPlay: true, forceTranscode: false,
    });
    const tracks = (sess?.audioTracks || []).slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    if (!tracks.length) throw new Error('This book has no audio files Scrappy can play.');
    B.item = item; B.session = sess; B.tracks = tracks;
    B.chapters = item.media?.chapters?.length ? item.media.chapters : (sess.chapters || []);
    B.duration = sess.duration || item.media?.duration || tracks.reduce((a, t) => a + (t.duration || 0), 0);
    const prog = item.userMediaProgress;
    let at = opts.at ?? (prog?.isFinished ? 0 : (sess.currentTime || prog?.currentTime || 0));
    if (at >= B.duration - 3) at = 0;
    const ti = trackAt(at);
    Object.assign(B, { track: ti, pos: at, started: true, playing: true, loading: true, listened: 0, lastSync: Date.now() });
    try { localStorage.setItem('lastAudio', 'book'); } catch {}
    enterBookMode(); save(); notify();
    await invoke('book_play', { paths: tracks.map((t) => t.contentUrl), index: ti, start: at - (tracks[ti].startOffset || 0), volume: M.muted ? 0 : M.volume, speed: B.speed });
  } catch (e) { B.loading = false; fail(e.message || e); }
}

async function sync(close = false) {
  if (!B.session) return;
  const id = B.session.id;
  const body = { currentTime: B.pos, timeListened: Math.round(B.listened), duration: B.duration };
  B.listened = 0; B.lastSync = Date.now();
  if (close) B.session = null;
  try { await absSend('POST', `/api/session/${encodeURIComponent(id)}/${close ? 'close' : 'sync'}`, body); }
  catch (e) {
    if (String(e) === 'ABS_SESSION_EXPIRED') return fail(e);
    // The server forgot the session (e.g. it restarted): the next play opens a new one.
    if (!close) B.session = null;
  }
  window.dispatchEvent(new CustomEvent('book:progress', { detail: { id: B.item?.id, currentTime: body.currentTime, duration: B.duration } }));
}
async function closeSession() { if (B.session) await sync(true); }

export async function toggleBook() {
  if (!B.item) return;
  // Starting again (e.g. after a restart): playBook asks the server where you are,
  // so listening on another device in between isn't overwritten.
  if (!B.started || !B.session) return playBook(B.item.id);
  // Resuming after a while: if another device moved on since, jump to its spot first.
  if (!B.playing && B.pausedAt && Date.now() - B.pausedAt > 20000) {
    let moved = false;
    try {
      const p = await api.abs(`/api/me/progress/${encodeURIComponent(B.item.id)}`);
      if (p && !p.isFinished && (p.lastUpdate || 0) > B.lastSync + 2000 && Math.abs((p.currentTime || 0) - B.pos) > 5) { seekBook(p.currentTime); moved = true; }
    } catch {}
    // Settings: back a little after a pause, so you catch the last sentence (more after a long break).
    const away = Date.now() - B.pausedAt;
    if (!moved && on('bRewind') && away > 60000) seekBook(Math.max(0, B.pos - (away > 30 * 60000 ? 15 : 5)));
  }
  invoke('music_command', { args: ['cycle', 'pause'] }).catch(fail);
}
export function pauseBook() { if (B.started && B.playing) invoke('music_set', { name: 'pause', value: 'yes' }).catch(() => {}); }

export function seekBook(t) {
  t = Math.max(0, Math.min((B.duration || 1) - 1, t));
  B.pos = t; drawProgress(); save();
  if (!B.started || !B.tracks.length) { notify(); return; }
  const ti = trackAt(t), local = t - (B.tracks[ti].startOffset || 0);
  if (ti === B.track) { invoke('music_command', { args: ['seek', local.toFixed(2), 'absolute'] }).catch(() => {}); return; }
  B.track = ti; B.loading = true;
  invoke('music_set', { name: 'start', value: local.toFixed(2) })
    .then(() => invoke('music_set', { name: 'playlist-pos', value: String(ti) }))
    .catch(() => {});
}
export const skip = (secs) => seekBook(B.pos + secs);
// Skip lengths from Settings ("10/30" = back 10, forward 30). The buttons show the numbers.
export const skipLens = () => { const [b, f] = String(pref('bSkip')).split('/').map(Number); return { b: b || 10, f: f || 10 }; };
export const skipBack = () => skip(-skipLens().b);
export const skipFwd = () => skip(skipLens().f);
function drawSkips(root = document) {
  const { b, f } = skipLens();
  root.querySelectorAll('#bbBack,#tbBack,#bnBack').forEach((x) => { const t = x.querySelector('text'); if (t) t.textContent = b; x.title = x.ariaLabel = `Back ${b} seconds`; });
  root.querySelectorAll('#bbFwd,#tbFwd,#bnFwd').forEach((x) => { const t = x.querySelector('text'); if (t) t.textContent = f; x.title = x.ariaLabel = `Forward ${f} seconds`; });
}
onPref('bSkip', () => drawSkips());
export function prevChapter() {
  const i = chapterAt(B.chapters, B.pos);
  if (i < 0) return seekBook(0);
  const c = B.chapters[i];
  seekBook(B.pos - c.start > 3 || i === 0 ? c.start : B.chapters[i - 1].start);
}
export function nextChapter() {
  const i = chapterAt(B.chapters, B.pos);
  if (B.chapters[i + 1]) seekBook(B.chapters[i + 1].start);
}
export function setSpeed(v) {
  B.speed = Math.round(Math.max(SPEED_MIN, Math.min(SPEED_MAX, v)) * 20) / 20;
  if (B.started) invoke('music_set', { name: 'speed', value: B.speed.toFixed(2) }).catch(() => {});
  save(); notify();
}
/** minutes, 'chapter', or null to turn off */
export function setSleep(v) {
  B.sleep = v == null ? null : v === 'chapter' ? { chapter: chapterAt(B.chapters, B.pos) } : { end: Date.now() + v * 60000, mins: v };
  notify();
  if (v != null) toast(v === 'chapter' ? 'Sleep timer: stops at the end of this chapter.' : `Sleep timer: stops in ${v} minutes.`);
}

/** Mark a book finished (or not). Works for any book, playing or not. */
export async function setFinished(itemId, on) {
  if (on && B.item?.id === itemId && B.started) { pauseBook(); await closeSession(); B.started = false; B.pos = 0; save(); }
  await absSend('PATCH', `/api/me/progress/${encodeURIComponent(itemId)}`, on ? { isFinished: true } : { isFinished: false, currentTime: 0, progress: 0 });
  window.dispatchEvent(new CustomEvent('book:progress', { detail: { id: itemId, finished: on } }));
  notify();
}

// Music took over the player: close our session and hide the book bar.
window.addEventListener('book:stop', () => { closeSession(); B.started = false; B.playing = false; try { localStorage.setItem('lastAudio', 'music'); } catch {} notify(); });
window.addEventListener('book:toggle', toggleBook);
window.addEventListener('book:next', nextChapter);
window.addEventListener('book:prev', prevChapter);
window.addEventListener('beforeunload', () => { if (B.session) sync(true); });

// ---------- Events from mpv (only while a book owns it) ----------
listen('music-loaded', () => {
  if (!mode.book || !B.loading) return;
  B.loading = false;
  invoke('music_set', { name: 'start', value: 'none' }).catch(() => {});
});
listen('music-prop', ({ payload: { name, value } }) => {
  if (!mode.book || !B.started) return;
  if (name === 'time-pos' && typeof value === 'number') {
    if (B.loading) return;
    B.pos = (B.tracks[B.track]?.startOffset || 0) + value;
    drawProgress();
  } else if (name === 'playlist-pos' && typeof value === 'number' && value >= 0) {
    B.track = value;
  } else if (name === 'pause') {
    const was = B.playing; B.playing = value === false;
    if (was && !B.playing) { B.pausedAt = Date.now(); sync(); save(); }
    notify();
  }
});
listen('music-end', ({ payload }) => {
  if (!mode.book || !B.started) return;
  if (payload.error) { toast(payload.error, true); return; }
  if (payload.eof && B.track >= B.tracks.length - 1 && !B.loading) {
    const id = B.item?.id;
    B.pos = B.duration; B.playing = false;
    closeSession().then(() => id && setFinished(id, true)).then(() => toast('Finished the book.'));
    B.started = false; save(); notify();
  }
});
listen('music-closed', () => { if (mode.book) { B.started = false; B.playing = false; notify(); } });

// Once a second: count listening time, sync every 15 s, run the sleep timer.
setInterval(() => {
  if (!mode.book || !B.started || !B.playing) return;
  B.listened += 1;
  if (Date.now() - B.lastSync > 15000) { sync(); save(); }
  if (B.sleep?.end && Date.now() >= B.sleep.end) { B.sleep = null; pauseBook(); toast('Sleep timer: paused.'); notify(); }
  else if (B.sleep && 'chapter' in B.sleep && chapterAt(B.chapters, B.pos) !== B.sleep.chapter) {
    const c = curChapter(); B.sleep = null; pauseBook(); if (c) seekBook(c.start); toast('Sleep timer: paused at the end of the chapter.'); notify();
  }
  if (B.sleep?.end) drawSleep();
}, 1000);

// ---------- The bar ----------
const bar = document.createElement('div');
bar.id = 'bbar';
bar.hidden = true;
bar.innerHTML = `
  <div class="mb-now">
    <button type="button" class="mb-cover" id="bbCover" title="Now playing"><img alt=""></button>
    <div class="mb-txt"><a class="mb-title" id="bbTitle"></a><div class="mb-sub" id="bbSub"></div><div class="mb-sub bb-ch" id="bbCh"></div></div>
  </div>
  <div class="mb-mid">
    <div class="mb-ctl">
      <button type="button" class="bb-spd" id="bbSpd" title="Speed" aria-label="Speed">1.00×</button>
      <button type="button" class="gb" id="bbPrev" title="Previous chapter" aria-label="Previous chapter">${IC.prev}</button>
      <button type="button" class="gb bb-skip" id="bbBack" title="Back 10 seconds" aria-label="Back 10 seconds">${BI.back10}</button>
      <button type="button" class="mb-play" id="bbPlay" title="Play" aria-label="Play">${IC.play}</button>
      <button type="button" class="gb bb-skip" id="bbFwd" title="Forward 10 seconds" aria-label="Forward 10 seconds">${BI.fwd10}</button>
      <button type="button" class="gb" id="bbNext" title="Next chapter" aria-label="Next chapter">${IC.next}</button>
      <button type="button" class="gb" id="bbSleep" title="Sleep timer" aria-label="Sleep timer">${BI.moon}<i class="bb-sl"></i></button>
    </div>
    <div class="mb-seek"><span id="bbPos">0:00</span><div class="mseek" id="bbSeek"><div class="track"><i></i></div><b></b></div><span id="bbRem">0:00</span></div>
  </div>
  <div class="mb-right">
    <span class="bb-left" id="bbLeft"></span>
    <button type="button" class="gb bb-fa" id="bbFa" title="Follow along" aria-label="Follow along">${FOLLOW_ICON}</button>
    <button type="button" class="gb bb-mark" id="bbMark" title="Bookmarks (B)" aria-label="Bookmarks">${MARK}<i class="bb-bn"></i></button>
    <button type="button" class="gb" id="bbChap" title="Chapters" aria-label="Chapters">${BI.chapters}</button>
    <button type="button" class="gb" id="bbMute" title="Mute" aria-label="Mute">${IC.vol}</button>
    <div class="mseek vol" id="bbVol"><div class="track"><i></i></div><b></b></div>
    <button type="button" class="gb" id="bbExp" title="Now playing" aria-label="Now playing">${IC.expand}</button>
  </div>`;
document.body.appendChild(bar);
const pop = document.createElement('div');
pop.id = 'bbPop'; pop.className = 'bb-pop off';
document.body.appendChild(pop);
const $ = (id) => bar.querySelector('#' + id);

let lastCover = null;
function draw() {
  drawTop();
  const show = mode.book && !!B.item;
  bar.hidden = !show;
  if (show) document.body.classList.add('has-mbar');
  if (!show) { closePop(); return; }
  const it = B.item, md = it.media?.metadata || {};
  if (it.id !== lastCover) {
    lastCover = it.id;
    const im = bar.querySelector('#bbCover img');
    im.classList.remove('in'); im.onload = () => im.classList.add('in'); im.onerror = () => im.classList.remove('in');
    im.src = absCover(it, 160);
  }
  const href = `#/audiobooks/book/${encodeURIComponent(it.id)}`;
  const t = $('bbTitle'); t.textContent = md.title || ''; t.href = href;
  const au = md.authors?.[0];
  $('bbSub').innerHTML = au?.id ? `<a href="#/audiobooks/author/${encodeURIComponent(au.id)}">${esc(md.authorName || au.name)}</a>` : esc(md.authorName || '');
  const play = $('bbPlay'); const showPause = B.playing && B.started;
  if (play.dataset.st !== String(showPause)) { play.dataset.st = String(showPause); play.innerHTML = showPause ? IC.pause : IC.play; play.title = showPause ? 'Pause' : 'Play'; play.classList.remove('morph'); void play.offsetWidth; play.classList.add('morph'); }
  $('bbSpd').textContent = B.speed.toFixed(2) + '×';
  $('bbSpd').classList.toggle('on', B.speed !== 1);
  $('bbMute').innerHTML = M.muted || M.volume === 0 ? IC.muted : IC.vol;
  setFill($('bbVol'), M.muted ? 0 : M.volume / 100);
  $('bbPrev').disabled = $('bbNext').disabled = !B.chapters.length;
  $('bbChap').hidden = !B.chapters.length;
  drawSleep();
  drawMarkBadge();
  drawProgress();
  if (pop.dataset.kind && !pop.classList.contains('off')) fillPop(pop.dataset.kind);
}
function drawSleep() {
  const s = $('bbSleep'); s.classList.toggle('on', !!B.sleep);
  const lbl = B.sleep?.end ? Math.max(1, Math.ceil((B.sleep.end - Date.now()) / 60000)) + 'm' : B.sleep ? 'ch' : '';
  s.querySelector('.bb-sl').textContent = lbl;
  s.title = B.sleep?.end ? `Sleep timer: ${lbl} left` : B.sleep ? 'Sleep timer: end of chapter' : 'Sleep timer';
}
function setFill(el, f) { f = Math.max(0, Math.min(1, f || 0)); el.querySelector('i').style.width = f * 100 + '%'; el.querySelector('b').style.left = f * 100 + '%'; }
let dragging = false;
/** The bar scrubs through the current chapter (or the whole book when it has no chapters). */
function span() {
  const c = curChapter();
  if (!c) return { start: 0, end: B.duration || 1 };
  return { start: c.start, end: c.end || B.duration };
}
function drawProgress() {
  drawTopProgress();
  if (bar.hidden) return;
  const c = curChapter();
  $('bbCh').textContent = c?.title || '';
  bar.classList.toggle('playing', B.playing && B.started);
  $('bbLeft').textContent = B.duration ? `${hm((B.duration - B.pos) / B.speed)} left` : '';
  if (dragging) return;
  const { start, end } = span();
  $('bbPos').textContent = clock(B.pos - start); $('bbRem').textContent = '-' + clock(end - B.pos);
  setFill($('bbSeek'), (B.pos - start) / Math.max(1, end - start));
  drawTicks($('bbSeek'));
  if (pop.dataset.kind === 'marks' && !pop.classList.contains('off')) markAt();
  if (pop.dataset.kind === 'chapters' && !pop.classList.contains('off')) markChapter();
}
function slider(el, onMove, onDone) {
  el.addEventListener('pointerdown', (e) => {
    const r = el.getBoundingClientRect();
    const at = (ev) => Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
    el.setPointerCapture(e.pointerId); el.classList.add('drag');
    onMove(at(e));
    const mv = (ev) => onMove(at(ev));
    const up = (ev) => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.classList.remove('drag'); onDone?.(at(ev)); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
  });
}
slider($('bbSeek'), (f) => { dragging = true; const { start, end } = span(); setFill($('bbSeek'), f); $('bbPos').textContent = clock(f * (end - start)); $('bbRem').textContent = '-' + clock((1 - f) * (end - start)); },
  (f) => { dragging = false; const { start, end } = span(); seekBook(start + f * (end - start)); });
slider($('bbVol'), (f) => { setVolume(f * 100); draw(); });
$('bbPlay').onclick = toggleBook;
$('bbBack').onclick = skipBack;
$('bbFwd').onclick = skipFwd;
$('bbPrev').onclick = prevChapter;
$('bbNext').onclick = nextChapter;
$('bbMute').onclick = () => { toggleMute(); draw(); };
$('bbSpd').onclick = (e) => togglePop('speed', e.currentTarget);
$('bbSleep').onclick = (e) => togglePop('sleep', e.currentTarget);
$('bbChap').onclick = (e) => togglePop('chapters', e.currentTarget);
$('bbMark').onclick = (e) => togglePop('marks', e.currentTarget);
onMusic(() => { if (mode.book) draw(); });
bar.addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b) return; b.classList.remove('tap'); void b.offsetWidth; b.classList.add('tap'); });

// ---------- Top-bar player: on Movies & TV the book moves up into the top bar, like music ----------
const tb = document.createElement('div');
tb.id = 'tbook'; tb.className = 'tp off';
tb.innerHTML = `
  <button type="button" class="tp-cv" id="tbCover" title="Back to Audiobooks" aria-label="Back to Audiobooks"><img alt=""><span class="go">${IC.expand}</span></button>
  <div class="tp-mid">
    <div class="tp-r1"><div class="tp-txt"><div class="tp-t" id="tbTitle"></div><div class="tp-s tb-ch" id="tbCh"></div></div>
      <button type="button" class="gb tb-skip" id="tbBack" title="Back 10 seconds" aria-label="Back 10 seconds">${BI.back10}</button>
      <button type="button" class="tp-play" id="tbPlay" title="Play" aria-label="Play">${IC.play}</button>
      <button type="button" class="gb tb-skip" id="tbFwd" title="Forward 10 seconds" aria-label="Forward 10 seconds">${BI.fwd10}</button></div>
    <div class="tp-sk"><span id="tbPos">0:00</span><div class="mseek" id="tbSeek"><div class="track"><i></i></div><b></b></div><span id="tbRem">0:00</span></div>
  </div>
  <div class="tp-v">
    <div class="tp-r2"><button type="button" class="bb-spd tb-spd" id="tbSpd" title="Speed" aria-label="Speed">1.00×</button></div>
    <div class="tp-vol"><button type="button" class="gb" id="tbMute" title="Mute" aria-label="Mute">${IC.vol}</button><div class="mseek vol" id="tbVol"><div class="track"><i></i></div><b></b></div></div>
  </div>`;
const TB = (id) => tb.querySelector('#' + id);
// Floats at the bottom right now (fplayer.js), not in the top bar.
function mountTop() { mountFloat(tb); }
let tbCover = null, tbDrag = false;
function drawTop() {
  mountTop();
  const show = mode.book && !!B.item && !document.body.classList.contains('tab-music');
  tb.classList.toggle('off', !show);
  syncFloat();
  if (!show) return;
  const it = B.item;
  if (it.id !== tbCover) {
    tbCover = it.id;
    const im = TB('tbCover').querySelector('img');
    im.classList.remove('in'); im.onload = () => im.classList.add('in'); im.onerror = () => im.classList.remove('in');
    im.src = absCover(it, 120);
  }
  setTitle(TB('tbTitle'), it.media?.metadata?.title);
  const play = TB('tbPlay'); const showPause = B.playing && B.started;
  if (play.dataset.st !== String(showPause)) { play.dataset.st = String(showPause); play.innerHTML = showPause ? IC.pause : IC.play; play.title = showPause ? 'Pause' : 'Play'; }
  const sp = TB('tbSpd'); sp.textContent = B.speed.toFixed(2) + '×'; sp.classList.toggle('on', B.speed !== 1);
  TB('tbMute').innerHTML = M.muted || M.volume === 0 ? IC.muted : IC.vol;
  setFill(TB('tbVol'), M.muted ? 0 : M.volume / 100);
  drawTopProgress();
}
function drawTopProgress() {
  if (tb.classList.contains('off')) return;
  const c = curChapter();
  TB('tbCh').textContent = c?.title || (B.item?.media?.metadata?.authorName || '');
  if (tbDrag) return;
  const { start, end } = span();
  TB('tbPos').textContent = clock(B.pos - start); TB('tbRem').textContent = '-' + clock(end - B.pos);
  setFill(TB('tbSeek'), (B.pos - start) / Math.max(1, end - start)); setProg((B.pos - start) / Math.max(1, end - start));
}
slider(TB('tbSeek'), (f) => { tbDrag = true; const { start, end } = span(); setFill(TB('tbSeek'), f); TB('tbPos').textContent = clock(f * (end - start)); TB('tbRem').textContent = '-' + clock((1 - f) * (end - start)); },
  (f) => { tbDrag = false; const { start, end } = span(); seekBook(start + f * (end - start)); });
slider(TB('tbVol'), (f) => { setVolume(f * 100); draw(); });
TB('tbPlay').onclick = toggleBook;
TB('tbBack').onclick = skipBack;
TB('tbFwd').onclick = skipFwd;
drawSkips();
TB('tbMute').onclick = () => { toggleMute(); draw(); };
TB('tbSpd').onclick = (e) => togglePop('speed', e.currentTarget);
TB('tbCover').onclick = () => { location.hash = B.item ? `#/audiobooks/book/${encodeURIComponent(B.item.id)}` : '#/audiobooks'; };
tb.addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b) return; b.classList.remove('tap'); void b.offsetWidth; b.classList.add('tap'); });
// Tabs change the body class: slide the top player in or out.
new MutationObserver(() => { if (mode.book) drawTop(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
// Starting a movie or episode pauses the book.
window.addEventListener('video:start', () => { if (mode.book) pauseBook(); });

// ---------- Pop-ups: speed, sleep timer, chapters ----------
function togglePop(kind, anchor) {
  if (pop.dataset.kind === kind && !pop.classList.contains('off')) return closePop();
  pop.dataset.kind = kind;
  pop.className = 'bb-pop ' + kind;
  fillPop(kind);
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth;
  pop.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
  if (r.top < window.innerHeight / 2) { pop.style.top = (r.bottom + 10) + 'px'; pop.style.bottom = 'auto'; pop.classList.add('down'); }
  else { pop.style.top = 'auto'; pop.style.bottom = (window.innerHeight - (bar.contains(anchor) ? bar.getBoundingClientRect().top : r.top) + 10) + 'px'; }
  document.querySelectorAll('.pop-on').forEach((b) => b.classList.remove('pop-on'));
  anchor.classList.add('pop-on');
  if (kind === 'chapters') pop.querySelector('.cur')?.scrollIntoView({ block: 'center' });
}
function closePop() { pop.classList.add('off'); document.querySelectorAll('.pop-on').forEach((b) => b.classList.remove('pop-on')); }
document.addEventListener('pointerdown', (e) => { if (!pop.classList.contains('off') && !pop.contains(e.target) && !e.target.closest('#bbSpd,#bbSleep,#bbChap,#bbMark,#bnSpd,#bnSleep,#tbSpd,.bm-toast')) closePop(); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePop(); });

const STOPS = Array.from({ length: Math.round((SPEED_MAX - SPEED_MIN) / SPEED_STEP) + 1 }, (_, i) => Math.round((SPEED_MIN + i * SPEED_STEP) * 100) / 100);
const MAJOR = [0.9, 1, 1.25, 1.5, 1.75, 2];
const LABELS = [1, 1.25, 1.5, 1.75, 2]; // 0.9 sits too close to 1.0 for a label
const pct = (v) => ((v - SPEED_MIN) / (SPEED_MAX - SPEED_MIN)) * 100;
function fillPop(kind) {
  if (kind === 'speed') {
    if (!pop.querySelector('.bb-trk')) {
      pop.innerHTML = `<div class="bb-big"><b></b><span>×</span></div>
        <div class="bb-srow"><button type="button" class="gb bb-ani" data-sp="-1" title="Slower" aria-label="Slower">${BI.tortoise}</button>
        <div class="bb-trk" role="slider" aria-label="Playback speed" tabindex="0"><div class="rail"><div class="fill"></div>
          ${STOPS.map((v) => `<span class="stop${MAJOR.includes(v) ? ' maj' : ''}" style="left:${pct(v)}%"></span>${LABELS.includes(v) ? `<span class="lbl" data-v="${v}" style="left:${pct(v)}%">${v.toFixed(2).replace(/0$/, '')}×</span>` : ''}`).join('')}
          <b class="thumb"></b></div></div>
        <button type="button" class="gb bb-ani" data-sp="1" title="Faster" aria-label="Faster">${BI.hare}</button></div>`;
      const trk = pop.querySelector('.bb-trk');
      const at = (ev) => { const r = trk.querySelector('.rail').getBoundingClientRect(); return SPEED_MIN + Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * (SPEED_MAX - SPEED_MIN); };
      trk.addEventListener('pointerdown', (e) => {
        trk.setPointerCapture(e.pointerId); trk.classList.add('drag'); setSpeed(at(e));
        const mv = (ev) => setSpeed(at(ev));
        const up = () => { trk.removeEventListener('pointermove', mv); trk.removeEventListener('pointerup', up); trk.classList.remove('drag'); };
        trk.addEventListener('pointermove', mv); trk.addEventListener('pointerup', up);
      });
      trk.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setSpeed(B.speed - SPEED_STEP); } if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setSpeed(B.speed + SPEED_STEP); } });
      pop.querySelectorAll('[data-sp]').forEach((b) => (b.onclick = () => setSpeed(B.speed + Number(b.dataset.sp) * SPEED_STEP)));
    }
    pop.querySelector('.bb-big b').textContent = B.speed.toFixed(2);
    pop.querySelector('.fill').style.width = pct(B.speed) + '%';
    pop.querySelector('.thumb').style.left = pct(B.speed) + '%';
    pop.querySelectorAll('.stop').forEach((s, i) => s.classList.toggle('lit', STOPS[i] <= B.speed + 0.001));
    pop.querySelectorAll('.lbl').forEach((l) => l.classList.toggle('cur', Math.abs(Number(l.dataset.v) - B.speed) < 0.001));
    pop.querySelector('.bb-trk').setAttribute('aria-valuenow', B.speed.toFixed(2));
  } else if (kind === 'sleep') {
    const cur = B.sleep?.end ? B.sleep.mins : B.sleep ? 'chapter' : null;
    const opts = [[null, 'Off'], [15, '15 minutes'], [30, '30 minutes'], [45, '45 minutes'], [60, '1 hour'], ['chapter', 'End of chapter']];
    pop.innerHTML = `<div class="bb-ph">Sleep timer</div>` + opts.map(([v, l]) => `<button type="button" class="bb-mi${cur === v ? ' on' : ''}" data-sl="${v ?? ''}">${l}${cur === v ? BI.check : ''}</button>`).join('');
    pop.querySelectorAll('[data-sl]').forEach((b) => (b.onclick = () => { const v = b.dataset.sl; setSleep(v === '' ? null : v === 'chapter' ? 'chapter' : Number(v)); closePop(); }));
  } else if (kind === 'marks') {
    fillMarks();
  } else if (kind === 'chapters') {
    if (pop.dataset.for !== B.item?.id || pop.querySelectorAll('.bb-chi').length !== B.chapters.length) {
      pop.dataset.for = B.item?.id || '';
      pop.innerHTML = `<div class="bb-ph"><span>Chapters</span><span class="t2" id="bbChN"></span></div><div class="bb-chl">`
        + B.chapters.map((c, i) => `<button type="button" class="bb-chi" data-i="${i}"><span class="n">${i + 1}</span><span class="t">${esc(c.title || 'Chapter ' + (i + 1))}</span><span class="d">${clock(c.end - c.start)}</span></button>`).join('') + '</div>';
      pop.querySelectorAll('.bb-chi').forEach((b) => (b.onclick = () => { const c = B.chapters[Number(b.dataset.i)]; if (c) { if (!B.started) playBook(B.item.id, { at: c.start }); else seekBook(c.start); } }));
    }
    markChapter();
  }
}
function markChapter() {
  const ci = chapterAt(B.chapters, B.pos);
  pop.querySelectorAll('.bb-chi').forEach((b, i) => { b.classList.toggle('cur', i === ci); b.classList.toggle('past', i < ci); });
  const n = pop.querySelector('#bbChN'); if (n) n.textContent = ci >= 0 ? `${ci + 1} of ${B.chapters.length}` : '';
}

// ---------- Bookmarks (kept in Audiobookshelf, see bookmarks.js) ----------
let markEdit = null, markFresh = null, markKey = '';
const markJump = (t) => { if (!B.item) return; if (!B.started) playBook(B.item.id, { at: t }); else seekBook(t); };
function drawMarkBadge() {
  const n = B.item ? bookmarksFor(B.item.id).length : 0;
  const i = $('bbMark').querySelector('.bb-bn'); i.textContent = n || ''; i.hidden = !n;
  $('bbMark').title = n ? `Bookmarks (${n}) · press B to save your spot` : 'Bookmarks · press B to save your spot';
}
/** Small gold ticks on a seek bar for bookmarks inside the part it shows. */
function drawTicks(el) {
  if (!el || !B.item) return;
  const { start, end } = span();
  const ts = bookmarksFor(B.item.id).map((b) => b.time).filter((t) => t >= start && t <= end);
  const key = `${start}|${end}|${ts.join(',')}`;
  if (el.dataset.ticks === key) return;
  el.dataset.ticks = key;
  el.querySelectorAll('.bm-tick').forEach((x) => x.remove());
  ts.forEach((t) => { const x = document.createElement('span'); x.className = 'bm-tick'; x.style.left = ((t - start) / Math.max(1, end - start)) * 100 + '%'; el.appendChild(x); });
}
function markAt() { const a = pop.querySelector('#bmAt'); if (a) a.textContent = `Saves your spot at ${clock(B.pos)}`; const inp = pop.querySelector('#bmName'); if (inp && document.activeElement !== inp && !inp.dataset.typed) inp.value = curChapter()?.title || ''; }
function fillMarks() {
  if (!B.item) return;
  const id = B.item.id, list = bookmarksFor(id);
  const key = `${id}|${list.map((b) => b.time + ':' + b.title).join(',')}|${markEdit}|${markFresh}`;
  if (key !== markKey || !pop.querySelector('#bmList')) {
    markKey = key;
    if (!pop.querySelector('#bmList') || pop.dataset.for !== 'marks:' + id) {
      pop.dataset.for = 'marks:' + id;
      pop.innerHTML = `<div class="bb-ph"><span>Bookmarks</span><span class="t2" id="bmN"></span></div>
        <form class="bm-add" id="bmAdd"><input id="bmName" maxlength="120" placeholder="Name this bookmark" aria-label="Bookmark name" autocomplete="off"><button type="submit" class="btn small">${line('<path d="M12 5v14M5 12h14"/>', 16)}<span>Add</span></button></form>
        <div class="bm-at" id="bmAt"></div>
        <div class="bm-list" id="bmList"></div>
        <div class="bm-sync">${line('<path d="M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5"/>', 13)}Synced with Audiobookshelf</div>`;
      const inp = pop.querySelector('#bmName');
      inp.oninput = () => { inp.dataset.typed = inp.value ? '1' : ''; };
      inp.onkeydown = (e) => e.stopPropagation();
      pop.querySelector('#bmAdd').onsubmit = (e) => {
        e.preventDefault();
        saveMark(inp.value || curChapter()?.title).then(() => { inp.dataset.typed = ''; inp.value = ''; inp.blur(); markAt(); });
      };
    }
    pop.querySelector('#bmN').textContent = list.length ? `${list.length} in this book` : '';
    const box = pop.querySelector('#bmList');
    box.innerHTML = listHtml(id, B.chapters, { editing: markEdit, fresh: markFresh });
    wireList(box, id, markJump, (t) => { markEdit = t; fillMarks(); });
  }
  markAt();
}
async function saveMark(title) {
  if (!B.item) return null;
  try {
    const t = await addBookmark(B.item.id, B.pos, title || curChapter()?.title || 'Bookmark');
    markFresh = t; return t;
  } catch (e) { toast(String(e), true); return null; }
}
/** The B key: save the spot right away, with a Rename button in the note. */
async function quickMark() {
  const t = await saveMark();
  if (t == null) return;
  actionToast(`Bookmark saved at ${clock(t)}`, 'Rename', () => {
    markEdit = t;
    const a = nowOpen ? null : $('bbMark');
    if (nowOpen) { nowPane = 'marks'; drawPane(); drawNowMarks(); }
    else if (pop.dataset.kind !== 'marks' || pop.classList.contains('off')) togglePop('marks', a); else fillMarks();
  });
}
onBookmarks(() => {
  if (!B.item) return;
  drawMarkBadge(); drawTicks($('bbSeek'));
  if (pop.dataset.kind === 'marks' && !pop.classList.contains('off')) fillMarks();
  if (nowOpen) { drawTicks(n$('bnSeek')); drawNowMarks(); }
});
// Refresh from Audiobookshelf when a book loads and now and then (bookmarks made on the phone show up).
let marksFor = null;
onBook(() => { if (B.item && B.item.id !== marksFor) { marksFor = B.item.id; markEdit = markFresh = null; loadBookmarks(true); } });
if (B.item) { marksFor = B.item.id; loadBookmarks(true); }
setInterval(() => { if (B.item && mode.book) loadBookmarks(); }, 60000);

// Space = play/pause while a book owns the player (not while typing or watching video).
window.addEventListener('keydown', (e) => {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
  const vp = document.getElementById('player');
  if (typing || (vp && !vp.hidden) || !mode.book) return;
  if (e.code === 'Space' && B.item && location.hash.startsWith('#/audiobooks')) { e.preventDefault(); toggleBook(); }
  if ((e.key === 'b' || e.key === 'B') && !e.ctrlKey && !e.metaKey && !e.altKey && B.item && (B.started || nowOpen)) { e.preventDefault(); quickMark(); }
});

// After a restart, show the last book in the bar (paused) if a book was the last thing playing.
if (B.item && localStorage.getItem('lastAudio') === 'book') enterBookMode();
draw();

// ---------- Now playing: the full-screen book player ----------
const now = document.createElement('div');
now.id = 'bnow'; now.hidden = true;
document.body.appendChild(now);
let nowOpen = false, nowFor = null, nowPane = ['about', 'follow', 'marks'].includes(localStorage.getItem('bnowPane')) ? localStorage.getItem('bnowPane') : 'chapters';
const plain = (html) => { const d = new DOMParser().parseFromString(String(html || ''), 'text/html'); d.querySelectorAll('br,p,div,li').forEach((n) => n.append('\n')); return (d.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim(); };
export function openBookNow(pane) {
  if (!B.item) return;
  if (pane) { nowPane = pane; try { localStorage.setItem('bnowPane', pane); } catch {} }
  nowOpen = true; now.hidden = false; now.classList.remove('closing'); document.body.classList.add('bnow-open');
  closePop(); buildNow();
}
export function closeBookNow() {
  if (!nowOpen) return;
  nowOpen = false; now.classList.add('closing'); closePop(); syncFollow();
  setTimeout(() => { if (!nowOpen) { now.hidden = true; now.classList.remove('closing'); document.body.classList.remove('bnow-open'); } }, 280);
}
$('bbCover').onclick = () => openBookNow();
$('bbExp').onclick = () => openBookNow();
window.addEventListener('hashchange', closeBookNow);
window.addEventListener('keydown', (e) => { if (nowOpen && e.key === 'Escape' && pop.classList.contains('off')) { e.preventDefault(); closeBookNow(); } });
window.addEventListener('book:stop', closeBookNow);
const n$ = (id) => now.querySelector('#' + id);
function buildNow() {
  const it = B.item; if (!it) return closeBookNow();
  nowFor = it.id;
  const m = it.media?.metadata || {}, au = m.authors?.[0];
  const desc = plain(m.description);
  const facts = [['Author', m.authorName], ['Narrator', m.narratorName], ['Length', B.duration ? hm(B.duration) + (B.chapters.length ? ` · ${B.chapters.length} chapters` : '') : ''], ['Series', (m.seriesName || '').replace(/ #(\S+)/g, ' · Book $1')], ['Published', m.publishedYear], ['Genres', (m.genres || []).join(', ')]].filter(([, v]) => v);
  now.innerHTML = `
    <div class="mn-bg"><img src="${absCover(it, 600)}" alt="" onload="this.classList.add('in')" onerror="this.remove()"></div>
    <div class="mn-top"><button type="button" class="gb sq" id="bnClose" title="Close" aria-label="Close">${line('<path d="M6 9l6 6 6-6"/>')}</button>
      <div class="mn-from"><div class="kicker">NOW PLAYING</div><div class="t1">Audiobooks</div></div>
      <a class="gb sq" id="bnBook" href="#/audiobooks/book/${encodeURIComponent(it.id)}" title="Open the book page" aria-label="Open the book page">${line('<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/>')}</a></div>
    <div class="bn-body">
      <div class="bn-left">
        <div class="bn-cover" id="bnCover"><span>${esc(m.title || '')}</span><img src="${absCover(it, 800)}" alt="" onload="this.classList.add('in')" onerror="this.remove()"></div>
        <div class="disp bn-title">${esc(m.title || '')}</div>
        <div class="bn-meta">${au?.id ? `<a href="#/audiobooks/author/${encodeURIComponent(au.id)}">${esc(m.authorName || au.name)}</a>` : esc(m.authorName || '')}${m.narratorName ? ` &nbsp;·&nbsp; Read by ${esc(m.narratorName)}` : ''}</div>
        <div class="bn-ch" id="bnCh"></div>
        <div class="mb-seek bn-seek"><span id="bnPos">0:00</span><div class="mseek" id="bnSeek"><div class="track"><i></i></div><b></b></div><span id="bnRem">0:00</span></div>
        <div class="bn-ctl">
          <button type="button" class="bb-spd" id="bnSpd" title="Speed" aria-label="Speed">1.00×</button>
          <button type="button" class="gb sq" id="bnPrev" title="Previous chapter" aria-label="Previous chapter">${IC.prev}</button>
          <button type="button" class="gb bn-skip" id="bnBack" title="Back 10 seconds" aria-label="Back 10 seconds">${BI.back10}</button>
          <button type="button" class="mb-play xl" id="bnPlay" aria-label="Play">${IC.play}</button>
          <button type="button" class="gb bn-skip" id="bnFwd" title="Forward 10 seconds" aria-label="Forward 10 seconds">${BI.fwd10}</button>
          <button type="button" class="gb sq" id="bnNext" title="Next chapter" aria-label="Next chapter">${IC.next}</button>
          <button type="button" class="gb sq" id="bnSleep" title="Sleep timer" aria-label="Sleep timer">${BI.moon}<i class="bb-sl"></i></button>
        </div>
        <div class="bn-book"><span>Book</span><div class="bk-prog thin"><i id="bnBookBar"></i></div><span id="bnBookTxt"></span></div>
        <div class="mn-bot bn-bot"><button type="button" class="gb" id="bnMute" aria-label="Mute">${IC.vol}</button><div class="mseek vol" id="bnVol"><div class="track"><i></i></div><b></b></div>
          <span class="sp"></span>
          <button type="button" class="gb mode" data-pane="follow" title="Follow along" aria-label="Follow along">${FOLLOW_ICON}</button>
          <button type="button" class="gb mode bn-markbtn" data-pane="marks" title="Bookmarks (B)" aria-label="Bookmarks">${MARK}<i class="bb-bn"></i></button>
          ${B.chapters.length ? `<button type="button" class="gb mode" data-pane="chapters" title="Chapters" aria-label="Chapters">${BI.chapters}</button>` : ''}
          <button type="button" class="gb mode" data-pane="about" title="About this book" aria-label="About this book">${line('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>')}</button></div>
      </div>
      <div class="bn-right">
        ${B.chapters.length ? `<div class="bn-pane" data-pane="chapters"><div class="bn-card"><div class="bn-head"><h2 class="disp">CHAPTERS</h2><span class="t2" id="bnChN"></span></div>
          <div class="bn-list" id="bnList">${B.chapters.map((c, i) => `<button type="button" class="bk-chi bn-chi" data-i="${i}"><span class="n">${i + 1}</span><span class="t">${esc(c.title || 'Chapter ' + (i + 1))}</span><span class="tk">${BI.check}</span><span class="left"></span><span class="d">${clock(c.end - c.start)}</span></button>`).join('')}</div></div></div>` : ''}
        <div class="bn-pane" data-pane="marks"><div class="bn-card"><div class="bn-head"><h2 class="disp">BOOKMARKS</h2><span class="t2" id="bnMkN"></span></div>
          <form class="bm-add" id="bnMkAdd"><input id="bnMkName" maxlength="120" placeholder="Name this bookmark" aria-label="Bookmark name" autocomplete="off"><button type="submit" class="btn small">${line('<path d="M12 5v14M5 12h14"/>', 16)}<span>Add</span></button></form>
          <div class="bm-at" id="bnMkAt"></div>
          <div class="bn-list bm-list" id="bnMkList"></div>
          <div class="bm-sync">${line('<path d="M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2M20 4v5h-5M4 20v-5h5"/>', 13)}Synced with Audiobookshelf</div></div></div>
        ${followHTML('now', `<button type="button" class="gb sq fa-popbtn" title="Pop out into its own window" aria-label="Pop out into its own window">${POP_ICON}</button>`)}
        <div class="bn-pane" data-pane="about"><div class="bn-card bn-about"><div class="bn-head"><h2 class="disp">ABOUT THIS BOOK</h2></div>
          <div class="bn-scroll">${desc ? `<p>${esc(desc)}</p>` : '<p class="t2">No description.</p>'}
          <div class="bn-facts">${facts.map(([k, v]) => `<span>${k}</span><b>${esc(v)}</b>`).join('')}</div></div></div></div>
      </div>
    </div>`;
  if (!B.chapters.length && nowPane === 'chapters') nowPane = 'about';
  n$('bnClose').onclick = closeBookNow;
  n$('bnPlay').onclick = toggleBook;
  n$('bnBack').onclick = skipBack;
  n$('bnFwd').onclick = skipFwd;
  drawSkips();
  n$('bnPrev').onclick = prevChapter;
  n$('bnNext').onclick = nextChapter;
  n$('bnSpd').onclick = (e) => togglePop('speed', e.currentTarget);
  n$('bnSleep').onclick = (e) => togglePop('sleep', e.currentTarget);
  n$('bnMute').onclick = () => { toggleMute(); drawNow(); };
  slider(n$('bnSeek'), (f) => { nowDrag = true; const { start, end } = span(); setFill(n$('bnSeek'), f); n$('bnPos').textContent = clock(f * (end - start)); n$('bnRem').textContent = '-' + clock((1 - f) * (end - start)); },
    (f) => { nowDrag = false; const { start, end } = span(); seekBook(start + f * (end - start)); });
  slider(n$('bnVol'), (f) => { setVolume(f * 100); drawNow(); draw(); });
  now.querySelectorAll('.mode[data-pane]').forEach((b) => (b.onclick = () => { nowPane = b.dataset.pane; try { localStorage.setItem('bnowPane', nowPane); } catch {} drawPane(); }));
  n$('bnList')?.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b) return; const c = B.chapters[Number(b.dataset.i)]; if (!c) return; if (!B.started) playBook(B.item.id, { at: c.start }); else seekBook(c.start); });
  now.querySelector('.fa-popbtn').onclick = popOut;
  const mkIn = n$('bnMkName');
  mkIn.oninput = () => { mkIn.dataset.typed = mkIn.value ? '1' : ''; };
  mkIn.onkeydown = (e) => e.stopPropagation();
  n$('bnMkAdd').onsubmit = (e) => { e.preventDefault(); saveMark(mkIn.value || curChapter()?.title).then(() => { mkIn.dataset.typed = ''; mkIn.value = ''; mkIn.blur(); }); };
  nowMarkKey = ''; fBound = null; drawPane(); drawNow(true); drawNowMarks();
}
let nowDrag = false, nowCh = -2;
function drawPane() {
  now.querySelectorAll('.bn-pane').forEach((p) => p.classList.toggle('off', p.dataset.pane !== nowPane));
  now.querySelectorAll('.mode[data-pane]').forEach((b) => b.classList.toggle('on', b.dataset.pane === nowPane));
  if (nowPane === 'chapters') scrollCur(true);
  syncFollow();
}
function scrollCur(force) { const l = n$('bnList'), c = l?.querySelector('.cur'); if (l && c && (force || !l.matches(':hover'))) l.scrollTo({ top: c.offsetTop - l.clientHeight / 3, behavior: force ? 'auto' : 'smooth' }); }
function drawNow(first) {
  if (!nowOpen) return;
  if (!B.item) return closeBookNow();
  if (B.item.id !== nowFor) return buildNow();
  const playing = B.playing && B.started;
  const pb = n$('bnPlay');
  if (pb.dataset.st !== String(playing)) { pb.dataset.st = String(playing); pb.innerHTML = playing ? IC.pause : IC.play; pb.setAttribute('aria-label', playing ? 'Pause' : 'Play'); }
  n$('bnCover').classList.toggle('paused', !playing);
  n$('bnSpd').textContent = B.speed.toFixed(2) + '×'; n$('bnSpd').classList.toggle('on', B.speed !== 1);
  const sl = n$('bnSleep'); sl.classList.toggle('on', !!B.sleep);
  sl.querySelector('.bb-sl').textContent = B.sleep?.end ? Math.max(1, Math.ceil((B.sleep.end - Date.now()) / 60000)) + 'm' : B.sleep ? 'ch' : '';
  n$('bnPrev').disabled = n$('bnNext').disabled = !B.chapters.length;
  n$('bnMute').innerHTML = M.muted || M.volume === 0 ? IC.muted : IC.vol;
  setFill(n$('bnVol'), M.muted ? 0 : M.volume / 100);
  const c = curChapter(), ci = chapterAt(B.chapters, B.pos);
  n$('bnCh').textContent = c?.title || '';
  drawTicks(n$('bnSeek'));
  const mkAt = n$('bnMkAt'); if (mkAt) { mkAt.textContent = `Saves your spot at ${clock(B.pos)}`; const mi = n$('bnMkName'); if (document.activeElement !== mi && !mi.dataset.typed) mi.value = c?.title || ''; }
  if (!nowDrag) { const { start, end } = span(); n$('bnPos').textContent = clock(B.pos - start); n$('bnRem').textContent = '-' + clock(end - B.pos); setFill(n$('bnSeek'), (B.pos - start) / Math.max(1, end - start)); }
  const f = B.duration ? B.pos / B.duration : 0;
  n$('bnBookBar').style.width = (f * 100).toFixed(2) + '%';
  n$('bnBookTxt').textContent = B.duration ? `${Math.round(f * 100)}% · ${hm((B.duration - B.pos) / B.speed)} left` : '';
  const chN = n$('bnChN'); if (chN) chN.textContent = ci >= 0 ? `${ci + 1} of ${B.chapters.length}` : plural(B.chapters.length);
  now.querySelectorAll('.bn-chi').forEach((b, i) => {
    b.classList.toggle('cur', i === ci); b.classList.toggle('past', i < ci);
    b.querySelector('.left').textContent = i === ci ? `${clock(B.chapters[i].end - B.pos)} left` : '';
  });
  if (ci !== nowCh) { const was = nowCh; nowCh = ci; if (!first && was !== -2) scrollCur(false); }
}
const plural = (n) => `${n} chapter${n === 1 ? '' : 's'}`;
let nowMarkKey = '';
function drawNowMarks() {
  if (!nowOpen || !B.item) return;
  const id = B.item.id, list = bookmarksFor(id);
  const key = `${id}|${list.map((b) => b.time + ':' + b.title).join(',')}|${markEdit}|${markFresh}`;
  const n = now.querySelector('.bn-markbtn .bb-bn'); if (n) { n.textContent = list.length || ''; n.hidden = !list.length; }
  if (key === nowMarkKey) return;
  nowMarkKey = key;
  n$('bnMkN').textContent = list.length ? `${list.length} in this book` : '';
  const box = n$('bnMkList');
  box.innerHTML = listHtml(id, B.chapters, { editing: markEdit, fresh: markFresh });
  wireList(box, id, markJump, (t) => { markEdit = t; drawNowMarks(); });
}
onBook(() => drawNow());
onMusic(() => { if (mode.book) drawNow(); });
setInterval(() => { if (nowOpen && B.playing) drawNow(); }, 1000);


// ---------- Follow along: right panel, and its own pop-out window ----------
// The Follow along button in the bottom bar opens a panel on the right, like Music's queue.
// From there it can open in Now playing, or pop out into its own window (and come back).
const panel = document.createElement('aside');
panel.id = 'bpanel'; panel.className = 'bpanel'; panel.setAttribute('aria-label', 'Follow along');
panel.innerHTML = followHTML('panel',
  `<button type="button" class="gb" id="fpPop" title="Pop out into its own window" aria-label="Pop out into its own window">${POP_ICON}</button>
   <button type="button" class="gb" id="fpNow" title="Open in Now playing" aria-label="Open in Now playing">${line('<path d="M6 15l6-6 6 6"/>')}</button>`,
  `<button type="button" class="gb" id="fpClose" title="Close" aria-label="Close">${line('<path d="M6 6l12 12M18 6L6 18"/>')}</button>`);
document.body.appendChild(panel);
let panelWant = localStorage.getItem('bpanel') === '1', popped = false, fBound = null;
const onBooks = () => location.hash.startsWith('#/audiobooks');
const panelShown = () => panelWant && !popped && onBooks() && !!B.item && mode.book;
function setPanel(on) { panelWant = on; try { localStorage.setItem('bpanel', on ? '1' : ''); } catch {} syncFollow(); }
/** Decide where the text shows (Now playing, the panel, or the pop-out window) and run the worker only then. */
function syncFollow() {
  const show = panelShown();
  panel.classList.toggle('open', show);
  document.body.classList.toggle('bpanel-open', show);
  $('bbFa').classList.toggle('on', show || popped);
  const nowF = nowOpen && nowPane === 'follow';
  const host = nowF ? now : show ? panel : null;
  if (host && (host !== fBound || followRoot() !== host)) { fBound = host; followBind(host, B); }
  if (!host) fBound = null;
  followActive(nowF || show || popped);
}
$('bbFa').onclick = () => { if (popped) invoke('fa_popout').catch(() => {}); else setPanel(!panelShown()); };
panel.querySelector('#fpClose').onclick = () => setPanel(false);
panel.querySelector('#fpNow').onclick = () => openBookNow('follow');
panel.querySelector('#fpPop').onclick = popOut;
window.addEventListener('hashchange', () => setTimeout(syncFollow, 0));
onBook(() => { if (!!B.item !== !!fBound || (panelWant && !panel.classList.contains('open'))) syncFollow(); });

// The pop-out window shows the text and a small player; this window stays in charge of playback.
async function popOut() {
  if (!B.item) return;
  try { await invoke('fa_popout'); } catch (e) { toast(String(e), true); return; }
  popped = true;
  if (nowOpen) closeBookNow();
  syncFollow(); sendState();
}
function sendState() {
  if (!popped) return;
  const it = B.item, m = it?.media?.metadata || {}, c = curChapter(), { start, end } = span();
  emit('fa-state', { item: it ? { id: it.id } : null, title: m.title || '', author: m.authorName || '', chapter: c?.title || '', cover: absCover(it, 300),
    pos: B.pos, playing: B.playing && B.started, started: B.started, speed: B.speed, start, end }).catch(() => {});
}
setInterval(sendState, 250);
onBook(sendState);
listen('fa-cmd', ({ payload: c }) => {
  if (!c) return;
  if (c.cmd === 'hello') sendState();
  else if (c.cmd === 'toggle') toggleBook();
  else if (c.cmd === 'skip') { if (Number(c.n) < 0) skipBack(); else if (Number(c.n) > 0) skipFwd(); }
  else if (c.cmd === 'seek') seekBook(Number(c.pos) || 0);
  else if (c.cmd === 'speed') { const L = [1, 1.25, 1.5, 1.75, 2, 0.9]; const i = L.findIndex((v) => Math.abs(v - B.speed) < 0.01); setSpeed(L[(i + 1) % L.length]); }
});
// The pop-out window closed (its send-back button or its X): the text comes back to the panel.
listen('fa-popin', () => { if (!popped) return; popped = false; panelWant = true; try { localStorage.setItem('bpanel', '1'); } catch {} syncFollow(); });
window.addEventListener('book:stop', () => { if (popped) invoke('fa_popin').catch(() => {}); });
syncFollow();
