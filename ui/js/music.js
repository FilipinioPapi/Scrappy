// The Music tab (Navidrome): side menu with Your Library, and every Music screen.
// Screens follow the approved mock-ups on the Music design canvas.
import { api, quiet } from './api.js';
import { shellAttrs, headHtml, wireSize } from './sidemenu.js';
import { autoArt, autoKind, yearOf, yearName } from './autoart.js';
import { esc, toast, loadingHtml } from './components.js';
import { homeRows, rowOff, cachedRow, lowPriority } from './homeedit.js';
import { history, music, onMusic, current, playSongs, playNext, addToQueue, playAt, removeAt, moveInQueue, clearUpNext, setFavorite, togglePlay, cover, fmt, IC } from './mplayer.js';

const line = (d, n = 20) => `<svg viewBox="0 0 24 24" width="${n}" height="${n}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const NAV = [
  ['home', 'Home', '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>'],
  ['albums', 'Albums', '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>'],
  ['artists', 'Artists', '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'],
  ['songs', 'Songs', '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'],
  ['genres', 'Genres', '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'],
  ['playlists', 'Playlists', '<path d="M4 6h12M4 11h12M4 16h7"/><path d="M19 8v8.5"/><circle cx="16.5" cy="17" r="2.5"/>'],
];
export const MI = {
  pin: line('<path d="M9 4h6l-1 5 3 3v2H7v-2l3-3z"/><path d="M12 14v6"/>', 14),
  pinOn: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M9 4h6l-1 5 3 3v2H7v-2l3-3z" fill="currentColor" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/><path d="M12 14v6" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>',
  collapse: line('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16M15 10l-2 2 2 2"/>'),
  back: line('<path d="M15 6l-6 6 6 6"/>', 18),
  search: line('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>', 18),
  clock: line('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', 16),
  close: line('<path d="M6 6l12 12M18 6 6 18"/>'),
  plus: line('<path d="M12 5v14M5 12h14"/>', 18),
  album: line('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>', 18),
  artist: line('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>', 18),
  next: line('<path d="M4 6h12M4 11h9M4 16h6"/><path d="M15 13.5v6l5-3z"/>', 18),
  addq: line('<path d="M4 6h12M4 11h12M4 16h7"/><path d="M17 14v6M14 17h6"/>', 18),
  list: line('<path d="M4 6h12M4 11h12M4 16h7"/><path d="M19 8v8.5"/><circle cx="16.5" cy="17" r="2.5"/>', 18),
  check: line('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 14),
  chev: line('<path d="M9 6l6 6-6 6"/>', 14),
  grip: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><g fill="currentColor"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></g></svg>',
  note: line('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>', 12),
  playlist: line('<path d="M4 6h11M4 11h11M4 16h7"/><circle cx="17" cy="17" r="2.5"/><path d="M19.5 17V8l2-1"/>', 12),
  genres: line('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>', 12),
  eq: '<span class="eq"><i></i><i></i><i></i></span>',
};

// ---------- Small helpers ----------
export const hue = (s) => [...String(s || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
// Genre colours picked to match the approved Genres board; anything else gets a spread-out hue.
const GHUE = { psychedelic: 345, indie: 28, 'r&b': 268, rnb: 268, alternative: 168, 'hip-hop': 0, 'hip hop': 0, electronic: 222, electronica: 222, rock: 210, dance: 330, rap: 42, pop: 12, soul: 22, house: 198, funk: 46, jazz: 190, metal: 240, country: 34, folk: 90, classical: 50, blues: 230, punk: 300, reggae: 130, latin: 15, ambient: 180, 'k-pop': 315, techno: 250, disco: 290 };
export const genreHue = (g) => { const k = String(g || '').toLowerCase().trim(); return (GHUE[k] ?? (hue(k) * 137) % 360) + (k === 'rock' || k === 'metal' ? ';--s:8%' : ''); };
export function coverHtml(id, title, w = 300, cls = '') {
  const h = hue(title || id);
  return `<div class="mcv ${cls}" style="--h:${h}"><span>${esc(title || '')}</span>${id ? `<img loading="lazy" src="${cover(id, w)}" alt="" onload="this.classList.add('in')" onerror="this.remove()">` : ''}</div>`;
}
// "Released March 12, 2017" when the tags have a full date (original release first,
// so reissues show when the album first came out), else month + year, else just the year.
export function relDate(a) {
  const pick = [a.originalReleaseDate, a.releaseDate].find((d) => d?.year && d.month) || null;
  if (pick) {
    const dt = new Date(pick.year, pick.month - 1, pick.day || 1);
    const opts = pick.day ? { month: 'long', day: 'numeric', year: 'numeric' } : { month: 'long', year: 'numeric' };
    return 'Released ' + dt.toLocaleDateString(undefined, opts);
  }
  const y = a.originalReleaseDate?.year || a.year;
  return y ? 'Released ' + y : '';
}
export const totalTime = (secs) => { const m = Math.round(secs / 60); return m >= 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m} min`; };
export const plural = (n, w) => `${(n || 0).toLocaleString()} ${w}${n === 1 ? '' : 's'}`;
export const dateStr = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '');
export const href = (type, id) => `#/music/${type}/${encodeURIComponent(id)}`;
const q = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
export const nd = (endpoint, params = {}) => api.nd(endpoint, typeof params === 'string' ? params : q(params));

// Show the saved copy first, then refresh. render(data, fromCache)
export async function ndLoad(endpoint, params, render, alive) {
  const query = typeof params === 'string' ? params : q(params);
  const cached = await api.ndCached(endpoint, query).catch(() => null);
  let shown = null;
  if (cached) { shown = JSON.stringify(cached); if (alive()) render(cached, true); }
  try {
    const fresh = await api.nd(endpoint, query);
    if (alive() && JSON.stringify(fresh) !== shown) { if (shown) quiet(); render(fresh, false); }
    return fresh;
  } catch (e) { if (!cached) throw e; return cached; }
}

// Pages can open from what is already here: this session's answer, else the copy saved on
// this computer last time. Only a first-ever visit waits for the server. The server's answer
// follows in the background, and if it differs the page is drawn again quietly, once (see
// musicView). `sig` picks the part of the answer the page actually shows.
const ndMem = new Map(), ndFly = new Map(), ndGot = new Map();
const ND_SOON = 15000; // an answer this fresh is not asked for again
const qs = (params) => (typeof params === 'string' ? params : q(params));
const ndKey = (endpoint, params) => endpoint + '?' + qs(params);
const ndRecent = (k) => ndMem.has(k) && Date.now() - ndGot.get(k) < ND_SOON && !ndFly.has(k);
function ndFresh(endpoint, params) {
  const k = ndKey(endpoint, params);
  if (!ndFly.has(k)) ndFly.set(k, api.nd(endpoint, qs(params)).then((d) => { ndMem.set(k, d); ndGot.set(k, Date.now()); return d; }).finally(() => ndFly.delete(k)));
  return ndFly.get(k);
}
// Signing out: the next person starts clean.
window.addEventListener('scrappy:rowcache-clear', () => { ndMem.clear(); ndGot.clear(); albumsMem.clear(); songsCache = null; lastSongs = null; });
/** What we already have for this question, or null. Never asks the server. */
export async function ndSaved(endpoint, params) {
  const k = ndKey(endpoint, params);
  return ndMem.get(k) ?? await api.ndCached(endpoint, qs(params)).catch(() => null);
}
export async function ndFast(endpoint, params, v, { sig = JSON.stringify } = {}) {
  const k = ndKey(endpoint, params);
  if (ndMem.has(k) && (v?.final || ndRecent(k))) return ndMem.get(k);
  const fresh = ndFresh(endpoint, params);
  const have = await ndSaved(endpoint, params);
  if (have == null) return fresh;
  const was = sig(have);
  const differs = fresh.then((d) => sig(d) !== was, (e) => { if (String(e) === 'ND_SESSION_EXPIRED' && v?.alive()) v.ctx.fail(e); return false; });
  if (v?.checks) v.checks.push(differs);
  return have;
}
/** A part of a page that arrives on its own: filled straight away from `saved` (what ndSaved
 *  gave) when there is one, then again only if the server's answer differs. */
export function ndPart(endpoint, params, v, saved, fill, none) {
  const was = saved ? JSON.stringify(saved) : null;
  if (saved) fill(saved);
  if (v.final || ndRecent(ndKey(endpoint, params))) { if (!saved) none?.(); return; }
  ndFresh(endpoint, params).then((d) => { if (v.alive() && JSON.stringify(d) !== was) fill(d); }).catch(() => { if (!saved && v.alive()) none?.(); });
}

// ---------- Your Library (recents + pins), kept on this computer ----------
const LIB_KEY = 'mlib';
export let lib = { rec: [], pins: [], hpins: [], fil: 'all', collapsed: false, width: 272 };
try { Object.assign(lib, JSON.parse(localStorage.getItem(LIB_KEY) || '{}')); } catch {}
export const saveLib = () => { try { localStorage.setItem(LIB_KEY, JSON.stringify(lib)); } catch {} };
let playlistsCache = []; let playlistsLoaded = false;

export const syncNow = () => syncRows();
export function bump(entry) {
  const rest = lib.rec.filter((r) => r.k !== entry.k);
  lib.rec = [entry, ...rest.filter((r) => !lib.pins.includes(r.k)).slice(0, 39), ...rest.filter((r) => lib.pins.includes(r.k))];
  saveLib(); drawLib(true);
}
// Recents in the side menu = your listening history (the same list as Home's Listening history), newest first.
const HK = { playlist: 'pl', album: 'al', artist: 'ar', song: 'sg', mix: 'mx', genre: 'gn' };
function histEntry(h) {
  const pre = HK[h.t]; if (!pre) return null;
  return { k: pre + ':' + h.id, t: h.name, sub: h.sub || '', cv: h.cv, albumId: h.albumId, at: h.at };
}
function libEntries() {
  // Drop playlists that were deleted on the server (only once the list has loaded).
  const known = new Set(playlistsCache.map((p) => 'pl:' + p.id));
  const live = (r) => !r.k.startsWith('pl:') || r.k.startsWith('pl:auto:') || !playlistsLoaded || known.has(r.k);
  const fresh = (r) => { if (!r.k.startsWith('pl:')) return r; const p = playlistsCache.find((x) => 'pl:' + x.id === r.k); return p ? { ...r, ...plEntry(p) } : r; };
  const seenH = new Set();
  // Albums Navidrome saw you play on any device (your other PC, a phone app) join in by time.
  const when = new Map(ndPlayed.map((a) => ['al:' + a.id, a.played ? Date.parse(a.played) : 0]));
  const mine = history().map(histEntry).filter((r) => r && !seenH.has(r.k) && seenH.add(r.k))
    .map((r) => (when.get(r.k) > (r.at || 0) ? { ...r, at: when.get(r.k) } : r));
  const elsewhere = ndPlayed.filter((a) => !seenH.has('al:' + a.id) && seenH.add('al:' + a.id))
    .map((a) => ({ k: 'al:' + a.id, t: a.name, sub: `Album · ${a.artist || ''}`, cv: a.coverArt, at: a.played ? Date.parse(a.played) : 0 }));
  const rec = [...mine, ...elsewhere].sort((a, b) => (b.at || 0) - (a.at || 0)).filter(live).map(fresh);
  // Pinned things stay reachable even after they fall out of history.
  const kept = lib.rec.filter(live).map(fresh).filter((r) => !seenH.has(r.k));
  const seen = new Set([...rec, ...kept].map((r) => r.k));
  const extra = playlistsCache.filter((p) => !seen.has('pl:' + p.id)).map(plEntry);
  return { rec, all: [...rec, ...kept, ...extra] };
}
// Recently played albums from Navidrome, which counts plays per account across every device.
let ndPlayed = [], ndPlayedAt = 0;
function loadPlayed(force) {
  if (!force && Date.now() - ndPlayedAt < 60000) return;
  ndPlayedAt = Date.now();
  nd('getAlbumList2', { type: 'recent', size: 30 }).then((r) => {
    const list = r.albumList2?.album || [];
    if (JSON.stringify(list.map((a) => [a.id, a.played])) === JSON.stringify(ndPlayed.map((a) => [a.id, a.played]))) return;
    ndPlayed = list; drawLib(false);
  }).catch(() => {});
}
window.addEventListener('scrappy:rowcache-clear', () => { ndPlayed = []; ndPlayedAt = 0; });
window.addEventListener('scrappy:refresh', () => { ndPlayedAt = 0; });
const plEntry = (p) => { const y = yearOf(p); return y ? { k: 'pl:' + p.id, t: yearName(y), sub: 'Made for you · ' + plural(p.songCount, 'song'), cv: p.coverArt, made: true } : { k: 'pl:' + p.id, t: p.name, sub: `Playlist · ${plural(p.songCount, 'song')}`, cv: p.coverArt }; };
// The made-for-you playlists show their poster instead of a cover.
const artOf = (e) => { if (!e.k.startsWith('pl:')) return ''; const ak = autoKind(e.k.slice(3)); if (ak) return autoArt(ak); const m = /^Your top 50 of (\d{4})$/.exec(e.t); return e.made && m ? autoArt('year', { year: m[1] }) : ''; };
window.addEventListener('music:played', () => drawLib(true));
export const kindOf = (k) => ({ pl: 'playlist', al: 'album', ar: 'artist', sg: 'song', mx: 'mix', gn: 'genre' }[k.slice(0, 2)]);
const libHref = (e) => {
  const kind = kindOf(e.k), id = e.k.slice(3);
  if (kind === 'song') return e.albumId ? `${href('album', e.albumId)}?song=${encodeURIComponent(id)}` : '#/music/songs';
  if (kind === 'mix') return '#/music';
  if (kind === 'genre') return `#/music/genre/${encodeURIComponent(id)}`;
  return href(kind, id);
};

function libItem(e, pinned) {
  const kind = kindOf(e.k);
  return `<a class="mli${pinned ? ' pinned' : ''}" href="${libHref(e)}" data-k="${esc(e.k)}" title="${esc(e.t)}">
    ${artOf(e) || coverHtml(e.cv, '', 100, kind === 'artist' ? 'round' : '')}
    <div class="mli-txt"><div class="t1">${esc(e.t)}</div><div class="t2">${pinned ? `<span class="pinmark">${MI.pinOn}</span>` : ''}${esc(e.sub)}</div></div>
    <button type="button" class="mli-pin" data-pin="${esc(e.k)}" title="${pinned ? 'Unpin' : 'Pin to side menu'}" aria-label="${pinned ? 'Unpin' : 'Pin to side menu'}">${pinned ? MI.pinOn : MI.pin}</button>
  </a>`;
}
function drawLib(animate) {
  const box = document.getElementById('mlib'); if (!box) return;
  const { rec, all } = libEntries();
  const ok = (e) => lib.fil === 'all' || kindOf(e.k) === lib.fil;
  const pins = lib.pins.map((k) => all.find((e) => e.k === k)).filter(Boolean).filter(ok);
  // Recents: the ten most recent things you played or opened (pins sit above and don't count).
  let rest = rec.filter((e) => !lib.pins.includes(e.k)).filter(ok).slice(0, 10);
  // The Playlists chip lists every playlist you have: recently played first, then the rest A-Z.
  if (lib.fil === 'playlist') {
    const have = new Set([...lib.pins, ...rest.map((e) => e.k)]);
    rest = rest.concat(playlistsCache.map(plEntry).filter((e) => !have.has(e.k)).sort((a, b) => a.t.localeCompare(b.t, undefined, { numeric: true, sensitivity: 'base' })));
  }
  // Made-for-you playlists keep to their own heading under the Playlists chip.
  const madeK = (e) => e.made || e.k.startsWith('pl:auto:');
  const made = lib.fil === 'playlist' ? rest.filter(madeK) : [];
  if (made.length) rest = rest.filter((e) => !madeK(e));
  const before = animate ? flipFirst(box) : null;
  box.innerHTML = (pins.length ? `<div class="mlsec">PINNED</div>${pins.map((e) => libItem(e, true)).join('')}<div class="mlsec">RECENTS</div>` : '')
    + rest.map((e) => libItem(e, false)).join('')
    + (made.length ? `<div class="mlsec">MADE FOR YOU</div>${made.map((e) => libItem(e, false)).join('')}` : '')
    + (!pins.length && !rest.length && !made.length ? '<div class="t2 mlempty">Nothing here yet</div>' : '');
  if (before) flipLast(box, before);
  document.querySelectorAll('.mchip').forEach((c) => c.classList.toggle('on', c.dataset.f === lib.fil));
  markActive();
}
// Smoothly slide library rows to their new places.
function flipFirst(box) { const m = new Map(); box.querySelectorAll('[data-k]').forEach((el) => m.set(el.dataset.k, el.getBoundingClientRect().top)); return m; }
function flipLast(box, before) {
  box.querySelectorAll('[data-k]').forEach((el) => {
    const was = before.get(el.dataset.k);
    if (was === undefined) { el.animate([{ opacity: 0, transform: 'translateX(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' }); return; }
    const dy = was - el.getBoundingClientRect().top;
    if (dy) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
}
function markActive() {
  const h = decodeURIComponent((location.hash.split('?')[0] || ''));
  document.querySelectorAll('.mli').forEach((a) => a.classList.toggle('on', decodeURIComponent(a.getAttribute('href')) === h));
  const page = h.split('/')[2] || 'home';
  const navPage = { album: 'albums', artist: 'artists', genre: 'genres', playlist: 'playlists', search: '' }[page] ?? page;
  document.querySelectorAll('.mnav').forEach((a) => a.classList.toggle('on', a.dataset.p === navPage));
}

function shellHtml() {
  return `
  <div ${shellAttrs('mushell')}>
    <aside class="maside">
      ${headHtml('MUSIC')}
      ${NAV.map(([p, l, d]) => `<a class="mnav" data-p="${p}" href="#/music/${p}" title="${l}">${line(d)}<span class="lbl">${l}</span></a>`).join('')}
      <div class="msep"></div>
      <div class="mlibh lbl">YOUR LIBRARY</div>
      <div class="mchips lbl">${[['playlist', 'Playlists'], ['album', 'Albums'], ['artist', 'Artists']].map(([f, l]) => `<button type="button" class="mchip" data-f="${f}">${l}</button>`).join('')}</div>
      <div id="mlib"></div>
      <div class="mgrab" title="Drag to resize"></div>
    </aside>
    <section class="mmain" id="mmain"></section>
    <aside class="mpanel" id="mpanel" hidden></aside>
  </div>`;
}

function wireShell(root) {
  const shell = root.querySelector('.mshell');
  // Collapse and resize are shared with the other tabs' side menus.
  wireSize(shell);
  root.querySelector('.mchips').onclick = (e) => {
    const c = e.target.closest('.mchip'); if (!c) return;
    lib.fil = lib.fil === c.dataset.f ? 'all' : c.dataset.f; saveLib(); drawLib(true);
  };
  root.querySelector('#mlib').addEventListener('click', (e) => {
    const p = e.target.closest('[data-pin]'); if (!p) return;
    e.preventDefault(); e.stopPropagation();
    const k = p.dataset.pin;
    if (!lib.pins.includes(k)) { const e = libEntries().all.find((x) => x.k === k); if (e && !lib.rec.some((r) => r.k === k)) lib.rec = [e, ...lib.rec].slice(0, 60); }
    lib.pins = lib.pins.includes(k) ? lib.pins.filter((x) => x !== k) : [k, ...lib.pins];
    saveLib(); drawLib(true);
  });
  nd('getPlaylists').then((r) => { playlistsCache = r.playlists?.playlist || []; playlistsLoaded = true; drawLib(false); }).catch(() => {});
  drawLib(false);
}

// ---------- Song lists ----------
// A table of songs. cols: which extra columns to show ('album', 'added', 'plays', 'cover').
export function songTable(songs, { cols = ['album', 'added'], numbers = false, start = 0, keyPrefix = '' } = {}) {
  const head = `<div class="srow shead">
    <span class="c-n">#</span><span class="c-t">Title</span>
    ${cols.includes('album') ? '<span class="c-a">Album</span>' : ''}${cols.includes('added') ? '<span class="c-d">Date added</span>' : ''}${cols.includes('plays') ? '<span class="c-p">Plays</span>' : ''}
    <span class="c-f"></span><span class="c-l">${MI.clock}</span><span class="c-m"></span></div>`;
  return head + songs.map((s, i) => songRow(s, start + i, { cols, numbers, keyPrefix })).join('');
}
export function songRow(s, i, { cols = ['album', 'added'], numbers = false } = {}) {
  const cur = current();
  const now = cur && cur.id === s.id;
  return `<div class="srow${now ? ' now' : ''}${music.playing && now ? ' playing' : ''}" data-i="${i}" data-id="${esc(s.id)}">
    <span class="c-n"><b>${numbers ? (s.track || i + 1) : i + 1}</b>${MI.eq}<button type="button" class="rowplay" aria-label="Play">${IC.play}</button></span>
    <span class="c-t">${cols.includes('cover') ? coverHtml(s.coverArt, '', 100, 'sm') : ''}<span class="tt"><span class="t1">${esc(s.title)}</span>${!cols.includes('noartist') ? `<a class="t2" href="${s.artistId ? href('artist', s.artistId) : '#/music/artists'}">${esc(s.artist || '')}</a>` : cols.includes('subalbum') && s.album ? `<a class="t2" href="${href('album', s.albumId)}">${esc(s.album)}</a>` : ''}</span></span>
    ${cols.includes('album') ? `<a class="c-a t2" href="${href('album', s.albumId)}">${esc(s.album || '')}</a>` : ''}
    ${cols.includes('added') ? `<span class="c-d t2">${dateStr(s.created)}</span>` : ''}
    ${cols.includes('plays') ? `<span class="c-p t2">${s.playCount ? plural(s.playCount, 'play') : ''}</span>` : ''}
    <span class="c-f"><button type="button" class="gb sfav${s.starred ? ' on' : ''}" title="${s.starred ? 'Remove from Favorites' : 'Add to Favorites'}">${s.starred ? IC.heartOn : IC.heart}</button></span>
    <span class="c-l t2">${fmt(s.duration)}</span>
    <span class="c-m"><button type="button" class="gb smore" title="More" aria-label="More">${IC.more}</button></span>
  </div>`;
}
// Clicks on rows: double-click or the row's play button plays from that song.
// quietFav: the heart just animates when a song is added; removing one shows a small
// "Removed from Favorites · Undo" bubble beside it instead of the usual message.
export function wireSongs(el, getSongs, from, { quietFav = false } = {}) {
  el.addEventListener('click', (e) => {
    const row = e.target.closest('.srow[data-i]'); if (!row || e.target.closest('a')) return;
    const songs = getSongs(); const i = +row.dataset.i; const s = songs[i]; if (!s) return;
    if (e.target.closest('.sfav')) {
      if (!quietFav) { setFavorite(s, !s.starred); return; }
      const on = !s.starred;
      setFavorite(s, on, { quiet: true }).then((ok) => { if (ok && !on) undoBubble(row, s); });
      return;
    }
    if (e.target.closest('.smore')) { songMenu(s, e.target.closest('.smore')); return; }
    if (e.target.closest('.rowplay')) { if (current()?.id === s.id) togglePlay(); else playSongs(songs, i, { from, shuffle: false }); return; }
    el.querySelectorAll('.srow.sel').forEach((r) => r.classList.remove('sel'));
    row.classList.add('sel');
  });
  el.addEventListener('dblclick', (e) => {
    const row = e.target.closest('.srow[data-i]'); if (!row || e.target.closest('button,a')) return;
    playSongs(getSongs(), +row.dataset.i, { from, shuffle: false });
  });
  el.addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.srow[data-i]'); if (!row) return;
    e.preventDefault(); const s = getSongs()[+row.dataset.i]; if (s) songMenu(s, null, e.clientX, e.clientY);
  });
}
// Keep "now playing" rows and hearts up to date everywhere.
// Album page: the record behind the cover, with the album art as its label.
export function sleeveHtml(album) {
  const art = album.coverArt ? `<img src="${cover(album.coverArt, 300)}" alt="" onload="this.classList.add('in')" onerror="this.remove()">` : '';
  return `<div class="sleeve" data-sleeve="${esc(album.id)}"><div class="vin"><div class="vdisc"><div class="shine"></div><div class="dlabel" style="--h:${hue(album.name)}">${art}<i class="gloss"></i><i class="hole"></i></div></div></div>
    ${coverHtml(album.coverArt, album.name, 600, 'big')}</div>`;
}
function syncRows() {
  const cur = current();
  // The playing album's record slides out and spins; on the Albums list its cover tilts.
  document.querySelectorAll('[data-sleeve]').forEach((el) => { const on = !!cur && cur.albumId === el.dataset.sleeve; el.classList.toggle('out', on); el.classList.toggle('rec-on', on && music.playing); });
  document.querySelectorAll('.ab[data-album]').forEach((el) => el.classList.toggle('on', !!cur && cur.albumId === el.dataset.album));
  document.querySelectorAll('.kicker[data-np]').forEach((el) => (el.textContent = cur && cur.albumId === el.dataset.np ? 'ALBUM · NOW PLAYING' : 'ALBUM'));
  document.querySelectorAll('.srow[data-id]').forEach((r) => {
    const now = !!cur && r.dataset.id === cur.id;
    r.classList.toggle('now', now); r.classList.toggle('playing', now && music.playing);
  });
  document.querySelectorAll('[data-playctx]').forEach((b) => b.classList.toggle('is-playing', music.playing && music.from && b.dataset.playctx === music.from.type + ':' + music.from.id));
}
onMusic(syncRows);
window.addEventListener('music:favorite', ({ detail: { id, on } }) => {
  document.querySelectorAll(`.srow[data-id="${CSS.escape(id)}"] .sfav`).forEach((b) => {
    b.classList.toggle('on', on); b.innerHTML = on ? IC.heartOn : IC.heart; b.title = on ? 'Remove from Favorites' : 'Add to Favorites';
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  });
  if (on) document.querySelectorAll(`.srow[data-id="${CSS.escape(id)}"] .fbub`).forEach((x) => x.remove());
});
function undoBubble(row, s) {
  document.querySelectorAll('.fbub').forEach((x) => x.remove());
  const b = document.createElement('div');
  b.className = 'fbub';
  b.innerHTML = 'Removed from Favorites<button type="button">Undo</button>';
  b.querySelector('button').onclick = (e) => { e.stopPropagation(); b.remove(); setFavorite(s, true, { quiet: true }); };
  b.addEventListener('click', (e) => e.stopPropagation());
  row.appendChild(b);
  setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 250); }, 3200);
}

// ---------- Menus ----------
const menuEl = document.createElement('div');
menuEl.className = 'ctx-menu mmenu'; menuEl.hidden = true;
document.body.appendChild(menuEl);
document.addEventListener('pointerdown', (e) => { if (!menuEl.hidden && !menuEl.contains(e.target)) menuEl.hidden = true; }, true);
window.addEventListener('hashchange', () => (menuEl.hidden = true));
// Right-click menus, as drawn on the approved boards: a header, four quick buttons, then a list.
// Items can open a flyout (used for Add to playlist).
function openMenu(spec, anchor, x, y) {
  if (Array.isArray(spec)) spec = { items: spec };
  const { title, sub, quick = [], items = [] } = spec;
  const flat = [...quick, ...items];
  const idx = (it) => flat.indexOf(it);
  menuEl.innerHTML = (title ? `<div class="cmt"><b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>` : '')
    + (quick.length ? `<div class="cmq">${quick.map((q, i) => `<button type="button" class="cqb${i === 0 ? ' pri' : ''}" data-i="${idx(q)}"><span class="icw">${q.icon || ''}</span><span>${esc(q.label)}</span></button>`).join('')}</div>` : '')
    + items.map((it) => it === '-' ? '<div class="ctx-sep"></div>'
      : it.flyout ? `<div role="button" tabindex="0" class="ctx-item has-fly" data-i="${idx(it)}">${it.icon || ''}<span>${esc(it.label)}</span><i class="cmh">${MI.chev}</i><div class="cms"></div></div>`
      : `<button type="button" class="ctx-item${it.cls ? ' ' + it.cls : ''}" data-i="${idx(it)}">${it.icon || ''}<span>${esc(it.label)}</span></button>`).join('');
  menuEl.hidden = false;
  menuEl.classList.toggle('rich', !!(title || quick.length));
  const r = anchor ? anchor.getBoundingClientRect() : { left: x, right: x, bottom: y, top: y };
  const w = menuEl.offsetWidth, h = menuEl.offsetHeight;
  const left = Math.max(8, Math.min(innerWidth - w - 8, (anchor ? r.right - w : x)));
  menuEl.style.left = left + 'px';
  menuEl.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
  menuEl.classList.toggle('fly-left', left + w + 230 > innerWidth);
  menuEl.classList.remove('pop'); void menuEl.offsetWidth; menuEl.classList.add('pop');
  // Fill flyouts when hovered (or clicked).
  menuEl.querySelectorAll('.has-fly').forEach((b) => {
    const box = b.querySelector('.cms');
    const fit = () => { box.style.top = ''; const r = box.getBoundingClientRect(); if (r.bottom > innerHeight - 8) box.style.top = (-7 - (r.bottom - innerHeight + 8)) + 'px'; };
    const fill = async () => { b.classList.add('hov'); if (!box.dataset.ready) { box.dataset.ready = '1'; await flat[+b.dataset.i].flyout(box); } fit(); };
    b.addEventListener('mouseenter', fill); b.addEventListener('click', fill);
    box.addEventListener('click', (e) => e.stopPropagation());
  });
  menuEl.querySelectorAll('.ctx-item:not(.has-fly), .cqb').forEach((x) => x.addEventListener('mouseenter', () => menuEl.querySelectorAll('.has-fly.hov').forEach((f) => f.classList.remove('hov'))));
  menuEl.onclick = (e) => { const bt = e.target.closest('[data-i]'); if (!bt || e.target.closest('.cms')) return; const it = flat[+bt.dataset.i]; if (it.flyout && !it.run) return; menuEl.hidden = true; it.run(); };
}
// Which songs each playlist already holds (so the flyout and picker can show ticks).
const plIds = new Map();
async function plSongs(id) {
  if (!plIds.has(id)) plIds.set(id, nd('getPlaylist', { id }).then((r) => (r.playlist?.entry || []).map((e) => e.id)).catch(() => []));
  return plIds.get(id);
}
const forgetPl = (id) => (id ? plIds.delete(id) : plIds.clear());
const plDate = (p) => String(p.changed || p.created || '');
const editable = () => playlistsCache.filter((p) => !p.readonly);
const holdsAll = (ids, songs) => songs.length > 0 && songs.every((x) => ids.includes(x.id));
async function addSongsTo(p, songs) {
  const have = await plSongs(p.id); const add = songs.filter((x) => !have.includes(x.id));
  if (!add.length) { toast(`Already in "${p.name}".`); return; }
  await nd('updatePlaylist', `playlistId=${encodeURIComponent(p.id)}&${add.map((x) => 'songIdToAdd=' + encodeURIComponent(x.id)).join('&')}`);
  forgetPl(p.id); refreshPlaylists();
}
async function removeSongsFrom(p, songs) {
  const have = await plSongs(p.id); const set = new Set(songs.map((x) => x.id));
  const idx = have.map((id, k) => (set.has(id) ? k : -1)).filter((k) => k >= 0);
  if (!idx.length) return;
  await nd('updatePlaylist', `playlistId=${encodeURIComponent(p.id)}&${idx.map((k) => 'songIndexToRemove=' + k).join('&')}`);
  forgetPl(p.id); refreshPlaylists();
}
// Add to playlist flyout: find box, New playlist, your 6 most recent playlists, All playlists.
function playlistFlyout(getSongs) {
  return async (box) => {
    box.innerHTML = `<label class="fsrch">${MI.search}<input type="text" placeholder="Find a playlist" aria-label="Find a playlist"></label>
      <div class="fit" data-new="1"><span class="nw">${MI.plus}</span><span class="fall">New playlist</span></div><div class="ctx-sep"></div>
      <div class="flbl">RECENT</div><div class="flist"><div class="fit dim">Loading…</div></div><div class="ctx-sep"></div>
      <div class="fit" data-all="1"><span class="nw">${MI.list}</span><span class="fall">All playlists…</span><i class="cmh">${MI.chev}</i></div>`;
    if (!playlistsLoaded) await refreshPlaylists();
    const list = box.querySelector('.flist'), lbl = box.querySelector('.flbl'), inp = box.querySelector('input');
    const songsP = getSongs();
    const draw = async () => {
      const q = inp.value.trim().toLowerCase();
      const pls = q ? editable().filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8) : editable().sort((a, b) => plDate(b).localeCompare(plDate(a), undefined, { numeric: true, sensitivity: 'base' })).slice(0, 6);
      lbl.textContent = q ? 'MATCHES' : 'RECENT';
      list.innerHTML = pls.length ? pls.map((p) => `<div class="fit" data-id="${esc(p.id)}">${coverHtml(p.coverArt, p.name, 80, 'pc')}<span class="fn">${esc(p.name)}</span><span class="ok" hidden>${MI.check}</span></div>`).join('') : `<div class="fit dim">${q ? 'No playlists match' : 'No playlists yet'}</div>`;
      const songs = await songsP;
      pls.forEach(async (p) => { const ids = await plSongs(p.id); const el = list.querySelector(`[data-id="${CSS.escape(p.id)}"] .ok`); if (el) el.hidden = !holdsAll(ids, songs); });
    };
    inp.addEventListener('input', draw);
    inp.addEventListener('keydown', (e) => e.stopPropagation());
    box.addEventListener('click', async (e) => {
      const f = e.target.closest('.fit'); if (!f || f.classList.contains('dim')) return;
      menuEl.hidden = true;
      const songs = await songsP;
      if (f.dataset.new) return newPlaylistFrom(songs);
      if (f.dataset.all) return addToPlaylist(songs);
      const p = editable().find((x) => x.id === f.dataset.id); if (!p) return;
      try { await addSongsTo(p, songs); if (!f.querySelector('.ok:not([hidden])')) toast(`Added to "${p.name}".`); } catch (err) { toast(String(err), true); }
    });
    draw();
  };
}
async function newPlaylistFrom(songs) {
  const name = prompt('Name your new playlist', 'New playlist'); if (!name) return false;
  try { await nd('createPlaylist', `name=${encodeURIComponent(name)}&${songs.map((x) => 'songId=' + encodeURIComponent(x.id)).join('&')}`); toast(`Made "${name}".`); refreshPlaylists(); return true; } catch (err) { toast(String(err), true); return false; }
}
const albumSongs = async (id) => (await nd('getAlbum', { id })).album?.song || [];
export function songMenu(s, anchor, x, y) {
  const one = async () => [s];
  openMenu({
    title: s.title, sub: [s.artist, s.album].filter(Boolean).join(' · '),
    quick: [
      { label: 'Play now', icon: IC.play, run: () => playSongs([s], 0, { shuffle: false }) },
      { label: 'Play next', icon: MI.next, run: () => playNext([s]) },
      { label: 'Add to queue', icon: MI.addq, run: () => addToQueue([s]) },
      { label: 'Queue album', icon: MI.album, run: async () => { try { addToQueue(await albumSongs(s.albumId)); toast('Whole album added to the queue.'); } catch (e) { toast(String(e), true); } } },
    ],
    items: [
      { label: 'Add to playlist', icon: MI.list, flyout: playlistFlyout(one) },
      { label: s.starred ? 'Remove from Favorites' : 'Add to Favorites', icon: s.starred ? IC.heartOn : IC.heart, cls: s.starred ? 'on' : '', run: () => setFavorite(s, !s.starred) },
      '-',
      { label: 'Go to album', icon: MI.album, run: () => (location.hash = href('album', s.albumId)) },
      { label: 'Go to artist', icon: MI.artist, run: () => (location.hash = href('artist', s.artistId)) },
      { label: 'Show lyrics', icon: IC.lyrics, run: () => { if (current()?.id !== s.id) playSongs([s], 0, { shuffle: false }); window.dispatchEvent(new CustomEvent('music:now', { detail: 'lyrics' })); } },
    ],
  }, anchor, x, y);
}
export function albumMenu(a, anchor, x, y) {
  const songs = () => albumSongs(a.id);
  const from = { type: 'album', id: a.id, name: a.name };
  openMenu({
    title: a.name, sub: ['Album', a.artist].filter(Boolean).join(' · '),
    quick: [
      { label: 'Play', icon: IC.play, run: async () => playSongs(await songs(), 0, { from, shuffle: false }) },
      { label: 'Shuffle', icon: IC.shuffle, run: async () => playSongs(await songs(), 0, { from, shuffle: true }) },
      { label: 'Play next', icon: MI.next, run: async () => playNext(await songs()) },
      { label: 'Add to queue', icon: MI.addq, run: async () => addToQueue(await songs()) },
    ],
    items: [
      { label: 'Add to playlist', icon: MI.list, flyout: playlistFlyout(songs) },
      { label: a.starred ? 'Remove album from Favorites' : 'Add album to Favorites', icon: a.starred ? IC.heartOn : IC.heart, cls: a.starred ? 'on' : '', run: async () => { try { await nd(a.starred ? 'unstar' : 'star', { albumId: a.id }); a.starred = a.starred ? undefined : new Date().toISOString(); toast(a.starred ? 'Album added to Favorites.' : 'Album removed from Favorites.'); } catch (e) { toast(String(e), true); } } },
      '-',
      { label: 'Go to artist', icon: MI.artist, run: () => (location.hash = href('artist', a.artistId)) },
    ],
  }, anchor, x, y);
}
export function artistMenu(ar, anchor, x, y) {
  const songs = async () => (await Promise.all(((await nd('getArtist', { id: ar.id })).artist?.album || []).map((al) => albumSongs(al.id).catch(() => [])))).flat();
  const from = { type: 'artist', id: ar.id, name: ar.name };
  openMenu({
    title: ar.name, sub: 'Artist',
    quick: [
      { label: 'Play all', icon: IC.play, run: async () => playSongs(await songs(), 0, { from, shuffle: false }) },
      { label: 'Shuffle', icon: IC.shuffle, run: async () => playSongs(await songs(), 0, { from, shuffle: true }) },
      { label: 'Play next', icon: MI.next, run: async () => playNext(await songs()) },
      { label: 'Add to queue', icon: MI.addq, run: async () => addToQueue(await songs()) },
    ],
    items: [
      { label: 'Show favorite songs', icon: IC.heart, run: () => (location.hash = href('artist', ar.id) + '?fav=1') },
      { label: ar.starred ? 'Remove artist from Favorites' : 'Add artist to Favorites', icon: ar.starred ? IC.heartOn : IC.heart, cls: ar.starred ? 'on' : '', run: async () => { try { await nd(ar.starred ? 'unstar' : 'star', { artistId: ar.id }); ar.starred = ar.starred ? undefined : 1; toast(ar.starred ? 'Artist added to Favorites.' : 'Artist removed from Favorites.'); } catch (e) { toast(String(e), true); } } },
      '-',
      { label: 'Go to artist page', icon: MI.artist, run: () => (location.hash = href('artist', ar.id)) },
    ],
  }, anchor, x, y);
}
export function listMenu(songs, anchor, extra = []) {
  const get = async () => songs;
  openMenu([
    { label: 'Play next', icon: MI.next, run: () => playNext(songs) },
    { label: 'Add to queue', icon: MI.addq, run: () => addToQueue(songs) },
    { label: 'Add to playlist', icon: MI.list, flyout: playlistFlyout(get) },
    ...extra,
  ], anchor);
}
// Right-click on album and artist cards anywhere in Music.
document.addEventListener('contextmenu', (e) => {
  if (!location.hash.startsWith('#/music') || e.target.closest('.srow, .mmenu')) return;
  const card = e.target.closest('a.mcard[href*="/album/"], .ab[data-album], a.mcard[href*="/artist/"], a.mli[href*="/album/"], a.mli[href*="/artist/"]');
  if (!card) return;
  e.preventDefault();
  const h = decodeURIComponent(card.getAttribute('href') || '');
  const id = card.dataset.album || h.split('/').pop().split('?')[0];
  const name = card.querySelector('.t1, .disp, h2')?.textContent?.trim() || '';
  if (h.includes('/artist/') && !card.dataset.album) artistMenu({ id, name }, null, e.clientX, e.clientY);
  else nd('getAlbum', { id }).then((r) => albumMenu(r.album, null, e.clientX, e.clientY)).catch(() => albumMenu({ id, name }, null, e.clientX, e.clientY));
});
// All playlists picker: tick every playlist the songs should be in, then Done.
export async function addToPlaylist(songs) {
  const wrap = document.createElement('div');
  wrap.className = 'dlg-wrap pkw';
  const what = songs.length === 1 ? songs[0].title : plural(songs.length, 'song');
  wrap.innerHTML = `<div class="dlg pk"><div class="pkh"><h2>Add to playlist</h2><button type="button" class="pkx" data-x="1" aria-label="Close">${MI.close}</button></div>
    <div class="pks">${esc(what)} · tick every playlist ${songs.length === 1 ? 'it' : 'they'} should be in</div>
    <label class="pksr">${MI.search}<input type="text" placeholder="Find a playlist" aria-label="Find a playlist"></label>
    <div class="pkl">${loadingHtml()}</div>
    <div class="pkf"><button type="button" class="btn secondary" data-x="1">Cancel</button><button type="button" class="btn" data-done="1">Done</button></div></div>`;
  document.body.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('on'));
  const close = () => { wrap.classList.remove('on'); setTimeout(() => wrap.remove(), 260); };
  const inp = wrap.querySelector('input'), box = wrap.querySelector('.pkl');
  setTimeout(() => inp.focus(), 60);
  await refreshPlaylists();
  const lists = editable().sort((a, b) => plDate(b).localeCompare(plDate(a), undefined, { numeric: true, sensitivity: 'base' }));
  const was = {}, now = {};
  const draw = () => {
    const q = inp.value.trim().toLowerCase();
    const show = lists.filter((p) => !q || p.name.toLowerCase().includes(q));
    box.innerHTML = `<div class="pki" data-new="1"><span class="nw">${MI.plus}</span><div class="tx"><b>New playlist</b><span class="t2">Start one with ${songs.length === 1 ? 'this song' : 'these songs'} in it</span></div></div>`
      + show.map((p) => `<div class="pki" data-id="${esc(p.id)}">${coverHtml(p.coverArt, p.name, 100, 'pc')}<div class="tx"><b>${esc(p.name)}</b><span class="t2">${plural(p.songCount, 'song')}</span></div><span class="ck${now[p.id] ? ' on' : ''}">${MI.check}</span></div>`).join('')
      + (show.length ? '' : `<div class="t2" style="padding:14px 12px">No playlists match.</div>`);
  };
  draw();
  lists.forEach(async (p) => {
    const ids = await plSongs(p.id); was[p.id] = holdsAll(ids, songs);
    if (now[p.id] === undefined) now[p.id] = was[p.id];
    const el = box.querySelector(`[data-id="${CSS.escape(p.id)}"] .ck`); if (el) el.classList.toggle('on', !!now[p.id]);
  });
  inp.addEventListener('input', draw);
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  wrap.addEventListener('click', async (e) => {
    if (e.target === wrap || e.target.closest('[data-x]')) return close();
    if (e.target.closest('[data-new]')) { if (await newPlaylistFrom(songs)) close(); return; }
    const it = e.target.closest('[data-id]');
    if (it) { const id = it.dataset.id; now[id] = !now[id]; it.querySelector('.ck').classList.toggle('on', now[id]); return; }
    if (e.target.closest('[data-done]')) {
      close();
      const adds = lists.filter((p) => now[p.id] && !was[p.id]), rems = lists.filter((p) => !now[p.id] && was[p.id]);
      try {
        for (const p of adds) await addSongsTo(p, songs);
        for (const p of rems) await removeSongsFrom(p, songs);
        const n = adds.length + rems.length;
        toast(!n ? 'No changes.' : adds.length === 1 && !rems.length ? `Added to "${adds[0].name}".` : rems.length === 1 && !adds.length ? `Removed from "${rems[0].name}".` : `Updated ${plural(n, 'playlist')}.`);
      } catch (err) { toast(String(err), true); }
    }
  });
}
export function refreshPlaylists() { return nd('getPlaylists').then((r) => { playlistsCache = r.playlists?.playlist || []; playlistsLoaded = true; drawLib(false); return playlistsCache; }).catch(() => playlistsCache); }

// Back pill: returns to the page you came from (home, search, an album...) when there is one,
// otherwise to the list page it names.
export function backPill(list, label) {
  const prev = window.__prevHash || '';
  const back = prev && prev.split('?')[0] !== list;
  return `<a class="back-pill" href="${list}"${back ? ' onclick="history.back(); return false;"' : ''}>${MI.back}<span>${back ? 'Back' : label}</span></a>`;
}
// ---------- Cards ----------
export function albumCard(a, sub) {
  return `<a class="mcard" href="${href('album', a.id)}" data-album="${esc(a.id)}">
    <div class="mcard-art">${coverHtml(a.coverArt, a.name, 300)}<button type="button" class="hoverplay" data-playalbum="${esc(a.id)}" aria-label="Play">${IC.play}</button></div>
    <div class="t1">${esc(a.name)}</div><div class="t2">${esc(sub ?? a.artist ?? '')}</div></a>`;
}
const initials = (n) => { const w = String(n || '').replace(/^the\s+/i, '').split(/[\s,&]+/).filter(Boolean); return ((w[0]?.[0] || '') + (w[1]?.[0] || w[0]?.[1] || '')).toUpperCase(); };
export function artistCard(a) {
  return `<a class="mcard art" href="${href('artist', a.id)}">
    <div class="mcard-art round">${coverHtml(a.coverArt, a.name, 300, 'round').replace(`<span>${esc(a.name)}</span>`, `<span>${esc(initials(a.name))}</span>`)}</div>
    <div class="t1">${esc(a.name)}</div><div class="t2">${a.albumCount != null ? plural(a.albumCount, 'album') : 'Artist'}</div></a>`;
}
export function row(title, inner, more) {
  return `<section class="msec"><div class="msec-h"><h2>${esc(title)}</h2>${more ? `<a class="seeall" href="${more}">See all</a>` : ''}</div><div class="mrow">${inner}</div></section>`;
}
// Cover hover = play (albums anywhere on the page).
// The page area (#mmain) outlives its pages, so each of these is wired to an element once
// only; otherwise every page visited adds another copy and one click plays many times over.
const wiredCards = new WeakSet(), wiredMoods = new WeakSet();
export function wireCards(el) {
  if (wiredCards.has(el)) return; wiredCards.add(el);
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-playalbum]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    b.classList.add('busy');
    try { const r = await nd('getAlbum', { id: b.dataset.playalbum }); playSongs(r.album.song || [], 0, { from: { type: 'album', id: r.album.id, name: r.album.name }, shuffle: false }); }
    catch (err) { toast(String(err), true); }
    b.classList.remove('busy');
  });
}

// ---------- Router ----------
export async function musicView(root, ctx) {
  const [path, qs] = (location.hash.slice(2) || '').split('?');
  const [, page = 'home', rawId = ''] = path.split('/');
  const id = decodeURIComponent(rawId);
  const params = new URLSearchParams(qs || '');
  if (!root.querySelector(':scope > .mushell')) { root.innerHTML = shellHtml(); wireShell(root); }
  loadPlayed();
  markActive();
  const main = root.querySelector('#mmain');
  main.className = 'mmain page-' + page;
  main.innerHTML = loadingHtml();
  wirePanel(root);
  const v = { main, ctx, alive: ctx.alive, params, checks: [], final: false };
  const fail = (e) => { if (ctx.alive()) { if (String(e) === 'ND_SESSION_EXPIRED') return ctx.fail(e); main.innerHTML = `<div class="empty">${esc(String(e))}<br><br><button class="btn secondary" onclick="location.reload()">Try again</button></div>`; } };
  const draw = async () => {
    switch (page) {
      case 'albums': return await albumsPage(v);
      case 'album': return await albumPage(v, id);
      case 'artists': return await artistsPage(v);
      case 'artist': return await artistPage(v, id);
      case 'songs': return await songsPage(v);
      default:
        if (EXTRA[page]) return await EXTRA[page](v, id);
        return await homePage(v);
    }
  };
  try {
    // Pages drawn from a saved copy (ndFast): once the page is up, if the server's answer
    // differs, draw it again without the entrance, unless it is already being used.
    let touched = false; const touch = () => { touched = true; };
    const off = () => ['pointerdown', 'keydown', 'input'].forEach((t) => main.removeEventListener(t, touch, true));
    ['pointerdown', 'keydown', 'input'].forEach((t) => main.addEventListener(t, touch, true));
    ctx.onLeave?.(off);
    await draw();
    const checks = v.checks; v.checks = null;
    Promise.all(checks).then(async (r) => {
      off();
      if (!r.some(Boolean) || !ctx.alive() || touched || window.scrollY > 400) return;
      quiet(); v.final = true;
      try { await draw(); } catch {}
    });
  } catch (e) { fail(e); }
}
// More screens register here (Genres, Playlists, Search).
export const EXTRA = {
  stats: async (v) => (await import('./stats.js')).statsPage(v.main, 'music', v.alive),
};
export const ready = () => window.dispatchEvent(new Event('scrappy:ready'));

// ---------- Home ----------
const MIXES = [
  { key: 'scrappy', name: 'Scrappy Mix', blurb: 'Songs you love and play most, plus a few you forgot about.' },
  { key: 'fresh', name: 'Fresh Finds', blurb: 'Straight from the albums you added most recently.' },
  { key: 'throwback', name: 'Throwback Mix', blurb: 'Older favorites from your library. Turn it up.' },
  { key: 'random', name: 'Random 50', blurb: 'Fifty songs from anywhere in your library. Anything goes.' },
  { key: 'forgotten', name: 'Forgotten Favorites', blurb: 'Songs in your Favorites you haven\'t played in a while.' },
  { key: 'deep', name: 'Deep Cuts', blurb: 'Songs you have barely played, from artists you love.' },
];
const MIXART = {
  scrappy: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  fresh: 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z',
  throwback: 'M3 6h18v12H3zM8 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM10 12h4',
  random: 'M4 4h16v16H4zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  forgotten: 'M12 7v5l3 2M21 12a9 9 0 1 1-3-6.7M21 4v5h-5',
  deep: 'M3 12h3l3-8 4 16 3-8h5',
};
// Keeps mixes varied: at most `max` songs per artist, and the same artist never twice in a row.
export function variety(songs, max = 3, minKeep = 20) {
  // Cap songs per artist, but loosen the cap when a list only has a few artists so it never shrinks to a handful.
  const want = Math.min(songs.length, minKeep); let kept = [];
  for (let cap = max; ; cap++) {
    const per = new Map(); kept = [];
    for (const s of songs) { const k = s.artistId || s.artist || '?'; const n = per.get(k) || 0; if (n < cap) { per.set(k, n + 1); kept.push(s); } }
    if (kept.length >= want || kept.length === songs.length) break;
  }
  const out = []; const rest = kept.slice();
  while (rest.length) {
    const last = out[out.length - 1]; const lk = last && (last.artistId || last.artist);
    let i = rest.findIndex((x) => (x.artistId || x.artist) !== lk); if (i < 0) i = 0;
    out.push(rest.splice(i, 1)[0]);
  }
  return out;
}
async function mixSongs(key) { return variety(await mixSongsRaw(key), key === 'fresh' ? 4 : 2); }
async function mixSongsRaw(key) {
  if (key === 'scrappy') {
    const [st, fr, rnd] = await Promise.all([nd('getStarred2').catch(() => ({})), nd('getAlbumList2', { type: 'frequent', size: 12 }).catch(() => ({})), nd('getRandomSongs', { size: 30 })]);
    const fav = (st.starred2?.song || []).sort(() => Math.random() - 0.5).slice(0, 60);
    const albums = fr.albumList2?.album || [];
    const freq = [];
    for (const a of albums.slice(0, 6)) { try { const r = await nd('getAlbum', { id: a.id }); freq.push(...(r.album.song || []).sort(() => Math.random() - 0.5).slice(0, 3)); } catch {} }
    // Roughly half favorites and most-played, half rediscoveries from across the library.
    const pick = (arr, n) => variety(arr.sort(() => Math.random() - 0.5), 2).slice(0, n);
    const all = [...pick(fav, 15), ...pick(freq, 10), ...pick(rnd.randomSongs?.song || [], 25)];
    const seen = new Set(); return all.filter((s) => !seen.has(s.id) && seen.add(s.id)).sort(() => Math.random() - 0.5).slice(0, 50);
  }
  if (key === 'fresh') {
    const r = await nd('getAlbumList2', { type: 'newest', size: 8 });
    const out = [];
    for (const a of r.albumList2?.album || []) { try { const x = await nd('getAlbum', { id: a.id }); out.push(...(x.album.song || []).slice(0, 5)); } catch {} }
    return out.sort(() => Math.random() - 0.5);
  }
  if (key === 'random') return (await nd('getRandomSongs', { size: 50 })).randomSongs?.song || [];
  if (key === 'forgotten') {
    const st = (await nd('getStarred2')).starred2?.song || [];
    const old = Date.now() - 1000 * 60 * 60 * 24 * 45;
    return st.filter((s) => !s.played || Date.parse(s.played) < old).sort(() => Math.random() - 0.5).slice(0, 80);
  }
  if (key === 'deep') {
    const st = (await nd('getStarred2')).starred2?.song || [];
    const fav = [...new Set(st.map((s) => s.artistId).filter(Boolean))].sort(() => Math.random() - 0.5).slice(0, 12);
    const out = [];
    for (const id of fav) { try { const r = await nd('getArtist', { id }); for (const a of (r.artist?.album || []).sort(() => Math.random() - 0.5).slice(0, 2)) { const x = await nd('getAlbum', { id: a.id }); out.push(...(x.album.song || []).filter((s) => (s.playCount || 0) <= 2)); } } catch {} }
    return out.sort(() => Math.random() - 0.5);
  }
  const r = await nd('getRandomSongs', { size: 80, toYear: new Date().getFullYear() - 10 });
  return r.randomSongs?.song || [];
}
async function homePage(v) {
  const { main, alive } = v;
  main.innerHTML = `
    <div class="mhome-top">
      <div class="mix" id="mix"></div>
      <div class="jump"><h2>Jump back in</h2><div class="jump-grid" id="jump"></div></div>
    </div>
    <div id="hRecent" data-hrow="recent"></div><div id="hRepeat" data-hrow="onrepeat"></div><div id="hBecause" data-hrow="because"></div>
    <div id="hNewFrom" data-hrow="newfrom"></div><div id="hForgot" data-hrow="forgotten"></div><div id="hUnplayed" data-hrow="unplayed"></div>
    <div id="hHistory" data-hrow="history"></div><div id="hMood" data-hrow="mood"></div>`;
  main.querySelector('.mhome-top').dataset.hrow = 'top';
  homeRows(main, 'music', [
    { id: 'top', label: 'Mix and Jump back in' }, { id: 'recent', label: 'Recently added' }, { id: 'onrepeat', label: 'On repeat', smart: true },
    { id: 'because', label: 'Because you played…', smart: true }, { id: 'newfrom', label: 'New from artists you love', smart: true },
    { id: 'forgotten', label: 'Forgotten favorites', smart: true }, { id: 'unplayed', label: "Albums you haven't played", smart: true },
    { id: 'history', label: 'Listening history' }, { id: 'mood', label: 'What are you in the mood for?' },
  ], 'Music');
  smartMusicRows(main, alive);
  wireCards(main);
  // Mix card with arrows.
  let mi = 0;
  const drawMix = (dir = 0) => {
    const m = MIXES[mi];
    const el = main.querySelector('#mix');
    el.innerHTML = `<div class="mix-card${dir ? ' slide' + (dir > 0 ? 'R' : 'L') : ''}"><svg class="mix-art" viewBox="0 0 24 24" aria-hidden="true"><path d="${MIXART[m.key] || MIXART.scrappy}"/></svg>
      <div class="mix-k">MIX ${mi + 1} OF ${MIXES.length}</div><div class="mix-n">${esc(m.name)}</div><p>${esc(m.blurb)}</p>
      <div class="mix-foot"><button type="button" class="btn mix-play" data-playctx="mix:${m.key}">${IC.play}<span>Play</span></button>
      <div class="dots">${MIXES.map((_, i) => `<i class="${i === mi ? 'on' : ''}"></i>`).join('')}</div>
      <button type="button" class="gb mix-prev" aria-label="Previous mix">${MI.back}</button><button type="button" class="gb mix-next" aria-label="Next mix" style="transform:scaleX(-1)">${MI.back}</button></div></div>`;
    el.querySelector('.mix-prev').onclick = () => { mi = (mi + MIXES.length - 1) % MIXES.length; drawMix(-1); };
    el.querySelector('.mix-next').onclick = () => { mi = (mi + 1) % MIXES.length; drawMix(1); };
    el.querySelector('.mix-play').onclick = async (e) => {
      const b = e.currentTarget; b.classList.add('busy');
      try { const songs = await mixSongs(m.key); if (!songs.length) toast('Not enough music for this mix yet.'); else playSongs(songs, 0, { from: { type: 'mix', id: m.key, name: m.name }, shuffle: false }); }
      catch (err) { toast(String(err), true); }
      b.classList.remove('busy');
    };
  };
  drawMix();
  // Jump back in: the first six from Your Library.
  const drawJump = () => {
    const items = libEntries().rec.slice(0, 6);
    main.querySelector('#jump').innerHTML = items.length ? items.map((e) => `<a class="quick" href="${href(kindOf(e.k), e.k.slice(3))}">${coverHtml(e.cv, '', 120, kindOf(e.k) === 'artist' ? 'round' : '')}<div><div class="t1">${esc(e.t)}</div><div class="t2">${esc(e.sub)}</div></div></a>`).join('')
      : '<div class="t2">Albums, artists and playlists you open show up here.</div>';
  };
  drawJump();
  refreshPlaylists().then(() => alive() && drawJump());
  await Promise.all([
    ndLoad('getAlbumList2', { type: 'newest', size: 20 }, (r) => { main.querySelector('#hRecent').innerHTML = row('Recently added', (r.albumList2?.album || []).map((a) => albumCard(a)).join(''), '#/music/albums?sort=newest'); ready(); }, alive),
    ndLoad('getAlbumList2', { type: 'recent', size: 20 }, (r) => {
      // Scrappy's own history first (any type), then albums Navidrome saw played elsewhere.
      const mine = history();
      const seen = new Set(mine.map((h) => h.t === 'album' ? 'album:' + h.id : h.k));
      const nav = (r.albumList2?.album || []).filter((a) => !seen.has('album:' + a.id)).map((a) => ({ k: 'album:' + a.id, t: 'album', id: a.id, name: a.name, cv: a.coverArt, sub: `Album · ${a.artist || ''}`, at: a.played ? Date.parse(a.played) : 0 }));
      const all = [...mine, ...nav].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 20);
      main.querySelector('#hHistory').innerHTML = all.length ? row('Listening history', all.map(historyCard).join('')) : '';
      syncHistory();
    }, alive),
    ndLoad('getGenres', {}, (r) => {
      const gs = (r.genres?.genre || []).filter((g) => g.songCount).sort((a, b) => b.songCount - a.songCount).slice(0, 6);
      const special = `<button type="button" class="mood" style="--h:28" data-mixplay="throwback"><div class="shine"></div><svg class="art" viewBox="0 0 24 24" aria-hidden="true"><path d="${MIXART.throwback}"/></svg><div class="fan" data-fan="__throw"></div><div class="txt"><div class="nm">Throwbacks</div><div class="ct">20+ years old</div></div><span class="hp">${IC.play}</span></button>
        <button type="button" class="mood" style="--h:300" data-mixplay="random"><div class="shine"></div><svg class="art" viewBox="0 0 24 24" aria-hidden="true"><path d="${MIXART.random}"/></svg><div class="fan" data-fan="__surprise"></div><div class="txt"><div class="nm">Surprise me</div><div class="ct">Anything goes</div></div><span class="hp">${IC.play}</span></button>`;
      main.querySelector('#hMood').innerHTML = gs.length ? `<section class="msec"><div class="msec-h"><h2>What are you in the mood for?</h2><a class="seeall" href="#/music/genres">All genres</a></div><div class="moods">${gs.map(moodTile).join('')}${special}</div></section>` : '';
      fillMoodFans(main.querySelector('#hMood'));
      main.querySelectorAll('[data-mixplay]').forEach((b) => (b.onclick = async () => { const m = MIXES.find((x) => x.key === b.dataset.mixplay); try { const songs = await mixSongs(m.key); if (songs.length) playSongs(songs, 0, { from: { type: 'mix', id: m.key, name: m.name }, shuffle: false }); } catch (err) { toast(String(err), true); } }));
    }, alive),
  ]).catch((e) => { if (alive()) toast(String(e), true); });
  wireMoods(main);
}
// ---------- Smart rows (approved mock) ----------
const srow = (title, sub, inner) => `<section class="msec"><div class="msec-h"><h2>${esc(title)}${sub ? `<span class="smart-sub">${esc(sub)}</span>` : ''}</h2></div><div class="mrow">${inner}</div></section>`;
function smartMusicRows(main, alive) {
  const off = (id) => rowOff('music', id);
  const put = (sel, html) => { if (!alive()) return; const el = main.querySelector(sel); if (el) el.innerHTML = html; };
  const DAY = 864e5;
  const lp = lowPriority(alive);
  const row_ = (id, fetcher, render, key = id) => { if (!off(id)) cachedRow('music', key, () => fetcher().catch(() => null), render, lp, id).catch(() => {}); };
  // On repeat: most played songs in the last 30 days (Navidrome's dated history); if that
  // isn't available, your most played albums of all time.
  row_('onrepeat', async () => {
    let ids = [];
    try {
      const { ndHistory } = await import('./stats.js');
      const since = (Date.now() - 30 * DAY) / 1000, n = new Map();
      (await ndHistory()).forEach(([t, id]) => { if (t >= since) n.set(id, (n.get(id) || 0) + 1); });
      ids = [...n.entries()].filter((e) => e[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 40).map((e) => e[0]);
    } catch {}
    if (ids.length >= 4) {
      const songs = (await Promise.all(ids.map((id) => nd('getSong', { id }).then((r) => r.song).catch(() => null)))).filter(Boolean);
      // Two or more songs from one album show as that album (where its top song sits), not a run of the same cover.
      const per = new Map(); songs.forEach((x) => per.set(x.albumId, (per.get(x.albumId) || 0) + 1));
      const seen = new Set(), list = [];
      for (const x of songs) {
        if (per.get(x.albumId) > 1) { if (seen.has(x.albumId)) continue; seen.add(x.albumId); list.push({ album: { id: x.albumId, name: x.album, artist: x.artist, coverArt: x.coverArt } }); }
        else list.push({ song: (({ id, title, artist, artistId, album, albumId, coverArt, duration, genre, year, starred }) => ({ id, title, artist, artistId, album, albumId, coverArt, duration, genre, year, starred }))(x) });
        if (list.length >= 14) break;
      }
      return { mixed: list };
    }
    const r = await nd('getAlbumList2', { type: 'frequent', size: 14 });
    return { albums: r?.albumList2?.album || [] };
  }, (d) => {
    if (d.mixed) {
      const songs = d.mixed.filter((m) => m.song).map((m) => m.song);
      put('#hRepeat', srow('On repeat', "What you've played most in the last 30 days", d.mixed.map((m) => m.album ? albumCard(m.album) : `<a class="mcard" href="${href('album', m.song.albumId)}?song=${encodeURIComponent(m.song.id)}">
        <div class="mcard-art">${coverHtml(m.song.coverArt, m.song.title, 300)}<button type="button" class="hoverplay" data-repeat="${songs.indexOf(m.song)}" aria-label="Play">${IC.play}</button></div>
        <div class="t1">${esc(m.song.title)}</div><div class="t2">${esc(m.song.artist || '')}</div></a>`).join('')));
      const el = main.querySelector('#hRepeat');
      if (el) el.onclick = (e) => { const b = e.target.closest('[data-repeat]'); if (!b) return; e.preventDefault(); e.stopPropagation(); playSongs(songs, +b.dataset.repeat, { shuffle: false }); };
    } else put('#hRepeat', d.albums?.length ? srow('On repeat', 'Your most played albums', d.albums.map((a) => albumCard(a)).join('')) : '');
   }, 'onrepeat2');
  // Because you played: artists like the one you played last, using each artist's real
  // picture and album count from your library (artists with no albums here are left out).
  row_('because', async () => {
    const r = await nd('getAlbumList2', { type: 'recent', size: 1 });
    const a = r.albumList2?.album?.[0]; if (!a?.artistId) return { name: '', list: [] };
    const [info, all] = await Promise.all([nd('getArtistInfo2', { id: a.artistId, count: 30 }), nd('getArtists')]);
    const lib = new Map((all.artists?.index || []).flatMap((g) => g.artist || []).map((x) => [x.id, x]));
    // Navidrome can list a same-named artist with no albums (e.g. "JAY Z" from a feature credit):
    // match by name to the one that has your albums, and leave out anyone you have no albums for.
    const norm = (n) => String(n || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '');
    const byName = new Map();
    lib.forEach((x) => { if (x.albumCount > 0) { const k = norm(x.name); if (!byName.has(k) || byName.get(k).albumCount < x.albumCount) byName.set(k, x); } });
    const seen = new Set([a.artistId]);
    const list = (info.artistInfo2?.similarArtist || []).map((x) => { const m = lib.get(x.id); return m?.albumCount > 0 ? m : byName.get(norm(x.name)); })
      .filter((x) => x && !seen.has(x.id) && seen.add(x.id)).slice(0, 16);
    return { name: a.artist, list };
  }, (d) => put('#hBecause', d.list?.length >= 4 ? srow(`Because you played ${d.name}`, 'Similar artists in your library', d.list.map(artistCard).join('')) : ''), 'because2');
  // New from artists you love: recently added albums by the artists you play most.
  row_('newfrom', async () => {
    const [f, n] = await Promise.all([nd('getAlbumList2', { type: 'frequent', size: 60 }), nd('getAlbumList2', { type: 'newest', size: 200 })]);
    const fav = new Set((f.albumList2?.album || []).map((a) => a.artistId).filter(Boolean).slice(0, 30));
    // Albums already in Recently added (the 20 newest) are not repeated here.
    const skip = off('recent') ? 0 : 20;
    return (n.albumList2?.album || []).slice(skip).filter((a) => fav.has(a.artistId)).slice(0, 14);
  }, (list) => put('#hNewFrom', list.length >= 4 ? srow('New from artists you love', 'Recently added albums by artists you play a lot', list.map((a) => albumCard(a)).join('')) : ''));
  // Forgotten favorites: favorite albums (or albums of favorite songs) not played in 3+ months.
  row_('forgotten', async () => {
    const r = await nd('getStarred2');
    const old = (p) => !p || Date.now() - new Date(p).getTime() > 90 * DAY;
    let list = (r.starred2?.album || []).filter((a) => old(a.played));
    if (list.length < 4) {
      const seen = new Set(list.map((a) => a.id));
      (r.starred2?.song || []).filter((x) => old(x.played) && x.albumId && !seen.has(x.albumId) && seen.add(x.albumId))
        .forEach((x) => list.push({ id: x.albumId, name: x.album, artist: x.artist, coverArt: x.coverArt }));
    }
    return list.sort(() => Math.random() - 0.5).slice(0, 14);
  }, (list) => put('#hForgot', list.length >= 4 ? srow('Forgotten favorites', "Favorites you haven't played in 3+ months", list.map((a) => albumCard(a)).join('')) : ''));
  row_('unplayed', async () => {
    const r = await nd('getAlbumList2', { type: 'random', size: 200 });
    return (r.albumList2?.album || []).filter((a) => !a.playCount).slice(0, 14);
  }, (list) => put('#hUnplayed', list.length >= 4 ? srow("Albums you haven't played", 'Still waiting for their first spin', list.map((a) => albumCard(a)).join('')) : ''));
}
// History cards: a little badge says what kind of thing it is, plus when you played it.
const HB = { song: MI.note, album: MI.album, artist: MI.artist, playlist: MI.playlist, mix: IC.shuffle, genre: MI.genres };
function ago(t) {
  if (!t) return '';
  const m = (Date.now() - t) / 60000;
  if (m < 2) return 'Just now'; if (m < 60) return `${Math.round(m)} minutes ago`;
  const h = m / 60; if (h < 24) return h < 2 ? '1 hour ago' : `${Math.round(h)} hours ago`;
  const d = h / 24; if (d < 2) return 'Yesterday'; if (d < 7) return `${Math.round(d)} days ago`; if (d < 14) return 'Last week';
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
function historyCard(e) {
  const link = e.t === 'song' ? (e.albumId ? `${href('album', e.albumId)}?song=${encodeURIComponent(e.id)}` : '#/music') : e.t === 'mix' ? '#/music' : e.t === 'genre' ? `#/music/genre/${encodeURIComponent(e.id)}` : href(e.t, e.id);
  return `<a class="mcard hcard${e.t === 'artist' ? ' art' : ''}" href="${link}" data-hk="${esc(e.k)}">
    <div class="mcard-art${e.t === 'artist' ? ' round' : ''}">${coverHtml(e.cv, e.name, 300, e.t === 'artist' ? 'round' : '')}<span class="hbadge">${HB[e.t] || MI.note}</span></div>
    <div class="t1">${esc(e.name)}</div><div class="t2">${esc(e.sub || '')}</div><div class="t2 hwhen" data-at="${e.at || 0}">${esc(ago(e.at))}</div></a>`;
}
function syncHistory() {
  const cur = current();
  document.querySelectorAll('.hcard').forEach((c) => {
    const k = c.dataset.hk; const w = c.querySelector('.hwhen');
    const now = cur && music.playing && (k === 'song:' + cur.id || (music.from && k === (music.from.type === 'artistfav' ? 'artist' : music.from.type) + ':' + music.from.id));
    w.textContent = now ? 'Playing now' : ago(+w.dataset.at); w.classList.toggle('now', !!now);
  });
}
onMusic(syncHistory);
// Mood tiles: a faint icon that fits the genre, plus a few album covers fanned out.
const GICON = [
  [/hip|rap|trap|drill/i, 'M9 3h6v11a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3M8 21h8'],
  [/rock|metal|punk|grunge/i, 'M13 2 4 14h7l-1 8 9-12h-7z'],
  [/r&b|rnb|soul|love/i, 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'],
  [/electr|house|techno|edm|dance|psych/i, 'M2 12h2l2-6 3 12 3-16 3 14 2-8 2 4h3'],
  [/chill|ambient|lo-?fi|jazz|sleep/i, 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'],
  [/pop|indie/i, 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z'],
  [/country|folk|acoustic|blues/i, 'M12 3v12M8 21a4 4 0 1 1 8 0M7 7l10 0'],
  [/classic|orchestra|piano/i, 'M4 4h16v16H4zM8 4v10M12 4v10M16 4v10'],
];
const gIcon = (name) => (GICON.find(([re]) => re.test(name)) || [0, 'M9 18V6l10-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM19 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z'])[1];
export function fillMoodFans(root) {
  const io = new IntersectionObserver((ents) => ents.forEach(async (en) => {
    if (!en.isIntersecting) return; io.unobserve(en.target);
    const g = en.target.dataset.fan;
    try {
      const r = g === '__surprise' ? await nd('getAlbumList2', { type: 'random', size: 3 }) : g === '__throw' ? await nd('getAlbumList2', { type: 'byYear', fromYear: 1950, toYear: new Date().getFullYear() - 20, size: 3 }) : await nd('getAlbumList2', { type: 'byGenre', genre: g, size: 12 });
      const as = (r.albumList2?.album || []).sort(() => Math.random() - 0.5).slice(0, 3);
      en.target.innerHTML = as.map((a) => `<span style="background-image:url('${cover(a.coverArt, 120)}')"></span>`).join('');
    } catch {}
  }), { rootMargin: '200px' });
  root.querySelectorAll('[data-fan]').forEach((f) => io.observe(f));
}
export function moodTile(g) {
  const h = genreHue(g.value);
  return `<a class="mood" href="#/music/genre/${encodeURIComponent(g.value)}" style="--h:${h}"><div class="shine"></div><svg class="art" viewBox="0 0 24 24" aria-hidden="true"><path d="${gIcon(g.value)}"/></svg><div class="fan" data-fan="${esc(g.value)}"></div>
    <div class="txt"><div class="nm">${esc(g.value)}</div><div class="ct">${plural(g.songCount, 'song')}</div></div>
    <button type="button" class="hp" data-playgenre="${esc(g.value)}" aria-label="Play ${esc(g.value)}">${IC.play}</button></a>`;
}
export function wireMoods(el) {
  if (wiredMoods.has(el)) return; wiredMoods.add(el);
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-playgenre]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    try { const r = await nd('getSongsByGenre', { genre: b.dataset.playgenre, count: 300 }); playSongs(r.songsByGenre?.song || [], 0, { shuffle: true, from: { type: 'genre', id: b.dataset.playgenre, name: b.dataset.playgenre } }); }
    catch (err) { toast(String(err), true); }
  });
}

// ---------- Albums (grouped by artist, each with its songs) ----------
const albumListQ = (type, off) => q({ type, size: 500, offset: off });
const albumsMem = new Map();
async function allAlbums(type = 'alphabeticalByArtist') {
  const out = [];
  for (let off = 0; off < 20000; off += 500) {
    const r = await nd('getAlbumList2', albumListQ(type, off));
    const a = r.albumList2?.album || []; out.push(...a);
    if (a.length < 500) break;
  }
  albumsMem.set(type, out);
  return out;
}
// The list as it was last time, from the copies saved on this computer.
async function savedAlbums(type) {
  const out = [];
  for (let off = 0; off < 20000; off += 500) {
    const r = await api.ndCached('getAlbumList2', albumListQ(type, off)).catch(() => null);
    const a = r?.albumList2?.album; if (!a) break;
    out.push(...a);
    if (a.length < 500) break;
  }
  return out;
}
// Open with what we already have (this session's list, else last time's saved copy) and let
// the server's answer follow in `fresh`; only a first-ever visit waits for the server.
async function albumsFast(type = 'alphabeticalByArtist') {
  const fresh = allAlbums(type);
  fresh.catch(() => {});
  let list = albumsMem.get(type) || await savedAlbums(type);
  if (!list.length) list = await fresh;
  return { list, fresh };
}
const albumsSig = (l) => l.map((a) => `${a.id}|${a.name}|${a.artist}|${a.coverArt}|${a.songCount}|${a.year}|${a.genre}`).join('\n');
/** A long list drawn a screenful at once and the rest in small pieces while the page is idle,
 *  so opening it never freezes the app. Returns a function that stops it. */
export function drawInPieces(box, parts, { first = 8, step = 24, empty = '', alive = () => true, after } = {}) {
  let n = 0, stop = false;
  box.innerHTML = parts.length ? parts.slice(0, first).join('') : empty; n = first; after?.();
  const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 300 }) : (f) => setTimeout(f, 30);
  const more = () => { if (stop || n >= parts.length || !alive() || !box.isConnected) return; box.insertAdjacentHTML('beforeend', parts.slice(n, n + step).join('')); n += step; after?.(); idle(more); };
  if (n < parts.length) idle(more);
  const halt = () => { stop = true; };
  // Draw everything up to part i straight away (used to jump to a letter not drawn yet).
  halt.upTo = (i) => { if (stop || i < n || !box.isConnected) return; box.insertAdjacentHTML('beforeend', parts.slice(n, i + 1).join('')); n = i + 1; after?.(); };
  return halt;
}
// The four ways to sort the Albums page. A-Z letters (and the jump rail) on Artist and Album title.
const ALBUM_SORTS = [['artist', 'Artist'], ['title', 'Album title'], ['date', 'Release date'], ['newest', 'Newest']];
const azLetter = (t) => { const c = (t || '').trim().normalize('NFD')[0]?.toUpperCase() || '#'; return /[A-Z]/.test(c) ? c : '#'; };
const azCmp = (x, y) => (azLetter(y) === '#') - (azLetter(x) === '#') || x.localeCompare(y, undefined, { sensitivity: 'base', numeric: true });
const addedAgo = (iso) => {
  const d = iso ? (Date.now() - Date.parse(iso)) / 864e5 : NaN; if (!(d >= 0)) return '';
  const n = (v, w) => `Added ${v} ${w}${v === 1 ? '' : 's'} ago`;
  return d < 1 ? 'Added today' : d < 2 ? 'Added yesterday' : d < 7 ? n(Math.floor(d), 'day') : d < 30 ? n(Math.round(d / 7), 'week') : d < 365 ? n(Math.round(d / 30), 'month') : n(Math.round(d / 365), 'year');
};
const addedBand = (iso) => { const d = iso ? (Date.now() - Date.parse(iso)) / 864e5 : Infinity; return d < 7 ? 'This week' : d < 30 ? 'This month' : d < 365 ? 'This year' : 'Earlier'; };
async function albumsPage(v) {
  const { main, alive, params } = v;
  let sort = params.get('sort') || localStorage.getItem('malbumsort') || 'artist';
  if (!ALBUM_SORTS.some(([k]) => k === sort)) sort = 'artist';
  localStorage.setItem('malbumsort', sort);
  const az = sort === 'artist' || sort === 'title';
  const { list: first, fresh } = await albumsFast(sort === 'newest' ? 'newest' : 'alphabeticalByArtist');
  if (!alive()) return;
  let albums = first, groups = [], secs = [];
  // secs: the page's sections in order, each { key, head, groups: [{ id, name, albums }] }.
  const regroup = () => {
    let list = albums;
    if (sort === 'artist') list = albums.slice().sort((x, y) => azCmp(x.artist || '', y.artist || '') || (x.year || 0) - (y.year || 0) || azCmp(x.name || '', y.name || ''));
    else if (sort === 'title') list = albums.slice().sort((x, y) => azCmp(x.name || '', y.name || '') || azCmp(x.artist || '', y.artist || ''));
    else if (sort === 'date') list = albums.slice().sort((x, y) => (y.year || 0) - (x.year || 0) || azCmp(x.artist || '', y.artist || '') || azCmp(x.name || '', y.name || ''));
    const keyOf = sort === 'artist' ? (a) => azLetter(a.artist) : sort === 'title' ? (a) => azLetter(a.name) : sort === 'date' ? (a) => (a.year ? String(a.year) : 'Unknown year') : (a) => addedBand(a.created);
    const artists = new Map(); secs = [];
    for (const a of list) {
      const key = keyOf(a);
      let sec = secs[secs.length - 1];
      if (!sec || sec.key !== key) { sec = { key, head: key, groups: [] }; secs.push(sec); }
      const gk = sort === 'artist' ? (a.artistId || a.artist) : '_';
      let g = sec.groups[sec.groups.length - 1];
      if (!g || g.k !== gk) { g = { k: gk, id: a.artistId, name: a.artist, albums: [] }; sec.groups.push(g); if (sort === 'artist') artists.set(gk, g); }
      g.albums.push(a);
    }
    groups = sort === 'artist' ? [...artists.values()] : [];
  };
  regroup();
  const countText = () => `${plural(albums.length, 'album')} · ${plural(new Set(albums.map((a) => a.artistId)).size, 'artist')}`;
  main.innerHTML = `
    <div class="mpage-h"><h1 class="disp">Albums</h1><span class="t2 cnt" id="aCnt">${countText()}</span>
      <label class="msearch wide">${MI.search}<input type="search" id="aFind" placeholder="Search albums, artists, songs" spellcheck="false"></label>
      <div class="asort"><span class="asort-l">Sort</span><div class="seg">${ALBUM_SORTS.map(([k, l]) => `<a href="#/music/albums?sort=${k}" class="${sort === k ? 'on' : ''}">${l}</a>`).join('')}</div></div>
    </div>
    <div id="aList"></div><nav class="rail" id="aRail" aria-label="Jump to letter" hidden></nav><div class="azbig" id="aBig" aria-hidden="true"></div>`;
  const list = main.querySelector('#aList'), rail = main.querySelector('#aRail'), bigEl = main.querySelector('#aBig');
  // The song list's space is kept from the start (two columns of 36px rows), so nothing below
  // moves when the songs arrive.
  const songsH = (n, cols = 2) => Math.max(40, Math.ceil((n || 0) / cols) * 36);
  const waitHtml = '<div class="t2 ab-wait">…</div>';
  const block = (a) => `<div class="ab" data-album="${esc(a.id)}" style="--s2:${songsH(a.songCount)}px;--s1:${songsH(a.songCount, 1)}px">
      <a class="ab-cover" href="${href('album', a.id)}">${coverHtml(a.coverArt, a.name, 400)}<button type="button" class="hoverplay" data-playalbum="${esc(a.id)}" aria-label="Play">${IC.play}</button></a>
      <div class="ab-body"><a class="ab-t disp" href="${href('album', a.id)}">${esc(a.name)}</a>
        <div class="t2">${[sort !== 'artist' ? a.artist : '', sort === 'newest' ? addedAgo(a.created) : '', a.year, a.genre, plural(a.songCount, 'song'), totalTime(a.duration || 0)].filter(Boolean).map(esc).join(' · ')}</div>
        <div class="ab-btns"><button type="button" class="btn" data-abplay="${esc(a.id)}" data-playctx="album:${esc(a.id)}">${IC.play}<span>Play</span></button><button type="button" class="btn secondary" data-abshuf="${esc(a.id)}">${IC.shuffle}<span>Shuffle</span></button><button type="button" class="gb sq" data-abmore="${esc(a.id)}" aria-label="More">${IC.more}</button></div>
        <div class="ab-songs" data-songs="${esc(a.id)}">${waitHtml}</div></div></div>`;
  const artistGroup = (g) => `<section class="ag">
      <div class="ag-h"><a class="ag-a" href="${g.id ? href('artist', g.id) : '#'}">${coverHtml(g.albums[0].coverArt && 'ar-' + g.id, g.name, 120, 'round')}<div><div class="disp">${esc(g.name)}</div><div class="t2">${plural(g.albums.length, 'album')} · ${plural(g.albums.reduce((n, a) => n + (a.songCount || 0), 0), 'song')}</div></div></a>
      ${g.id ? `<button type="button" class="btn secondary sm" data-shufartist="${esc(g.id)}">${IC.shuffle}<span>Shuffle artist</span></button>` : ''}</div>
      ${g.albums.map(block).join('')}</section>`;
  let stopDraw = null, lastFilter = '', partOf = new Map();
  const draw = (filter = '') => {
    lastFilter = filter;
    const f = filter.trim().toLowerCase();
    const match = (a) => !f || (a.name + ' ' + a.artist).toLowerCase().includes(f);
    const parts = []; partOf = new Map();
    for (const sec of secs) {
      const gs = sec.groups.map((g) => ({ ...g, albums: g.albums.filter(match) })).filter((g) => g.albums.length);
      if (!gs.length) continue;
      const n = gs.reduce((t, g) => t + g.albums.length, 0);
      const head = `<div class="lsec asec" data-az="${esc(sec.key)}">${esc(sec.head)}<span>${sort === 'artist' ? plural(gs.length, 'artist') : plural(n, 'album')}</span></div>`;
      partOf.set(sec.key, parts.length);
      const pieces = sort === 'artist' ? gs.map(artistGroup) : gs.flatMap((g) => g.albums.map(block));
      pieces[0] = head + pieces[0];
      parts.push(...pieces);
    }
    rail.hidden = !az || !parts.length;
    if (az) rail.innerHTML = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((L) => `<button type="button" class="${partOf.has(L) ? '' : 'off'}" data-l="${L}" aria-label="Jump to ${L}">${L}</button>`).join('');
    stopDraw?.(); near.disconnect(); far.disconnect();
    stopDraw = drawInPieces(list, parts, { first: sort === 'artist' ? 6 : 10, step: sort === 'artist' ? 6 : 16, empty: '<div class="empty">No albums match.</div>', alive, after: observe });
    syncRows(); spy();
  };
  // A-Z rail: jump to a letter (drawing the page up to it first if it isn't drawn yet),
  // flash the letter big in the middle, and keep the letter you're on lit while scrolling.
  let lockSpy = 0, bigT;
  const lit = (L) => rail.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.l === L));
  rail.addEventListener('click', (e) => {
    const b = e.target.closest('[data-l]'); const L = b?.dataset.l; if (!b || b.classList.contains('off') || !partOf.has(L)) return;
    stopDraw?.upTo?.(partOf.get(L));
    const h = list.querySelector(`.asec[data-az="${CSS.escape(L)}"]`); if (!h) return;
    lockSpy = Date.now(); lit(L);
    const to = () => window.scrollY + h.getBoundingClientRect().top - 130;
    window.scrollTo({ top: to(), behavior: 'smooth' });
    // Albums further up may settle to their real height as they're passed; land exactly.
    const land = (tries) => setTimeout(() => {
      if (!h.isConnected) return;
      const off = h.getBoundingClientRect().top - 130;
      if (Math.abs(off) > 4) window.scrollTo({ top: to() });
      if (tries) land(tries - 1);
    }, 220);
    setTimeout(() => land(2), 700);
    bigEl.textContent = L; bigEl.classList.remove('show'); void bigEl.offsetWidth; bigEl.classList.add('show');
    clearTimeout(bigT); bigT = setTimeout(() => bigEl.classList.remove('show'), 850);
    h.classList.remove('flash'); void h.offsetWidth; h.classList.add('flash');
  });
  let spyQ = false;
  const spy = () => {
    if (!az || spyQ) return; spyQ = true;
    requestAnimationFrame(() => {
      spyQ = false; if (Date.now() - lockSpy < 900 || !list.isConnected) return;
      let cur = null;
      for (const h of list.querySelectorAll('.asec')) { if (h.getBoundingClientRect().top <= 150) cur = h.dataset.az; else break; }
      lit(cur || list.querySelector('.asec')?.dataset.az);
    });
  };
  window.addEventListener('scroll', spy, { passive: true });
  v.ctx.onLeave(() => window.removeEventListener('scroll', spy));
  // Each album's songs: the saved copy straight away, then the server's (a few at a time)
  // to catch changes. Songs are drawn as an album nears the screen and dropped again once
  // it is far away, so the page stays light however far you scroll.
  const songsOf = new Map(), checked = new Set();
  const albumQ = (id) => q({ id });
  const fetchSongs = async (id) => { const songs = (await nd('getAlbum', albumQ(id))).album.song || []; songsOf.set(id, songs); checked.add(id); return songs; };
  const getAlbumSongs = async (id) => {
    if (songsOf.has(id)) return songsOf.get(id);
    const c = await api.ndCached('getAlbum', albumQ(id)).catch(() => null);
    if (c?.album?.song) { songsOf.set(id, c.album.song); return c.album.song; }
    return fetchSongs(id);
  };
  let busy = 0; const waiting = [];
  const pump = () => { while (busy < 3 && waiting.length) { const job = waiting.shift(); busy++; job().catch(() => {}).finally(() => { busy--; pump(); }); } };
  const sig = (songs) => songs.map((s) => `${s.id}|${s.title}|${s.duration}|${s.starred ? 1 : 0}`).join(',');
  const fill = (box, id, songs) => {
    const cur = current();
    const half = Math.ceil(songs.length / 2);
    const col = (arr, off) => `<div class="ab-col">${arr.map((s, i) => `<div class="srow mini${cur?.id === s.id ? ' now' + (music.playing ? ' playing' : '') : ''}" data-i="${off + i}" data-id="${esc(s.id)}"><span class="c-f"><button type="button" class="gb sfav${s.starred ? ' on' : ''}" title="${s.starred ? 'Remove from Favorites' : 'Add to Favorites'}" aria-label="${s.starred ? 'Remove from Favorites' : 'Add to Favorites'}">${s.starred ? IC.heartOn : IC.heart}</button></span><span class="c-n"><b>${s.track || off + i + 1}</b>${MI.eq}<button type="button" class="rowplay" aria-label="Play">${IC.play}</button></span><span class="c-t t1">${esc(s.title)}</span><span class="c-l t2">${fmt(s.duration)}</span><span class="c-m"><button type="button" class="gb smore" aria-label="More">${IC.more}</button></span></div>`).join('')}</div>`;
    box.innerHTML = col(songs.slice(0, half), 0) + col(songs.slice(half), half);
    box.dataset.shown = sig(songs);
    if (!box.dataset.wired) { box.dataset.wired = 1; wireSongs(box, () => songsOf.get(id) || [], { type: 'album', id, name: albums.find((x) => x.id === id)?.name }, { quietFav: true }); }
  };
  const near = new IntersectionObserver((ents) => ents.forEach(async (en) => {
    if (!en.isIntersecting) return; near.unobserve(en.target); far.observe(en.target);
    const box = en.target.querySelector('[data-songs]'), id = box.dataset.songs;
    try {
      const songs = await getAlbumSongs(id);
      if (!box.isConnected) return;
      fill(box, id, songs);
      if (!checked.has(id)) { checked.add(id); waiting.push(async () => { if (!alive()) return; const now = await fetchSongs(id); if (box.isConnected && box.dataset.shown && box.dataset.shown !== sig(now)) fill(box, id, now); }); pump(); }
    } catch { box.innerHTML = ''; }
  }), { rootMargin: '700px' });
  const far = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (en.isIntersecting) return; far.unobserve(en.target);
    const box = en.target.querySelector('[data-songs]');
    if (box.dataset.shown) { box.innerHTML = waitHtml; delete box.dataset.shown; }
    near.observe(en.target);
  }), { rootMargin: '4000px' });
  const observe = () => list.querySelectorAll('.ab:not([data-seen])').forEach((el) => { el.dataset.seen = 1; near.observe(el); });
  v.ctx.onLeave(() => { stopDraw?.(); near.disconnect(); far.disconnect(); waiting.length = 0; });
  list.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-abplay],[data-abshuf],[data-abmore],[data-shufartist]'); if (!t) return;
    e.preventDefault();
    try {
      if (t.dataset.shufartist) {
        const g = groups.find((x) => x.id === t.dataset.shufartist);
        const all = (await Promise.all(g.albums.map((a) => getAlbumSongs(a.id)))).flat();
        return playSongs(all, 0, { shuffle: true, from: { type: 'artist', id: g.id, name: g.name } });
      }
      const id = t.dataset.abplay || t.dataset.abshuf || t.dataset.abmore;
      const al = albums.find((x) => x.id === id); const songs = await getAlbumSongs(id);
      const from = { type: 'album', id, name: al?.name };
      if (t.dataset.abplay) playSongs(songs, 0, { from, shuffle: false });
      else if (t.dataset.abshuf) playSongs(songs, 0, { from, shuffle: true });
      else listMenu(songs, t, [{ label: 'Go to album', icon: MI.album, run: () => (location.hash = href('album', id)) }, { label: 'Go to artist', icon: MI.artist, run: () => (location.hash = href('artist', al.artistId)) }]);
    } catch (err) { toast(String(err), true); }
  });
  wireCards(list);
  let ft; main.querySelector('#aFind').addEventListener('input', (e) => { clearTimeout(ft); ft = setTimeout(() => draw(e.target.value), 150); });
  draw(); ready();
  // The server's list: redraw only if it differs from what's showing.
  fresh.then((f) => { if (!alive() || f === albums || albumsSig(f) === albumsSig(albums)) return; albums = f; regroup(); quiet(); main.querySelector('#aCnt').textContent = countText(); draw(lastFilter); }).catch(() => {});
}

// ---------- One album ----------
async function albumPage(v, id) {
  const { main, alive, params } = v;
  const hl = params.get('song');
  let album = null;
  await ndLoad('getAlbum', { id }, (r) => {
    album = r.album; const songs = album.song || [];
    const multiDisc = new Set(songs.map((s) => s.discNumber || 1)).size > 1;
    bump({ k: 'al:' + album.id, t: album.name, sub: `Album · ${album.artist || ''}`, cv: album.coverArt });
    main.innerHTML = `
      <div class="mhero" style="--h:${hue(album.name)}"><div class="mhero-bg">${album.coverArt ? `<img src="${cover(album.coverArt, 600)}" alt="" onload="this.classList.add('in')" onerror="this.remove()">` : ''}</div>
        <div class="crumbs"><button type="button" class="gb sq" onclick="history.back()" aria-label="Back">${MI.back}</button><a href="#/music/albums">Albums</a><span>›</span><b>${esc(album.name)}</b></div>
        <div class="mhero-in">${sleeveHtml(album)}
          <div style="min-width:0"><div class="kicker" data-np="${esc(album.id)}">ALBUM</div><h1 class="disp mtitle">${esc(album.name)}</h1>
            <div class="meta">${album.artistId ? `<a href="${href('artist', album.artistId)}">${esc(album.artist)}</a>` : esc(album.artist || '')}${[album.year, album.genre, plural(songs.length, 'song') + ', ' + totalTime(album.duration || 0)].filter(Boolean).map((x) => ' · ' + esc(x)).join('')}</div>
            <div class="mbtns"><button type="button" class="btn" id="alPlay" data-playctx="album:${esc(album.id)}">${IC.play}<span>Play</span></button><button type="button" class="btn secondary" id="alShuf">${IC.shuffle}<span>Shuffle</span></button>
            <button type="button" class="gb sq${album.starred ? ' on' : ''}" id="alFav" title="${album.starred ? 'Remove from Favorites' : 'Add to Favorites'}">${album.starred ? IC.heartOn : IC.heart}</button><button type="button" class="gb sq" id="alMore" aria-label="More">${IC.more}</button></div></div></div></div>
      <div class="stable album" id="alSongs">${multiDisc ? discTables(songs) : songTable(songs, { cols: ['plays', 'noartist'], numbers: true })}</div>
      <div class="t2 relnote">${relDate(album)}${album.recordLabels?.[0]?.name ? ' · ' + esc(album.recordLabels[0].name) : ''}</div>
      <div id="alMore1"></div><div id="alMore2"></div>`;
    const from = { type: 'album', id: album.id, name: album.name };
    wireSongs(main.querySelector('#alSongs'), () => songs, from);
    main.querySelector('#alPlay').onclick = () => playSongs(songs, 0, { from, shuffle: false });
    main.querySelector('#alShuf').onclick = () => playSongs(songs, 0, { from, shuffle: true });
    main.querySelector('#alMore').onclick = (e) => listMenu(songs, e.currentTarget, album.artistId ? [{ label: 'Go to artist', icon: MI.artist, run: () => (location.hash = href('artist', album.artistId)) }] : []);
    main.querySelector('#alFav').onclick = async (e) => {
      const b = e.currentTarget; const on = !album.starred;
      try { await nd(on ? 'star' : 'unstar', { albumId: album.id }); album.starred = on ? 'y' : undefined; b.classList.toggle('on', on); b.innerHTML = on ? IC.heartOn : IC.heart; b.title = on ? 'Remove from Favorites' : 'Add to Favorites'; toast(on ? 'Album added to Favorites.' : 'Album removed from Favorites.'); }
      catch (err) { toast(String(err), true); }
    };
    if (hl) { const r2 = main.querySelector(`.srow[data-id="${CSS.escape(hl)}"]`); if (r2) { r2.classList.add('hl'); setTimeout(() => r2.scrollIntoView({ block: 'center', behavior: 'smooth' }), 200); } }
    syncRows(); ready();
  }, alive);
  if (!album || !alive()) return;
  wireCards(main);
  // More by this artist, and more like this (same genre).
  if (album.artistId) nd('getArtist', { id: album.artistId }).then((r) => {
    const others = (r.artist?.album || []).filter((a) => a.id !== album.id);
    if (alive() && others.length) main.querySelector('#alMore1').innerHTML = row(`More by ${album.artist}`, others.map((a) => albumCard(a, a.year || '')).join(''), href('artist', album.artistId));
  }).catch(() => {});
  if (album.genre) nd('getAlbumList2', { type: 'byGenre', genre: album.genre, size: 24 }).then((r) => {
    const like = (r.albumList2?.album || []).filter((a) => a.id !== album.id && a.artistId !== album.artistId).sort(() => Math.random() - 0.5);
    const seenAr = new Set(); like.splice(0, like.length, ...like.filter((a) => !seenAr.has(a.artistId) && seenAr.add(a.artistId)).slice(0, 12));
    if (alive() && like.length) main.querySelector('#alMore2').innerHTML = row('More like this', like.map((a) => albumCard(a)).join(''));
  }).catch(() => {});
}
function discTables(songs) {
  const discs = [...new Set(songs.map((s) => s.discNumber || 1))];
  let n = 0;
  return discs.map((d) => { const ss = songs.filter((s) => (s.discNumber || 1) === d); const start = n; n += ss.length; return `<div class="disc">Disc ${d}</div>` + songTable(ss, { cols: ['plays', 'noartist'], numbers: true, start }); }).join('');
}

// ---------- Artists ----------
async function artistsPage(v) {
  const { main, alive, params } = v;
  const sort = params.get('sort') || 'az';
  await ndLoad('getArtists', {}, async (r) => {
    let list = (r.artists?.index || []).flatMap((g) => g.artist || []);
    // Most played and Recently added come from the album list, summed up per artist.
    if (sort !== 'az') {
      const albums = await albumsFast(sort === 'recent' ? 'newest' : 'alphabeticalByArtist').then((r) => r.list).catch(() => []);
      if (!alive()) return;
      const score = new Map();
      albums.forEach((a, i) => { if (!a.artistId) return; const v = sort === 'recent' ? -i : (a.playCount || 0); score.set(a.artistId, sort === 'recent' ? Math.max(score.get(a.artistId) ?? -Infinity, v) : (score.get(a.artistId) || 0) + v); });
      list = [...list].sort((a, b) => (score.get(b.id) ?? -Infinity) - (score.get(a.id) ?? -Infinity) || a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
    }
    const chip = (k, t) => `<a href="#/music/artists${k === 'az' ? '' : '?sort=' + k}" class="${sort === k ? 'on' : ''}">${t}</a>`;
    main.innerHTML = `<div class="mpage-h"><h1 class="disp">Artists</h1><span class="t2 cnt">${plural(list.length, 'artist')}</span>
      <div class="seg">${chip('az', 'A-Z')}${chip('played', 'Most played')}${chip('recent', 'Recently added')}</div>
      <label class="msearch">${MI.search}<input type="search" id="arFind" placeholder="Filter artists" spellcheck="false"></label></div><div class="mgrid argrid" id="arList"></div>`;
    let stopDraw = null;
    const draw = (f = '') => {
      f = f.trim().toLowerCase();
      const as = list.filter((a) => !f || a.name.toLowerCase().includes(f));
      stopDraw?.();
      stopDraw = drawInPieces(main.querySelector('#arList'), as.map(artistCard), { first: 60, step: 120, empty: '<div class="empty">No artists match.</div>', alive });
    };
    draw();
    main.querySelector('#arFind').addEventListener('input', (e) => draw(e.target.value));
    ready();
  }, alive);
}

// ---------- One artist ----------
async function artistPage(v, id) {
  const { main, alive } = v;
  const r = await ndFast('getArtist', { id }, v);
  if (!alive()) return;
  const ar = r.artist; const albums = (ar.album || []).sort((a, b) => (b.year || 0) - (a.year || 0));
  // The parts that used to trickle in (Popular, Favorite songs, About, Fans also like) are
  // drawn with the page when we have them from a previous visit.
  const PARTS = [['getTopSongs', { artist: ar.name, count: 20 }], ['getStarred2', {}], ['getArtistInfo2', { id: ar.id, count: 12 }]];
  const had = await Promise.all(PARTS.map(([e, p]) => ndSaved(e, p)));
  if (!alive()) return;
  const songCount = albums.reduce((n, a) => n + (a.songCount || 0), 0);
  const plays = albums.reduce((n, a) => n + (a.playCount || 0), 0);
  bump({ k: 'ar:' + ar.id, t: ar.name, sub: 'Artist', cv: ar.coverArt });
  main.innerHTML = `
    <div class="arhero" style="--h:${hue(ar.name)}"><div class="arhero-bg" id="arBg">${ar.coverArt ? `<img src="${cover(ar.coverArt, 1200)}" alt="" onload="this.classList.add('in')" onerror="this.remove()">` : ''}</div>
      ${backPill('#/music/artists', 'All artists')}
      <div class="arhero-in"><div class="inlib"><span>${MI.check}</span>In your library</div><h1 class="disp arname">${esc(ar.name)}</h1>
      <div class="meta">${plays ? plural(plays, 'play') + ' · ' : ''}${plural(albums.length, 'album')} · ${plural(songCount, 'song')}</div></div></div>
    <div class="arbar"><button type="button" class="arplay" id="arPlay" aria-label="Play ${esc(ar.name)}" data-playctx="artist:${esc(ar.id)}">${IC.play}</button>
      <button type="button" class="gb lg" id="arShuf" title="Shuffle" aria-label="Shuffle">${IC.shuffle}</button>
      <button type="button" class="btn secondary sm${ar.starred ? ' on' : ''}" id="arFav">${ar.starred ? IC.heartOn : IC.heart}<span>${ar.starred ? 'In Favorites' : 'Favorite'}</span></button>
      <button type="button" class="gb lg" id="arMore" aria-label="More">${IC.more}</button>
      <a class="favcard" id="arFavSongs" hidden></a></div>
    <section class="msec"><h2>Popular</h2><div class="stable" id="arTop" style="min-height:280px"><div class="t2">…</div></div><button type="button" class="link showmore" id="arTopMore" hidden>Show more</button></section>
    ${row('Albums', albums.map((a) => albumCard(a, [a.year, plural(a.songCount, 'song')].filter(Boolean).join(' · '))).join(''))}
    <div id="arBio"></div><div id="arSimilar"></div>`;
  wireCards(main);
  const from = { type: 'artist', id: ar.id, name: ar.name };
  let allSongs = null;
  const getAll = async () => allSongs || (allSongs = (await Promise.all(albums.map((a) => nd('getAlbum', { id: a.id }).then((x) => x.album.song || []).catch(() => [])))).flat());
  let top = [];
  main.querySelector('#arPlay').onclick = async (e) => {
    const b = e.currentTarget; b.classList.remove('tap'); void b.offsetWidth; b.classList.add('tap');
    const list = top.length ? top : await getAll(); playSongs(list, 0, { from, shuffle: false });
  };
  main.querySelector('#arShuf').onclick = async () => playSongs(await getAll(), 0, { from, shuffle: true });
  main.querySelector('#arMore').onclick = async (e) => { const t = e.currentTarget; listMenu(await getAll(), t); };
  main.querySelector('#arFav').onclick = async (e) => {
    const b = e.currentTarget; const on = !ar.starred;
    try { await nd(on ? 'star' : 'unstar', { artistId: ar.id }); ar.starred = on ? 'y' : undefined; b.classList.toggle('on', on); b.innerHTML = `${on ? IC.heartOn : IC.heart}<span>${on ? 'In Favorites' : 'Favorite'}</span>`; toast(on ? 'Artist added to Favorites.' : 'Artist removed from Favorites.'); }
    catch (err) { toast(String(err), true); }
  };
  ready();
  // Popular songs.
  const topBox = main.querySelector('#arTop'); let shown = 5, topWired = false;
  const drawTop = () => { topBox.style.minHeight = ''; topBox.innerHTML = songTable(top.slice(0, shown), { cols: ['cover', 'plays', 'noartist', 'subalbum'] }).replace(/<div class="srow shead">[\s\S]*?<\/div>/, ''); const m = main.querySelector('#arTopMore'); m.hidden = top.length <= 5; m.textContent = shown > 5 ? 'Show less' : 'Show more'; syncRows(); };
  main.querySelector('#arTopMore').onclick = () => { shown = shown > 5 ? 5 : 10; drawTop(); };
  const noTop = () => { topBox.style.minHeight = ''; topBox.innerHTML = ''; };
  ndPart(...PARTS[0], v, had[0], async (t) => {
    let list = (t.topSongs?.song || []).filter((s) => s.artistId === ar.id || s.artist === ar.name);
    if (!list.length) { try { const all = await getAll(); list = all.slice().sort((a, b) => (b.playCount || 0) - (a.playCount || 0)).slice(0, 10); } catch { return noTop(); } }
    if (!alive()) return;
    top = list;
    if (!topWired) { topWired = true; wireSongs(topBox, () => top, from); }
    drawTop();
  }, noTop);
  // Favorite songs by this artist.
  ndPart(...PARTS[1], v, had[1], (st) => {
    const favs = (st.starred2?.song || []).filter((s) => s.artistId === ar.id);
    const c = main.querySelector('#arFavSongs'); if (!alive()) return;
    if (!favs.length) { c.hidden = true; return; }
    c.hidden = false;
    c.innerHTML = `${coverHtml(ar.coverArt, '', 100, 'round')}<span class="favdot">${IC.heartOn}</span><div><div class="t1">Favorite songs</div><div class="t2">${plural(favs.length, 'favorite song')}</div></div>`;
    c.onclick = (e) => { e.preventDefault(); playSongs(favs, 0, { from: { type: 'artistfav', id: ar.id, name: `${ar.name}: Favorite songs` }, shuffle: false }); };
    if (v.params.get('fav') && !c.classList.contains('pulse')) { c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('pulse'); }
  });
  // Bio + similar artists in your library.
  ndPart(...PARTS[2], v, had[2], (info) => {
    const i = info.artistInfo2 || {}; if (!alive()) return;
    const bio = (i.biography || '').replace(/<a [^>]*>.*?<\/a>\.?/g, '').trim();
    main.querySelector('#arBio').innerHTML = bio ? `<section class="msec"><h2>About</h2><p class="bio">${esc(bio)}</p></section>` : '';
    const sim = (i.similarArtist || []).filter((s) => s.id && s.id !== id && (!ar || s.name !== ar.name));
    const simBox = main.querySelector('#arSimilar');
    simBox.innerHTML = sim.length ? row('Fans also like', sim.map(artistCard).join('')) : '';
  });
}

// ---------- Songs ----------
// Every song, kept for a few minutes (Songs tab and Stats share it). Pages of 500 are
// asked for four at a time instead of one after another.
const songPage = (off) => q({ query: '', songCount: 500, songOffset: off, albumCount: 0, artistCount: 0 });
let songsCache = null, lastSongs = null;
export function allSongs() {
  if (songsCache && Date.now() - songsCache.t < 5 * 60000) return songsCache.p;
  const page = (off) => nd('search3', songPage(off)).then((r) => r.searchResult3?.song || []);
  const p = (async () => {
    const out = await page(0);
    if (out.length < 500) return out;
    for (let off = 500; off < 200000; off += 2000) {
      const parts = await Promise.all([0, 500, 1000, 1500].map((d) => page(off + d)));
      parts.forEach((x) => out.push(...x));
      if (parts.some((x) => x.length < 500)) break;
    }
    return out;
  })();
  songsCache = { t: Date.now(), p };
  p.then((x) => { lastSongs = x; }, () => { if (songsCache?.p === p) songsCache = null; });
  return p;
}
// The list as it was last time, read from the copies saved on this computer (no trip to
// the server), so the Songs tab opens straight away and catches up in the background.
async function savedSongs() {
  const out = [];
  const page = (off) => api.ndCached('search3', songPage(off)).then((r) => r?.searchResult3?.song || null).catch(() => null);
  for (let off = 0; off < 200000; off += 2000) {
    const parts = await Promise.all([0, 500, 1000, 1500].map((d) => page(off + d)));
    for (const x of parts) { if (!x) return out; out.push(...x); if (x.length < 500) return out; }
  }
  return out;
}
const songSig = (s) => `${s.id}|${s.title}|${s.album}|${s.artist}|${s.created}|${s.duration}|${s.coverArt}|${s.starred ? 1 : 0}`;
const sameSongs = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (songSig(a[i]) !== songSig(b[i])) return false; return true; };
async function songsPage(v) {
  const { main, alive } = v;
  // This session's list if there is one, else last time's saved copy, else wait for the server.
  let songs = lastSongs;
  if (!songs) { main.innerHTML = loadingHtml('Loading your songs…'); songs = await savedSongs(); if (!alive()) return; }
  const fresh = allSongs();
  if (!songs.length) { songs = await fresh; if (!alive()) return; }
  let sort = localStorage.getItem('msongsort') || 'title', dir = localStorage.getItem('msongdir') === 'desc' ? -1 : 1, filter = '';
  let view = songs, hay = null;
  main.innerHTML = `
    <div class="mpage-h songs-h"><button type="button" class="arplay sm" id="sgPlay" aria-label="Play all" data-playctx="songs:all">${IC.play}</button><button type="button" class="gb sq" id="sgShuf" title="Shuffle" aria-label="Shuffle">${IC.shuffle}</button>
      <div><h1 class="disp">Songs</h1><div class="t2 cnt" id="sgCnt"></div></div>
      <label class="msearch">${MI.search}<input type="search" id="sgFind" placeholder="Search songs" spellcheck="false"></label></div>
    <div class="stable songs" id="sgTable" data-nohold><div class="srow shead sticky"></div><div class="vwin"><div class="vrows"></div></div></div><nav class="rail" id="sgRail" hidden></nav>`;
  const table = main.querySelector('#sgTable'); const rail = main.querySelector('#sgRail');
  const win = table.querySelector('.vwin'), rowsEl = win.firstElementChild;
  const count = () => { main.querySelector('#sgCnt').textContent = `${plural(songs.length, 'song')} · ${totalTime(songs.reduce((n, s) => n + (s.duration || 0), 0))}`; };
  const from = { type: 'songs', id: 'all', name: 'Songs' };
  const keyOf = { title: (s) => (s.title || '').toLowerCase(), album: (s) => (s.album || '').toLowerCase(), added: (s) => s.created || '', time: (s) => s.duration || 0 };
  const letter = (s) => { const c = (s.title || '').trim()[0]?.toUpperCase() || '#'; return /[A-Z]/.test(c) ? c : '#'; };
  const COLS = { cols: ['cover', 'album', 'added'] };

  // Only the rows on screen (plus a screen or so either side) are drawn, so the list opens,
  // scrolls and sorts the same however many songs there are. `tops` is where each row sits;
  // a letter heading rides along with the first row of its letter.
  const BUF = 900, EDGE = 250;
  let byLetter = false, rowH = 56, headH = 42, tops = null, firsts = null, total = 0, ra = 0, rb = 0, selId = null;
  const headTop = new Map();
  // Sizes and positions as laid out, whatever entrance animation is moving or scaling the
  // page at that moment (the tab-switch entrance scales it a touch).
  const heightOf = (el) => { const r = el.getBoundingClientRect(); return r.width && el.offsetWidth ? r.height * el.offsetWidth / r.width : r.height; };
  const pageTop = (el) => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };
  const measure = () => {
    rowsEl.innerHTML = '<div class="lsec">A</div>' + (view[0] ? songRow(view[0], 0, COLS) : '');
    headH = heightOf(rowsEl.firstElementChild) || headH;
    rowH = (rowsEl.children[1] && heightOf(rowsEl.children[1])) || rowH;
    rowsEl.innerHTML = ''; ra = rb = 0;
  };
  const layout = () => {
    const n = view.length; headTop.clear();
    if (!byLetter) { tops = firsts = null; total = n * rowH; }
    else {
      tops = new Float64Array(n + 1); firsts = new Uint8Array(n);
      let y = 0, last = null;
      for (let i = 0; i < n; i++) { const L = letter(view[i]); tops[i] = y; if (L !== last) { last = L; firsts[i] = 1; headTop.set(L, y); y += headH; } y += rowH; }
      tops[n] = total = y;
    }
    win.style.height = view.length ? total + 'px' : '';
  };
  const topOf = (i) => (tops ? tops[i] : i * rowH);
  const indexAt = (y) => {
    const n = view.length; if (y <= 0 || !n) return 0;
    if (!tops) return Math.min(n - 1, Math.floor(y / rowH));
    let lo = 0, hi = n - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tops[mid] <= y) lo = mid; else hi = mid - 1; }
    return lo;
  };
  const html = (a, b) => { let h = ''; for (let i = a; i < b; i++) { if (firsts?.[i]) { const L = letter(view[i]); h += `<div class="lsec" id="L-${L === '#' ? 'num' : L}" data-li="${i}">${L}</div>`; } h += songRow(view[i], i, COLS); } return h; };
  const at = (el) => +(el.dataset.i ?? el.dataset.li);
  const render = (force) => {
    const n = view.length; if (!n) return;
    const y0 = window.scrollY - pageTop(win), y1 = y0 + innerHeight;
    if (!force && rb > ra && indexAt(y0 - EDGE) >= ra && indexAt(y1 + EDGE) < rb) return;
    const a = indexAt(y0 - BUF), b = Math.min(n, indexAt(y1 + BUF) + 1);
    if (force || a >= rb || b <= ra) rowsEl.innerHTML = html(a, b);
    else {
      // Scrolling: rows that are staying keep their place (and their loaded covers); only the ends change.
      while (rowsEl.firstElementChild && at(rowsEl.firstElementChild) < a) rowsEl.firstElementChild.remove();
      while (rowsEl.lastElementChild && at(rowsEl.lastElementChild) >= b) rowsEl.lastElementChild.remove();
      if (a < ra) rowsEl.insertAdjacentHTML('afterbegin', html(a, ra));
      if (b > rb) rowsEl.insertAdjacentHTML('beforeend', html(rb, b));
    }
    rowsEl.style.top = topOf(a) + 'px'; ra = a; rb = b;
    if (selId) rowsEl.querySelector(`.srow[data-id="${CSS.escape(selId)}"]`)?.classList.add('sel');
  };
  const draw = () => {
    const f = filter.trim().toLowerCase();
    if (f && !hay) hay = songs.map((s) => `${s.title} ${s.artist} ${s.album}`.toLowerCase());
    const list = f ? songs.filter((_, i) => hay[i].includes(f)) : songs;
    // Sort on keys worked out once, not on every comparison.
    const ks = list.map(keyOf[sort]), order = list.map((_, i) => i);
    order.sort((i, j) => (ks[i] > ks[j] ? dir : ks[i] < ks[j] ? -dir : i - j));
    view = order.map((i) => list[i]);
    const arrow = (k) => (sort === k ? `<i class="sarrow${dir < 0 ? ' down' : ''}">▴</i>` : '');
    table.firstElementChild.innerHTML = `<span class="c-n"></span><button type="button" class="c-t" data-sort="title">Title${arrow('title')}</button><button type="button" class="c-a" data-sort="album">Album${arrow('album')}</button><button type="button" class="c-d" data-sort="added">Date added${arrow('added')}</button><span class="c-f"></span><button type="button" class="c-l" data-sort="time">${MI.clock}${arrow('time')}</button><span class="c-m"></span>`;
    byLetter = sort === 'title' && !f;
    rail.hidden = !byLetter;
    table.classList.toggle('lettered', byLetter);
    if (byLetter) { const have = new Set(view.map(letter)); rail.innerHTML = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((L) => `<button type="button" class="${have.has(L) ? '' : 'off'}" data-L="${L}">${L}</button>`).join(''); }
    measure(); layout();
    if (view.length) render(true); else { rowsEl.style.top = '0px'; rowsEl.innerHTML = '<div class="empty">No songs match.</div>'; }
  };
  table.addEventListener('click', (e) => {
    const r = e.target.closest('.srow[data-i]'); if (r && !e.target.closest('a')) selId = r.dataset.id;
    const h = e.target.closest('[data-sort]'); if (!h) return;
    const k = h.dataset.sort; if (sort === k) dir = -dir; else { sort = k; dir = k === 'added' ? -1 : 1; }
    localStorage.setItem('msongsort', sort); localStorage.setItem('msongdir', dir < 0 ? 'desc' : 'asc'); draw();
  });
  rail.addEventListener('click', (e) => { const b = e.target.closest('[data-L]'); const L = b?.getAttribute('data-L'); if (!b || b.classList.contains('off') || !headTop.has(L)) return; window.scrollTo({ top: pageTop(win) + headTop.get(L) - 130, behavior: 'smooth' }); });
  wireSongs(table, () => view, from);
  main.querySelector('#sgPlay').onclick = () => playSongs(view, 0, { from, shuffle: false });
  main.querySelector('#sgShuf').onclick = () => playSongs(view, 0, { from, shuffle: true });
  let ft; main.querySelector('#sgFind').addEventListener('input', (e) => { clearTimeout(ft); ft = setTimeout(() => { filter = e.target.value; draw(); }, 150); });
  const onScroll = () => render(false);
  const onResize = () => { if (!view.length) return; measure(); layout(); render(true); };
  window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onResize);
  v.ctx.onLeave(() => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onResize); });
  count(); draw(); ready();
  // Fresh from the server: swap it in only if something actually changed.
  fresh.then((f) => { if (!alive() || f === songs || sameSongs(f, songs)) return; songs = f; hay = null; count(); draw(); }).catch(() => {});
}

// ---------- Up next panel (right side) ----------
let panelOpen = false;
function wirePanel(root) {
  const p = root.querySelector('#mpanel'); if (!p || p.dataset.wired) { drawPanel(); return; }
  p.dataset.wired = 1;
  p.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) return togglePanel(false);
    if (e.target.closest('[data-clear]')) return clearUpNext();
    const rm = e.target.closest('[data-rm]'); if (rm) return removeAt(+rm.dataset.rm);
    const it = e.target.closest('[data-qi]'); if (it && !e.target.closest('.qgrip')) playAt(+it.dataset.qi);
  });
  // Drag to reorder.
  let dragFrom = null;
  p.addEventListener('dragstart', (e) => { const it = e.target.closest('[data-qi]'); if (!it) return; dragFrom = +it.dataset.qi; it.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
  p.addEventListener('dragend', () => { dragFrom = null; p.querySelectorAll('.dragging,.over').forEach((x) => x.classList.remove('dragging', 'over')); });
  p.addEventListener('dragover', (e) => { const it = e.target.closest('[data-qi]'); if (dragFrom == null || !it) return; e.preventDefault(); p.querySelectorAll('.over').forEach((x) => x.classList.remove('over')); it.classList.add('over'); });
  p.addEventListener('drop', (e) => { const it = e.target.closest('[data-qi]'); if (dragFrom == null || !it) return; e.preventDefault(); moveInQueue(dragFrom, +it.dataset.qi); });
  drawPanel();
}
function togglePanel(on = !panelOpen) {
  panelOpen = on;
  document.querySelector('.mshell')?.classList.toggle('panel-open', on);
  const p = document.getElementById('mpanel'); if (p) p.hidden = !on;
  document.getElementById('mbQueue')?.classList.toggle('on', on);
  drawPanel();
}
window.addEventListener('music:panel', () => {
  if (!location.hash.startsWith('#/music')) { panelOpen = true; location.hash = '#/music/home'; return; }
  togglePanel();
});
function drawPanel() {
  const p = document.getElementById('mpanel'); if (!p) return;
  p.hidden = !panelOpen; document.querySelector('.mshell')?.classList.toggle('panel-open', panelOpen);
  document.getElementById('mbQueue')?.classList.toggle('on', panelOpen);
  if (!panelOpen) return;
  const cur = current();
  const up = music.queue.slice(music.idx + 1, music.idx + 101);
  p.innerHTML = `<div class="mp-h"><h3>Up next</h3><button type="button" class="gb" data-close="1" aria-label="Close">${MI.close}</button></div>
    ${cur ? `<div class="mp-now">${coverHtml(cur.coverArt, '', 120)}<div><div class="kicker">NOW PLAYING</div><div class="t1">${esc(cur.title)}</div><div class="t2">${esc(cur.artist || '')} · ${esc(cur.album || '')}</div></div>${music.playing ? MI.eq : ''}</div>` : '<div class="t2 mp-empty">Nothing playing yet. Pick a song and it shows up here.</div>'}
    ${up.length ? `<div class="mp-sub"><span>NEXT${music.from?.name ? ' FROM ' + esc(music.from.name.toUpperCase()) : ''}</span><button type="button" class="link" data-clear="1">Clear</button></div>
    <div class="mp-list">${up.map((s, k) => { const i = music.idx + 1 + k; return `<div class="qi" draggable="true" data-qi="${i}"><span class="qgrip">${MI.grip}</span>${coverHtml(s.coverArt, '', 100, 'sm')}<div class="qt"><div class="t1">${esc(s.title)}</div><div class="t2">${esc(s.artist || '')}</div></div><span class="t2 qd">${fmt(s.duration)}</span><button type="button" class="gb qrm" data-rm="${i}" aria-label="Remove">${MI.close}</button></div>`; }).join('')}</div>` : cur ? '<div class="t2 mp-empty">That\'s the end of the queue.</div>' : ''}`;
}
onMusic(() => panelOpen && drawPanel());
