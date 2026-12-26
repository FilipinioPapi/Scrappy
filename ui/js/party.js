// Watch parties: Scrappy joins the same parties as the Watch Party website (watch.jjsnas.xyz).
// The site keeps the shared "where are we"; this page keeps your own player (mpv, playing from your
// own Emby account) matched to it, draws the room like the website's room page, and sends what you press.
import { api, listen, img } from './api.js';
import { esc, toast, epCode, runtime, seriesTarget } from './components.js';
import { party as P } from './player.js';

const { invoke } = window.__TAURI__.core;
const wp = (method, path, body) => invoke('wp_api', { method, path, body: body ?? null });

// ---------- icons (thin line icons, like the rest of Scrappy) ----------
const SV = (d, s = 20, extra = '') => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const I = {
  people: SV('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.2c2.4-.2 4.2 1.4 4.6 4.3"/>', 21),
  back: SV('<path d="M15 5l-7 7 7 7"/>', 18),
  lock: SV('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 14),
  unlock: SV('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>', 14),
  play: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  pauseSm: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  playSm: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  back10: SV('<path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4"/><text x="12" y="15.5" font-size="7.5" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none" font-family="Inter">10</text>', 22),
  fwd30: SV('<path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4"/><text x="12" y="15.5" font-size="7.5" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none" font-family="Inter">30</text>', 22),
  vol: SV('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  muted: SV('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  reload: SV('<path d="M4.8 10.6a7.4 7.4 0 0 1 13.4-3.7M18.7 3.2v4h-4M19.2 13.4a7.4 7.4 0 0 1-13.4 3.7M5.3 20.8v-4h4"/>'),
  theater: SV('<rect x="3" y="6.5" width="18" height="11" rx="2"/>'),
  fs: SV('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  fsExit: SV('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'),
  cog: SV('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', 16),
  crown: SV('<path d="M3 8l4.5 3.5L12 5l4.5 6.5L21 8l-2 10H5z"/>', 16),
  crownFill: '<svg viewBox="0 0 24 24" width="15" height="15" fill="#F2C14E" role="img" aria-label="Host"><path d="M3 8l4.5 3.5L12 5l4.5 6.5L21 8l-2 10H5z"/></svg>',
  keys: SV('<rect x="3" y="6.5" width="18" height="11" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>', 18),
  voice: SV('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/>', 16),
  smile: SV('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1.8 2 5.2 2 7 0M9 9.5h.01M15 9.5h.01"/>', 18),
  send: SV('<path d="M5 12h14M13 6l6 6-6 6"/>', 17),
  pen: SV('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 16),
  search: SV('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>', 18),
  close: SV('<path d="M6 6l12 12M18 6L6 18"/>', 14),
  chev: SV('<path d="M6 9l6 6 6-6"/>', 14),
  skip: SV('<path d="M5 6l7 6-7 6M13 6l7 6-7 6"/>', 16),
};

// ---------- your Discord login for the watch party site ----------
let sess = null;
async function session(fresh = false) {
  if (!sess || fresh) { try { sess = await invoke('wp_session'); } catch { sess = { signedIn: false }; } }
  return sess;
}
const signedOut = (e) => String(e) === 'signin';

// ---------- the top bar button (where Requests used to be) ----------
let topBtn = null, liveTimer = 0;
export async function mountParty() {
  if (topBtn) return;
  const actions = document.querySelector('#topbar .actions'); if (!actions) return;
  topBtn = document.createElement('a');
  topBtn.className = 'icon-btn wp-btn';
  topBtn.href = '#/party';
  topBtn.title = 'Watch party';
  topBtn.setAttribute('aria-label', 'Watch party');
  topBtn.innerHTML = `${I.people}<span class="wp-dot" hidden></span>`;
  actions.prepend(topBtn);
  const lit = () => topBtn.classList.toggle('on', (location.hash || '').startsWith('#/party'));
  window.addEventListener('hashchange', lit); lit();
  refreshLiveDot();
  liveTimer = setInterval(refreshLiveDot, 60 * 1000);
}
// A small red dot while a party is on right now.
async function refreshLiveDot() {
  if (!topBtn) return;
  const s = await session();
  let live = false;
  if (s.signedIn) { try { live = ((await wp('GET', '/api/app/parties')).live || []).length > 0; } catch {} }
  topBtn.querySelector('.wp-dot').hidden = !live;
}

// ---------- "Open in Scrappy" links from Discord ----------
async function takeLink() {
  let token = null;
  try { token = await invoke('wp_take_link'); } catch {}
  if (!token) return;
  const s = await session(true);
  if (!s.signedIn) { pendingToken = token; location.hash = '#/party'; toast('Log in with Discord to join the watch party.'); return; }
  redeem(token);
}
let pendingToken = null;
async function redeem(token) {
  try {
    const r = await wp('POST', '/api/app/redeem', { token });
    location.hash = `#/party/${r.party}`;
  } catch (e) {
    if (signedOut(e)) { pendingToken = token; location.hash = '#/party'; return; }
    toast(String(e), true, 8000);
  }
}
listen('wp-link', () => takeLink());
setTimeout(takeLink, 800);

// ---------- helpers ----------
const fmt = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};
const clock12 = (t) => new Date(t * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const posterOf = (it, w = 300) => (it.Type === 'Episode'
  ? img(it.SeriesId, 'Primary', it.SeriesPrimaryImageTag, w)
  : img(it.Id, 'Primary', it.ImageTags?.Primary, w));
const nameOf = (it) => (it.Type === 'Episode' ? `${it.SeriesName || ''} ${epCode(it).replace(':', ' ')}`.trim() : it.Name);
const sw = (id, checked) => `<span class="set-sw"><input type="checkbox" id="${id}"${checked ? ' checked' : ''}><i></i></span>`;

// =====================================================================
// The Watch party screen: Start a party / Join a party / Have a code?
// =====================================================================
export async function partyPage(view, ctx, id) {
  if (id) return roomPage(view, ctx, id);
  const s = await session(true);
  if (!ctx.alive()) return;
  if (!s.signedIn) return signInPage(view, ctx);
  if (pendingToken) { const t = pendingToken; pendingToken = null; redeem(t); }

  view.innerHTML = `<div class="wp-hub">
    <div class="wp-hub-head">
      <h1 class="wp-word">WATCH PARTY</h1>
      <div class="wp-who">Signed in as ${esc(s.user?.name || 'you')} (Discord) · <button type="button" class="wp-link" data-act="logout">Log out</button></div>
    </div>
    <div class="wp-hub-grid">
      <section class="wp-card wp-start">
        <h2>Start a party</h2>
        <label class="wp-search">${I.search}<input type="search" placeholder="Pick a movie or show…" spellcheck="false" autocomplete="off" aria-label="Pick a movie or show"></label>
        <div class="wp-results" hidden></div>
        <div class="wp-sub">Or from Continue watching</div>
        <div class="wp-posters"><div class="wp-empty">Loading…</div></div>
        <div class="wp-start-row"><button type="button" class="btn wp-go" disabled>Pick something to watch</button></div>
      </section>
      <div class="wp-col">
        <section class="wp-card wp-join">
          <h2>Join a party</h2>
          <div class="wp-list"><div class="wp-empty">Loading…</div></div>
          <div class="wp-note">Every live party shows here, whether it was started in Discord, on the website or in Scrappy.</div>
        </section>
        <section class="wp-card wp-code">
          <label for="wpcode">Have a code?</label>
          <form class="wp-code-row"><input id="wpcode" placeholder="K7Q4" maxlength="12" autocomplete="off" spellcheck="false"><button type="submit" class="btn secondary">Join</button></form>
        </section>
      </div>
    </div>
  </div>`;
  window.dispatchEvent(new Event('scrappy:ready'));
  const $ = (q) => view.querySelector(q);
  let picked = null;

  const pick = (it) => {
    picked = it;
    view.querySelectorAll('.wp-poster').forEach((p) => p.classList.toggle('on', p.dataset.id === it?.Id));
    const go = $('.wp-go');
    go.disabled = !it;
    go.textContent = it ? `Start party with ${nameOf(it)}` : 'Pick something to watch';
  };
  const posterHtml = (it) => {
    const src = posterOf(it);
    return `<button type="button" class="wp-poster" data-id="${esc(it.Id)}"><span class="art">${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ''}</span><span class="t">${esc(nameOf(it))}</span></button>`;
  };
  const items = new Map();

  // Continue watching
  api.get('/Users/{userId}/Items/Resume?Limit=5&Recursive=true&MediaTypes=Video&IncludeItemTypes=Movie,Episode&Fields=PrimaryImageAspectRatio').then((d) => {
    if (!ctx.alive()) return;
    const list = (d?.Items || []).filter((x) => x.Type === 'Movie' || x.Type === 'Episode').slice(0, 5);
    list.forEach((x) => items.set(x.Id, x));
    $('.wp-posters').innerHTML = list.length ? list.map(posterHtml).join('') : '<div class="wp-empty">Nothing part-watched right now. Search for something above.</div>';
  }).catch(() => { if (ctx.alive()) $('.wp-posters').innerHTML = '<div class="wp-empty">Couldn\'t load Continue watching.</div>'; });
  $('.wp-posters').addEventListener('click', (e) => { const b = e.target.closest('.wp-poster'); if (b) pick(items.get(b.dataset.id)); });

  // Search: movies and shows (a show starts at the episode you're up to).
  let qTimer = 0, qRun = 0;
  const results = $('.wp-results');
  $('.wp-search input').addEventListener('input', (e) => {
    clearTimeout(qTimer);
    const q = e.target.value.trim();
    if (q.length < 2) { results.hidden = true; return; }
    qTimer = setTimeout(async () => {
      const run = ++qRun;
      try {
        const d = await api.get(`/Users/{userId}/Items?SearchTerm=${encodeURIComponent(q)}&IncludeItemTypes=Movie,Series&Recursive=true&Limit=8&Fields=PrimaryImageAspectRatio,ProductionYear`);
        if (run !== qRun || !ctx.alive()) return;
        const list = d?.Items || [];
        list.forEach((x) => items.set(x.Id, x));
        results.innerHTML = list.length ? list.map((x) => {
          const src = img(x.Id, 'Primary', x.ImageTags?.Primary, 120);
          return `<button type="button" class="wp-res" data-id="${esc(x.Id)}"><span class="art">${src ? `<img src="${esc(src)}" alt="">` : ''}</span><span><b>${esc(x.Name)}</b><small>${x.Type === 'Series' ? 'Show' : 'Movie'}${x.ProductionYear ? ' · ' + x.ProductionYear : ''}</small></span></button>`;
        }).join('') : '<div class="wp-empty">Nothing matches that.</div>';
        results.hidden = false;
      } catch {}
    }, 250);
  });
  results.addEventListener('click', async (e) => {
    const b = e.target.closest('.wp-res'); if (!b) return;
    let it = items.get(b.dataset.id);
    results.hidden = true;
    $('.wp-search input').value = it.Name;
    if (it.Type === 'Series') {
      const t = await seriesTarget(it.Id, true).catch(() => null);
      if (!t?.ep) { toast('That show has no episodes to play yet.', true); return; }
      it = { ...t.ep, SeriesPrimaryImageTag: t.ep.SeriesPrimaryImageTag || it.ImageTags?.Primary, SeriesId: t.ep.SeriesId || it.Id, SeriesName: t.ep.SeriesName || it.Name };
      items.set(it.Id, it);
    }
    pick(it);
  });
  $('.wp-go').addEventListener('click', () => { if (picked) startBox(picked); });

  // Join a party: everything live (and coming up) in your Discord servers.
  const drawList = async () => {
    let d;
    try { d = await wp('GET', '/api/app/parties'); } catch (e) {
      if (signedOut(e)) { ctx.refreshSession?.(); return partyPage(view, ctx); }
      if (ctx.alive()) $('.wp-list').innerHTML = `<div class="wp-empty">${esc(e)}</div>`;
      return;
    }
    if (!ctx.alive()) return;
    const row = (p, live) => {
      const src = p.item ? img(p.item, 'Thumb', 'x', 200) : '';
      const who = `${esc(p.host)} · started in ${p.from === 'scrappy' ? 'Scrappy' : 'Discord'}`;
      const n = (p.watching || []).length;
      const when = live ? `${n} watching` : `starts ${clock12(p.starts_at)}`;
      return `<div class="wp-party">
        <div class="wp-thumb">${src ? `<img src="${esc(src)}" alt="" onerror="this.remove()">` : ''}${live ? '<span class="wp-live">LIVE</span>' : ''}</div>
        <div class="wp-pinfo"><b>${esc(p.label || p.title)}</b><span>${who} · ${when}</span></div>
        ${live ? `<button type="button" class="btn" data-join="${p.id}">Join</button>` : `<span class="wp-soon">Starts ${esc(clock12(p.starts_at))}</span>`}
      </div>`;
    };
    const html = (d.live || []).map((p) => row(p, true)).join('') + (d.upcoming || []).map((p) => row(p, false)).join('');
    $('.wp-list').innerHTML = html || '<div class="wp-empty">No parties on right now. Start one!</div>';
    if (topBtn) topBtn.querySelector('.wp-dot').hidden = !(d.live || []).length;
  };
  drawList();
  const listTimer = setInterval(drawList, 20000);
  ctx.onLeave(() => clearInterval(listTimer));
  $('.wp-list').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-join]'); if (!b) return;
    b.disabled = true;
    try { const r = await wp('POST', '/api/app/join', { party: Number(b.dataset.join) }); location.hash = `#/party/${r.party}`; }
    catch (err) { toast(String(err), true); b.disabled = false; drawList(); }
  });

  $('.wp-code-row').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = $('#wpcode').value.trim();
    if (!code) return;
    try {
      const r = await wp('POST', '/api/code', { code });
      const pid = String(r.url || '').match(/\/party\/(\d+)/)?.[1];
      if (pid) location.hash = `#/party/${pid}`;
    } catch (err) { toast(String(err), true); }
  });
  $('[data-act=logout]').addEventListener('click', async () => {
    await invoke('wp_logout').catch(() => {});
    await session(true);
    refreshLiveDot();
    partyPage(view, ctx);
  });
}

function signInPage(view, ctx) {
  view.innerHTML = `<div class="wp-hub wp-signin">
    <h1 class="wp-word">WATCH PARTY</h1>
    <section class="wp-card">
      <h2>Watch together</h2>
      <p>Everyone watches in Scrappy on their own screen, in sync, with chat and reactions. It uses the same parties as the Watch Party website and the Discord cards.</p>
      <p class="wp-note">Log in with Discord once and Scrappy remembers it. Your browser opens for the login; Scrappy never sees your Discord password.</p>
      <div class="wp-start-row"><button type="button" class="btn wp-login">Log in with Discord</button><button type="button" class="btn secondary wp-cancel" hidden>Cancel</button></div>
    </section>
  </div>`;
  window.dispatchEvent(new Event('scrappy:ready'));
  const go = view.querySelector('.wp-login'), cancel = view.querySelector('.wp-cancel');
  go.addEventListener('click', async () => {
    go.disabled = true; go.textContent = 'Finish logging in in your browser…'; cancel.hidden = false;
    try {
      await invoke('wp_login');
      await session(true);
      refreshLiveDot();
      if (ctx.alive()) partyPage(view, ctx);
    } catch (e) {
      if (String(e) !== 'cancelled') toast(String(e), true, 8000);
      go.disabled = false; go.textContent = 'Log in with Discord'; cancel.hidden = true;
    }
  });
  cancel.addEventListener('click', () => invoke('wp_login_cancel').catch(() => {}));
  ctx.onLeave(() => invoke('wp_login_cancel').catch(() => {}));
}

// The options box: which Discord channel gets the invite, and the room's first settings.
async function startBox(it) {
  document.querySelector('.wp-modal')?.remove();
  const box = document.createElement('div');
  box.className = 'wp-modal';
  const src = posterOf(it, 160);
  const kind = it.Type === 'Episode' ? `${it.SeriesName || 'Show'} · ${epCode(it).replace(':', ' ')}${it.Name ? ' · ' + it.Name : ''}` : `Movie${runtime(it.RunTimeTicks) ? ' · ' + runtime(it.RunTimeTicks) : ''}`;
  box.innerHTML = `<div class="wp-box" role="dialog" aria-label="Start a watch party">
    <div class="wp-box-head"><span class="wp-word sm">WATCH PARTY</span><button type="button" class="wp-x" aria-label="Close">${I.close}</button></div>
    <div class="wp-pickrow"><span class="art">${src ? `<img src="${esc(src)}" alt="">` : ''}</span><span><b>${esc(it.Type === 'Episode' ? it.SeriesName : it.Name)}</b><small>${esc(kind)}</small></span></div>
    <div class="wp-field"><label for="wpchan">Post the invite in</label><select id="wpchan" class="set-dd"><option>Loading…</option></select></div>
    <label class="wp-tog">Only I can pause and skip${sw('wplock', false)}</label>
    <label class="wp-tog">Reactions on${sw('wpreact', true)}</label>
    <button type="button" class="btn wp-startbtn" disabled>Start party</button>
    <div class="wp-note">Jaydenator posts the party card in Discord like it does today. You land in the party; it starts when you press Play and everyone has loaded.</div>
  </div>`;
  document.body.appendChild(box);
  const close = () => box.remove();
  box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.wp-x')) close(); });
  const esc2 = (e) => { if (e.key === 'Escape') { close(); window.removeEventListener('keydown', esc2); } };
  window.addEventListener('keydown', esc2);
  const sel = box.querySelector('#wpchan'), btn = box.querySelector('.wp-startbtn');
  let opts;
  try { opts = await wp('GET', '/api/app/start-options'); } catch (e) { sel.innerHTML = `<option>${esc(e)}</option>`; return; }
  if (opts.hosting) {
    sel.closest('.wp-field').innerHTML = '<div class="wp-note">You\'re already hosting a live watch party. Go back to it, or end it first.</div>';
    btn.disabled = false; btn.textContent = 'Go to my party';
    btn.onclick = () => { close(); location.hash = `#/party/${opts.hosting}`; };
    return;
  }
  if (!opts.guilds?.length) { sel.innerHTML = '<option>No Discord channels yet (the bot lists them every 10 minutes)</option>'; return; }
  sel.innerHTML = opts.guilds.map((g) => `<optgroup label="${esc(g.name)}">${g.channels.map((c) => `<option value="${esc(g.id)}|${esc(c.id)}"${c.id === g.default ? ' selected' : ''}>${esc(g.name)} · #${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
  if (!opts.spots_free) { btn.textContent = 'Two parties are already going'; return; }
  btn.disabled = false;
  btn.onclick = async () => {
    const [guild, channel] = sel.value.split('|');
    btn.disabled = true; btn.textContent = 'Starting…';
    try {
      const r = await wp('POST', '/api/app/start', { item: it.Id, guild, channel, lock: box.querySelector('#wplock').checked, reactions: box.querySelector('#wpreact').checked });
      close();
      location.hash = `#/party/${r.party}`;
    } catch (e) { toast(String(e), true, 8000); btn.disabled = false; btn.textContent = 'Start party'; }
  };
}

// =====================================================================
// The party room (looks like the website's room page)
// =====================================================================
let room = null;   // the open room, so leaving the page can close it

async function roomPage(view, ctx, pid) {
  const s = await session(true);
  if (!s.signedIn) return signInPage(view, ctx);
  view.innerHTML = '<div class="loading"><div class="spinner"></div>Joining the watch party…</div>';
  let boot;
  try { boot = await wp('GET', `/api/app/room/${pid}`); } catch (e) {
    if (!ctx.alive()) return;
    const msg = /pass/i.test(String(e)) ? 'You haven\'t joined this party yet. Join it from the Watch party screen, with its code, or from Discord.' : String(e);
    view.innerHTML = `<div class="empty">${esc(msg)}<br><br><a class="btn secondary" href="#/party">Back to Watch party</a></div>`;
    window.dispatchEvent(new Event('scrappy:ready'));
    return;
  }
  if (!ctx.alive()) return;
  room?.close();
  room = new Room(view, ctx, pid, boot, s);
  ctx.onLeave(() => { room?.close(); room = null; });
}

const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem('wp:' + k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('wp:' + k, JSON.stringify(v)); } catch {} },
};
const CUSTOM = /^<(a?):(\w{2,32}):(\d{5,25})>$/;
function emojiNode(e) {
  const c = CUSTOM.exec(e || '');
  if (!c) return document.createTextNode(e || '');
  const im = document.createElement('img');
  im.className = 'emo'; im.alt = `:${c[2]}:`; im.title = `:${c[2]}:`; im.loading = 'lazy';
  im.src = `https://cdn.discordapp.com/emojis/${c[3]}.${c[1] ? 'gif' : 'webp'}?size=48`;
  return im;
}
const emojiName = (e) => { const c = CUSTOM.exec(e || ''); return c ? `:${c[2]}:` : e; };

class Room {
  constructor(view, ctx, pid, boot, s) {
    this.view = view; this.ctx = ctx; this.pid = Number(pid); this.boot = boot; this.sid = s.sid;
    this.me = boot.me;   // the site sends ids as plain numbers; both sides round the same way
    this.state = null; this.offset = 0; this.bestRtt = 1e9; this.ended = false; this.retry = 0;
    this.reactions = []; this.serverEmojis = []; this.defaultReactions = []; this.serverName = '';
    this.episodes = []; this.solo = false; this.isHost = false;
    this.loadedId = ''; this.loading = false; this.loaded = false;
    this.mpv = { pos: null, paused: true, cache: false, seeking: false, cacheTime: 0, eof: false, duration: 0, speed: 1, vo: false, framed: false };
    this.lastReady = null; this.lastMove = Date.now(); this.lastTime = 0; this.lastRefresh = 0;
    this.seekStart = 0; this.seekCost = 1.5; this.ticking = false;
    this.theater = !!LS.get('theater', false); this.fs = false;
    this.hideReactions = !!LS.get('hideReactions', false);
    this.showAct = LS.get('showActivity', true) !== false;
    this.timers = []; this.unlisten = [];
    this.build();
    this.connect();
    this.timers.push(setInterval(() => this.ping(), 10000));
    this.timers.push(setInterval(() => this.tick(), 250));
    this.listenMpv();
  }

  $(q) { return this.view.querySelector(q); }

  // ---------- page ----------
  build() {
    const p = this.boot.party || {};
    this.view.innerHTML = `<div class="wp-room${this.theater ? ' theater' : ''}">
      <div class="wp-head">
        <button type="button" class="icon-btn wp-leave" title="Leave the party" aria-label="Leave party">${I.back}</button>
        <span class="wp-word">WATCH PARTY</span>
        <span class="wp-title">${esc(p.label || p.title || '')}</span>
        <span class="grow"></span>
        <span class="wp-chip wp-lockchip">${I.unlock}<span>Controls: everyone · host can lock</span></span>
        ${this.boot.code ? `<span class="wp-chip">Code <b>${esc(this.boot.code)}</b></span>` : ''}
      </div>
      <div class="wp-main">
        <section class="wp-stagecol">
          <div class="wp-stage">
            <div class="wp-toast" hidden></div>
            <div class="wp-solobanner" hidden><div><b>Paused just for you</b><br><span class="wp-solobehind">Everyone else is still watching</span></div><button type="button" class="btn wp-catch">${I.playSm}Catch up</button></div>
            <div class="wp-floaters"></div>
            <button type="button" class="btn secondary wp-skipintro" hidden>${I.skip}Skip intro</button>
            <div class="wp-ov wp-count" hidden><span class="wp-countnum">3</span><span class="wp-ovsub wp-countsub"></span></div>
            <div class="wp-ov wp-waiting" hidden><span class="wp-ovtitle">PRESS PLAY</span><span class="wp-ovsub wp-waitsub"></span></div>
            <div class="wp-ov wp-break" hidden><span class="wp-ovtitle">INTERMISSION</span><span class="wp-breaktime">5:00</span><span class="wp-ovsub wp-breaksub"></span>
              <div class="wp-hostonly wp-row"><button type="button" class="btn" data-act="resume">Resume now</button><button type="button" class="btn secondary" data-act="addtime">+5 min</button></div></div>
            <div class="wp-upnext" hidden><span class="wp-label wp-nextlabel">UP NEXT · DOUBLE FEATURE</span><b class="wp-nexttitle"></b>
              <span class="wp-nextwhen"><span class="wp-nextverb">Starts</span> in <b class="wp-nexttime">1:00</b></span>
              <div class="wp-bar"><i class="wp-nextbar"></i></div>
              <div class="wp-row"><button type="button" class="btn" data-act="next_now">Start now</button><button type="button" class="btn secondary" data-act="next_break">Break first</button></div></div>
            <div class="wp-ov wp-ended" hidden><span class="wp-ovtitle">THAT'S A WRAP</span><span class="wp-ovsub wp-endedsub">The watch party is over.</span><a class="btn" href="#/party">Back to Watch party</a></div>
            <div class="wp-ov wp-loading"><div class="spinner"></div><span class="wp-ovsub wp-loadsub">Loading…</span></div>
            <div class="wp-fsinfo"><b class="wp-fstitle"></b><span class="wp-fscount"></span></div>
          </div>
          <div class="wp-dock">
            <div class="wp-controls">
              <div class="wp-progress-row"><span class="wp-tnow">0:00</span><div class="wp-progress"><i class="wp-fill"></i></div><span class="wp-tend">0:00</span></div>
              <div class="wp-buttons">
                <button type="button" class="wp-b" data-c="back" title="Back 10 s for everyone (←)" aria-label="Back 10 seconds">${I.back10}</button>
                <button type="button" class="wp-play" title="Play / pause for everyone (Space)" aria-label="Play or pause for everyone">${I.play}</button>
                <button type="button" class="wp-b" data-c="fwd" title="Forward 30 s for everyone (→)" aria-label="Forward 30 seconds">${I.fwd30}</button>
                <button type="button" class="wp-b wp-pill wp-solo" title="Pause just me (P)">${I.pauseSm}<span class="wp-sololabel">Pause just me</span></button>
                <button type="button" class="wp-b wp-mute" title="Mute (M)" aria-label="Mute">${I.vol}</button>
                <input type="range" class="wp-vol" min="0" max="100" step="1" aria-label="Your volume">
                <span class="grow"></span>
                <button type="button" class="wp-b wp-cc" title="Subtitles (C)" aria-label="Subtitles">CC</button>
                <button type="button" class="wp-b" data-c="reload" title="Reload your player if it gets stuck (R)" aria-label="Reload my player">${I.reload}</button>
                <button type="button" class="wp-b wp-fsonly" data-c="settings" title="Your settings" aria-label="Your settings">${I.cog}</button>
                <button type="button" class="wp-b wp-fsonly wp-hostonly" data-c="host" title="Host menu" aria-label="Host menu">${I.crown}</button>
                <button type="button" class="wp-b wp-theaterbtn" data-c="theater" title="Theater mode (T)" aria-label="Theater mode">${I.theater}</button>
                <button type="button" class="wp-b wp-fsbtn" data-c="fs" title="Full screen (F)" aria-label="Full screen">${I.fs}</button>
              </div>
            </div>
            <div class="wp-reactbar"></div>
          </div>
        </section>
        <aside class="wp-side">
          <div class="wp-panel wp-people-panel"><div class="wp-ph">Watching <span class="wp-count-n"></span></div><ul class="wp-people"></ul></div>
          <div class="wp-sidebtns">
            <button type="button" class="btn secondary" data-c="settings">${I.cog}Settings</button>
            <button type="button" class="btn secondary wp-hostonly" data-c="host">${I.crown}Host menu</button>
            <button type="button" class="btn secondary wp-keysbtn" data-c="keys" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">${I.keys}</button>
          </div>
          <a class="btn wp-voice" hidden>${I.voice}<span>Join voice</span></a>
          <div class="wp-drawers">
            <div class="wp-panel wp-drawer wp-settings" hidden>
              <div class="wp-ph">Your settings <small>just you</small></div>
              <label class="wp-field">Audio<select class="set-dd" data-s="audio"></select></label>
              <label class="wp-field">Subtitles<select class="set-dd" data-s="sub"></select></label>
              <label class="wp-field">Subtitle size<select class="set-dd" data-s="size"><option value="0.8">Small</option><option value="1">Medium</option><option value="1.25">Large</option><option value="1.5">Extra large</option></select></label>
              <label class="wp-tog">Hide reactions for me${sw('wphide', this.hideReactions)}</label>
              <div class="wp-note">Remembered on this computer. The video plays from your own Emby account.</div>
            </div>
            <div class="wp-panel wp-drawer wp-hostmenu" hidden>
              <label class="wp-tog wp-line"><span><b>Lock controls</b><small>Only you can play, pause and skip</small></span>${sw('wplocktog', false)}</label>
              <label class="wp-tog wp-line"><span><b>Reactions</b><small>Floating emojis over the video</small></span>${sw('wpreacttog', true)}</label>
              <label class="wp-tog wp-line wp-showonly"><span><b>Autoplay next episode</b><small>Off = wait for someone to press Play now</small></span>${sw('wpautotog', true)}</label>
              <div class="wp-field wp-showonly"><span class="wp-label">EPISODE</span><div class="wp-row"><select class="set-dd wp-epsel"></select><button type="button" class="btn secondary sm wp-epbtn">Play</button></div></div>
              <div class="wp-row wp-breakrow"><span class="grow">Intermission</span><button type="button" class="btn secondary sm" data-break="5">5 min</button><button type="button" class="btn secondary sm" data-break="10">10</button><button type="button" class="btn secondary sm" data-break="15">15</button></div>
              <div class="wp-field wp-movieonly"><span class="wp-label">DOUBLE FEATURE</span><input class="wp-input wp-search2" placeholder="Search for a movie…" autocomplete="off" spellcheck="false"><div class="wp-results2"></div></div>
              <div class="wp-row"><span class="grow">Hand host</span><select class="set-dd wp-handsel"></select><button type="button" class="btn secondary sm wp-handbtn">Give</button></div>
              <button type="button" class="btn secondary wp-endbtn">End party for everyone</button>
            </div>
            <div class="wp-panel wp-drawer wp-keys" hidden>
              <div class="wp-ph">Keyboard shortcuts</div>
              <dl>
                <dt>Space</dt><dd>Pause or play for everyone</dd>
                <dt>← / →</dt><dd>Back 10 s / forward 30 s</dd>
                <dt>↑ / ↓</dt><dd>Your volume</dd>
                <dt>1 to 5</dt><dd>Send an emoji reaction</dd>
                <dt>T</dt><dd>Theater mode (bigger player)</dd>
                <dt>F</dt><dd>Full screen</dd>
                <dt>M</dt><dd>Mute (just you)</dd>
                <dt>P</dt><dd>Pause just you / catch up</dd>
                <dt>C</dt><dd>Subtitles on / off (just you)</dd>
                <dt>R</dt><dd>Reload your player if it gets stuck</dd>
                <dt>S</dt><dd>Skip intro (when it shows)</dd>
                <dt>?</dt><dd>Show this list</dd>
              </dl>
            </div>
          </div>
          <div class="wp-panel wp-chat">
            <div class="wp-chathead"><b>Chat</b><label class="wp-tog sm">Activity${sw('wpshowact', this.showAct)}</label></div>
            <div class="wp-feed"></div>
            <form class="wp-chatform">
              <button type="button" class="wp-b wp-chatemo" aria-label="Emoji">${I.smile}</button>
              <input class="wp-input wp-chatin" placeholder="Say something…" maxlength="300" autocomplete="off" aria-label="Message">
              <button type="submit" class="btn wp-sendbtn" aria-label="Send">${I.send}</button>
            </form>
          </div>
        </aside>
      </div>
      <div class="wp-picker" hidden></div>
    </div>`;
    window.dispatchEvent(new Event('scrappy:ready'));
    this.root = this.$('.wp-room');
    this.stage = this.$('.wp-stage');
    this.root.classList.toggle('no-act', !this.showAct);
    this.root.classList.toggle('no-react', this.hideReactions);
    // The video shows through a hole the size of the stage: mpv draws it there (see placeVideo).
    this.hole = document.createElement('div');
    this.hole.className = 'wp-hole';
    document.body.appendChild(this.hole);
    this.ro = new ResizeObserver(() => this.placeVideo());
    this.ro.observe(this.stage);
    this.onWin = () => this.placeVideo();
    window.addEventListener('resize', this.onWin);
    window.addEventListener('scroll', this.onWin, { passive: true });
    this.wire();
    this.drawVolume();
    this.applyTheater();
  }

  wire() {
    const r = this.root;
    this.$('.wp-leave').addEventListener('click', () => { location.hash = '#/party'; });
    r.addEventListener('click', (e) => {
      const c = e.target.closest('[data-c]')?.dataset.c;
      if (c === 'back') this.send({ t: 'skip', by: -10 });
      else if (c === 'fwd') this.send({ t: 'skip', by: 30 });
      else if (c === 'reload') this.refresh(false);
      else if (c === 'theater') this.toggleTheater();
      else if (c === 'fs') this.toggleFs();
      else if (c === 'settings' || c === 'host' || c === 'keys') this.drawer(c);
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act) this.send({ t: act });
      const br = e.target.closest('[data-break]')?.dataset.break;
      if (br) this.send({ t: 'intermission', min: Number(br) });
    });
    this.$('.wp-play').addEventListener('click', () => this.playPause());
    this.$('.wp-solo').addEventListener('click', () => this.setSolo(!this.solo));
    this.$('.wp-catch').addEventListener('click', () => this.setSolo(false));
    this.$('.wp-skipintro').addEventListener('click', () => this.send({ t: 'skip_intro' }));
    this.$('.wp-waiting').addEventListener('click', () => { if (this.state && !this.state.started && this.canControl()) this.send({ t: 'play' }); });
    this.$('.wp-progress').addEventListener('click', (e) => {
      if (!this.state || !this.canControl()) return;
      const b = e.currentTarget.getBoundingClientRect();
      this.send({ t: 'seek', to: ((e.clientX - b.left) / b.width) * (this.state.item.runtime || 0) });
    });
    this.$('.wp-mute').addEventListener('click', () => { P.toggleMute(); });
    this.$('.wp-vol').addEventListener('input', (e) => { P.setVolume(Number(e.target.value)); this.drawVolume(); });
    this.$('.wp-cc').addEventListener('click', () => { P.toggleSubs(); setTimeout(() => this.drawTracks(), 300); });
    // your settings
    this.$('[data-s=audio]').addEventListener('change', (e) => P.setAudio(e.target.value));
    this.$('[data-s=sub]').addEventListener('change', (e) => P.setSub(e.target.value));
    this.$('[data-s=size]').addEventListener('change', (e) => P.setSubScale(e.target.value));
    this.$('#wphide').addEventListener('change', (e) => { this.hideReactions = e.target.checked; LS.set('hideReactions', this.hideReactions); this.root.classList.toggle('no-react', this.hideReactions); });
    this.$('#wpshowact').addEventListener('change', (e) => { this.showAct = e.target.checked; LS.set('showActivity', this.showAct); this.root.classList.toggle('no-act', !this.showAct); });
    // host menu
    this.$('#wplocktog').addEventListener('change', (e) => this.send({ t: 'lock', on: e.target.checked }));
    this.$('#wpreacttog').addEventListener('change', (e) => this.send({ t: 'reactions', on: e.target.checked }));
    this.$('#wpautotog').addEventListener('change', (e) => this.send({ t: 'autoplay', on: e.target.checked }));
    this.$('.wp-epbtn').addEventListener('click', () => { const v = this.$('.wp-epsel').value; if (v && this.state && v !== this.state.item.id) this.send({ t: 'episode', id: v }); });
    this.$('.wp-handbtn').addEventListener('click', () => {
      const sel = this.$('.wp-handsel'); if (!sel.value) return;
      if (confirm(`Hand host to ${sel.options[sel.selectedIndex].text}?`)) this.send({ t: 'hand', to: Number(sel.value) });
    });
    this.$('.wp-endbtn').addEventListener('click', () => { if (confirm('End the watch party for everyone?')) this.send({ t: 'end' }); });
    let sTimer = 0;
    this.$('.wp-search2').addEventListener('input', (e) => {
      clearTimeout(sTimer);
      const q = e.target.value.trim(), box = this.$('.wp-results2');
      sTimer = setTimeout(async () => {
        box.textContent = '';
        if (q.length < 2) return;
        let list = [];
        try { list = await wp('GET', `/party/${this.pid}/search?q=${encodeURIComponent(q)}`); } catch {}
        (list || []).forEach((m) => {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'wp-res2';
          b.textContent = m.year ? `${m.title} (${m.year})` : m.title;
          b.addEventListener('click', async () => {
            try { const d = await wp('POST', `/party/${this.pid}/second`, { item: m.id }); box.textContent = d.ok ? 'Added! It starts after this one.' : (d.error || 'Couldn\'t add it.'); }
            catch (err) { box.textContent = String(err); }
            this.$('.wp-search2').value = '';
          });
          box.appendChild(b);
        });
      }, 300);
    });
    // chat
    this.$('.wp-chatform').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = this.$('.wp-chatin'), text = inp.value.trim();
      if (!text) return;
      this.send({ t: 'chat', text: this.withServerEmojis(text) });
      inp.value = '';
    });
    this.$('.wp-chatemo').addEventListener('click', () => this.openPicker('chat'));
    // keys
    this.onKey = (e) => this.key(e);
    window.addEventListener('keydown', this.onKey, true);
    // full screen: controls fade after 3 s without the mouse moving
    this.onMove = () => this.wake();
    ['mousemove', 'pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, this.onMove, { passive: true }));
    this.onDown = (e) => { const pk = this.$('.wp-picker'); if (!pk.hidden && !pk.contains(e.target) && !e.target.closest('.wp-reactbar .edit, .wp-chatemo')) this.closePicker(); };
    document.addEventListener('pointerdown', this.onDown);
  }

  // ---------- talking to the site ----------
  send(msg) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(msg)); }
  serverNow() { return Date.now() / 1000 + this.offset; }
  ping() { this.send({ t: 'ping', c: Date.now() / 1000 }); }

  connect() {
    if (this.closed) return;
    // The login goes in the protocol list (a browser can't add headers to a WebSocket).
    const ws = new WebSocket(this.boot.ws, [this.boot.protocol || 'wp-app', `wp-sid.${this.sid}`]);
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; for (let i = 0; i < 5; i++) setTimeout(() => this.ping(), i * 300); };
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } this.onMessage(m); };
    ws.onclose = () => {
      if (this.ended || this.closed || ws !== this.ws) return;
      this.retry = Math.min(this.retry + 1, 6);
      this.toast('Reconnecting…');
      setTimeout(() => this.connect(), 500 * Math.pow(2, this.retry));
    };
  }

  onMessage(m) {
    if (m.t === 'pong') {
      const now = Date.now() / 1000, rtt = now - m.c;
      if (rtt < this.bestRtt * 1.5 || rtt < 0.25) { this.bestRtt = Math.min(this.bestRtt, rtt); this.offset = m.s - (m.c + rtt / 2); }
    } else if (m.t === 'hello') {
      this.solo = false; this.drawSolo();
      this.reactions = m.reactions || [];
      this.serverEmojis = m.server_emojis || [];
      this.defaultReactions = m.default_reactions || this.reactions.slice();
      this.serverName = m.server_name || '';
      this.episodes = m.episodes || [];
      const feed = this.$('.wp-feed'); feed.textContent = '';
      (m.feed || []).forEach((x) => this.addFeed(x));
      if (!(m.feed || []).length) this.feedEmpty();
      this.drawReactBar();
      this.fillEpisodes();
    } else if (m.t === 'feed') {
      this.addFeed(m.item);
    } else if (m.t === 'my_reactions') {
      this.reactions = m.reactions || this.reactions;
      this.drawReactBar(); if (this.pickMode === 'slots') this.drawPicker();
    } else if (m.t === 'state') {
      const old = this.state;
      this.state = m;
      if (m.cause && m.by !== this.me) this.toast(m.cause);
      else if (m.cause && /joined|host now|handed host|Up next|end/.test(m.cause)) this.toast(m.cause);
      this.onState(old);
    } else if (m.t === 'react') {
      if (!this.hideReactions) this.floater(m.e, m.name);
    } else if (m.t === 'ended') {
      this.ended = true;
      this.$('.wp-endedsub').textContent = m.text || 'The watch party is over.';
      this.show('.wp-ended');
      ['.wp-skipintro', '.wp-upnext', '.wp-break', '.wp-count', '.wp-waiting', '.wp-loading', '.wp-toast'].forEach((q) => this.hide(q));
      this.root.querySelectorAll('[data-c=back], [data-c=fwd], .wp-play').forEach((b) => { b.disabled = true; });
      this.$('.wp-play').innerHTML = I.play;
      this.videoOff();
      P.end();
      this.loaded = false; this.loadedId = '';
    }
  }

  // ---------- the video (your own player, from your Emby account) ----------
  expected() {
    const st = this.state; if (!st) return 0;
    let p = st.pos + (st.playing ? this.serverNow() - st.at : 0);
    if (st.item.runtime) p = Math.min(p, st.item.runtime);
    return Math.max(0, p);
  }

  async loadVideo() {
    const item = this.state.item;
    this.loadedId = item.id; this.loaded = false; this.loading = true;
    this.mpv.framed = false; this.videoOff();
    this.show('.wp-loading'); this.$('.wp-loadsub').textContent = 'Loading…';
    this.lastMove = Date.now();
    try {
      await P.load(item.id, this.expected());
      if (this.closed || this.loadedId !== item.id) return;
      await invoke('player_set', { name: 'keep-open', value: 'yes' }).catch(() => {});
      await invoke('player_set', { name: 'pause', value: 'yes' }).catch(() => {});
      this.placeVideo(true);
    } catch (e) {
      if (this.closed || this.loadedId !== item.id) return;
      const msg = String(e);
      this.$('.wp-loadsub').textContent = /not found|404|access|permission/i.test(msg)
        ? 'Your Emby account can\'t play this one. You can still watch it on the Watch Party website.'
        : `Couldn't load it (${msg}). Retrying…`;
      this.loadedId = '';
      setTimeout(() => { if (!this.closed && this.state && !this.ended && !this.loadedId) this.loadVideo(); }, 6000);
    } finally { this.loading = false; }
  }

  // Reload just your player, then jump back in sync.
  refresh(auto) {
    if (!this.state || this.ended) return;
    this.lastRefresh = Date.now();
    this.toast(auto ? 'The picture got stuck, reloading your player…' : 'Reloading your player…');
    this.loadVideo();
  }

  listenMpv() {
    const add = (p) => p.then((u) => { if (this.closed) u(); else this.unlisten.push(u); });
    add(listen('mpv-prop', ({ payload: { name, value } }) => {
      if (!P.active()) return;
      const m = this.mpv;
      switch (name) {
        case 'time-pos': m.pos = value; if (value != null && !m.framed) { m.framed = true; this.videoOn(); } break;
        case 'pause': m.paused = !!value; break;
        case 'paused-for-cache': m.cache = !!value; break;
        case 'seeking':
          m.seeking = !!value;
          if (value) this.seekStart = this.seekStart || Date.now();
          else if (this.seekStart) { this.seekCost = Math.min(5, Math.max(0.5, (Date.now() - this.seekStart) / 1000)); this.seekStart = 0; }
          break;
        case 'demuxer-cache-time': m.cacheTime = value || 0; break;
        case 'eof-reached': m.eof = !!value; break;
        case 'duration': m.duration = value || 0; break;
        case 'speed': m.speed = value || 1; break;
        case 'vo-configured': m.vo = !!value; this.videoOn(); break;
        case 'volume': case 'mute': this.drawVolume(); break;
        case 'track-list': this.drawTracks(); break;
      }
    }));
    const onLoaded = () => { this.loaded = true; this.lastMove = Date.now(); this.drawTracks(); this.checkVideo(); };
    const onEnded = (e) => {
      const d = e.detail || {};
      if (d.error) { this.toast(`Your player stopped: ${d.error}`); this.loadedId = ''; this.loaded = false; setTimeout(() => this.state && !this.ended && !this.loadedId && this.loadVideo(), 3000); }
    };
    const onClosed = () => { this.loaded = false; this.loadedId = ''; this.videoOff(); };
    window.addEventListener('party:loaded', onLoaded);
    window.addEventListener('party:ended', onEnded);
    window.addEventListener('party:closed', onClosed);
    this.unlisten.push(() => { window.removeEventListener('party:loaded', onLoaded); window.removeEventListener('party:ended', onEnded); window.removeEventListener('party:closed', onClosed); });
  }

  // mpv only reports "vo-configured" when it changes. Scrappy keeps one mpv running between
  // videos, so its picture window is usually already up when a party starts and that report never
  // comes: the page then stayed solid over the video (black picture, sound playing). So ask mpv
  // directly whether it is drawing.
  async checkVideo() {
    this.lastVoCheck = Date.now();
    const [vo, pos] = await Promise.all([
      invoke('player_get', { name: 'vo-configured' }).catch(() => null),
      invoke('player_get', { name: 'time-pos' }).catch(() => null),
    ]);
    if (this.closed || !P.active()) return;
    if (vo === true) this.mpv.vo = true;
    if (typeof pos === 'number') { this.mpv.pos = pos; this.mpv.framed = true; }
    this.videoOn();
  }

  // The page turns see-through over the stage only once mpv is really drawing (else the desktop shows through).
  videoOn() {
    if (!this.mpv.vo || !this.mpv.framed || this.closed) return;
    clearTimeout(this.onTimer);
    this.onTimer = setTimeout(() => { if (!this.closed && P.active()) { document.documentElement.classList.add('wp-video'); this.placeVideo(true); } }, 150);
  }
  videoOff() { clearTimeout(this.onTimer); document.documentElement.classList.remove('wp-video'); }

  // mpv draws the picture inside the stage's box (the rest of its window is covered by the page).
  placeVideo(force) {
    if (this.closed) return;
    cancelAnimationFrame(this.placeRaf);
    this.placeRaf = requestAnimationFrame(() => {
      const b = this.stage.getBoundingClientRect(), W = window.innerWidth || 1, H = window.innerHeight || 1;
      const h = this.hole.style;
      h.left = b.left + 'px'; h.top = b.top + 'px'; h.width = b.width + 'px'; h.height = b.height + 'px';
      const m = {
        left: Math.max(0, b.left / W), right: Math.max(0, (W - b.right) / W),
        top: Math.max(0, b.top / H), bottom: Math.max(0, (H - b.bottom) / H),
      };
      // A stage scrolled (partly) out of view still gets a sensible box.
      if (m.top + m.bottom > 0.95) { m.top = Math.min(m.top, 0.9); m.bottom = Math.min(m.bottom, 0.95 - m.top); }
      Object.entries(m).forEach(([k, v]) => {
        const val = v.toFixed(4);
        if (force || this['m_' + k] !== val) { this['m_' + k] = val; invoke('player_set', { name: `video-margin-ratio-${k}`, value: val }).catch(() => {}); }
      });
    });
  }

  setSpeed(v) { if (Math.abs((this.mpv.speed || 1) - v) > 0.001) { this.mpv.speed = v; invoke('player_set', { name: 'speed', value: String(v) }).catch(() => {}); } }
  setPause(on) { if (this.mpv.paused !== on) { this.mpv.paused = on; invoke('player_set', { name: 'pause', value: on ? 'yes' : 'no' }).catch(() => {}); } }
  seek(t) { this.seekStart = Date.now(); this.mpv.pos = t; invoke('player_command', { args: ['seek', t.toFixed(2), 'absolute'] }).catch(() => {}); }

  // Keep this player matched to everyone else's (the website's rules: jump if more than 1.5 s
  // off, nudge the speed between 0.25 and 1.5 s, reload after 12 s stuck).
  async tick() {
    if (!this.state || this.ended || this.closed || this.ticking) return;
    this.ticking = true;
    try {
      const m = this.mpv;
      if (this.loaded) { const p = await invoke('player_get', { name: 'time-pos' }).catch(() => null); if (typeof p === 'number') m.pos = p; }
      // Not see-through yet: ask mpv itself about once a second (see checkVideo).
      if (this.loaded && !document.documentElement.classList.contains('wp-video') && Date.now() - (this.lastVoCheck || 0) > 1000) this.checkVideo();
      const ready = this.loaded && m.pos != null && ((!m.cache && !m.seeking) || m.eof);
      if (ready !== this.lastReady) { this.lastReady = ready; this.send({ t: 'ready', v: ready }); }
      if (ready) this.hide('.wp-loading');
      if (!this.loaded) { this.drawTime(); this.drawOverlays(); return; }
      if (this.solo) {
        this.setPause(true); this.setSpeed(1); this.lastMove = Date.now();
        this.drawSoloBehind(); this.drawTime(); this.drawOverlays(); return;
      }
      const end = m.duration > 0 ? m.duration - 0.3 : Infinity;
      const want = Math.min(this.expected(), end);
      const atEnd = end !== Infinity && this.expected() >= end;
      const st = this.state;
      const shouldPlay = st.playing && !st.countdown_until && !st.break_until;
      const pos = m.pos ?? 0;
      if (shouldPlay && atEnd) {
        this.setSpeed(1); this.lastMove = Date.now();
        if (!m.eof && !m.seeking && Math.abs(pos - want) > 1.5) this.seek(want);
      } else if (shouldPlay) {
        const drift = pos - want;
        const busy = m.seeking || m.cache;
        if (!busy) {
          if (Math.abs(drift) > 1.5) {
            const buffered = want >= pos && want <= m.cacheTime - 0.5;
            this.seek(buffered || want < pos ? want : Math.min(want + this.seekCost, end, st.item.runtime || Infinity));
            this.setSpeed(1);
          } else if (Math.abs(drift) > 0.25) this.setSpeed(drift > 0 ? 0.95 : 1.05);
          else this.setSpeed(1);
        }
        if (Math.abs(pos - this.lastTime) > 0.05) { this.lastTime = pos; this.lastMove = Date.now(); }
        else if (Date.now() - this.lastMove > 12000 && Date.now() - this.lastRefresh > 30000) this.refresh(true);
        this.setPause(false);
      } else {
        this.setPause(true); this.setSpeed(1); this.lastMove = Date.now();
        if (Math.abs(pos - want) > 0.5 && !m.seeking) this.seek(want);
      }
      this.drawTime(); this.drawOverlays();
    } finally { this.ticking = false; }
  }

  // ---------- pause just me ----------
  setSolo(on) {
    if (!this.state || this.ended || on === this.solo) return;
    this.solo = on;
    this.send({ t: 'solo', on });
    if (on) this.setPause(true); else { this.lastMove = Date.now(); this.lastTime = this.mpv.pos ?? 0; }
    this.drawSolo();
  }
  drawSolo() {
    const b = this.$('.wp-solo');
    b.classList.toggle('on', this.solo);
    b.firstElementChild.outerHTML = this.solo ? I.playSm : I.pauseSm;
    b.title = this.solo ? 'Catch up with everyone (P)' : 'Pause just me (P)';
    b.querySelector('.wp-sololabel').textContent = this.solo ? 'Catch up' : 'Pause just me';
    this.$('.wp-solobanner').hidden = !this.solo;
    this.stage.classList.toggle('solo', this.solo);
    if (this.solo) this.drawSoloBehind();
  }
  drawSoloBehind() {
    const behind = Math.max(0, this.expected() - (this.mpv.pos ?? 0));
    const going = this.state.playing && !this.state.break_until;
    this.$('.wp-solobehind').textContent = behind >= 1
      ? `${going ? 'Everyone else is still watching' : 'Everyone else is paused'} · you're ${fmt(behind)} behind`
      : (going ? 'Everyone else is still watching' : 'Everyone else is paused too');
    this.$('.wp-sololabel').textContent = behind >= 1 ? `Catch up · ${fmt(behind)}` : 'Catch up';
  }

  // ---------- drawing ----------
  canControl() { return !!this.state && (!this.state.locked || this.isHost); }

  onState(old) {
    const st = this.state;
    this.isHost = st.host === this.me;
    this.root.classList.toggle('is-host', this.isHost);
    this.root.classList.toggle('is-show', !!st.item.show);
    this.$('.wp-title').textContent = st.item.label || st.item.title;
    if (!old || old.item.id !== st.item.id) {
      this.loadVideo();
      this.$('.wp-epsel').value = st.item.id;
      if (old && this.solo) { this.solo = false; this.drawSolo(); }
    }
    this.$('#wpautotog').checked = st.autoplay;
    this.$('#wplocktog').checked = st.locked;
    this.$('#wpreacttog').checked = st.reactions_on;
    const chip = this.$('.wp-lockchip');
    chip.classList.toggle('locked', st.locked);
    chip.innerHTML = `${st.locked ? I.lock : I.unlock}<span>${st.locked ? 'Controls: locked by host' : 'Controls: everyone · host can lock'}</span>`;
    const can = this.canControl();
    this.root.querySelectorAll('[data-c=back], [data-c=fwd], .wp-play').forEach((b) => { b.disabled = !can; });
    this.$('.wp-progress').classList.toggle('disabled', !can);
    this.$('.wp-play').innerHTML = st.playing || st.countdown_until ? I.pause : I.play;
    this.$('.wp-reactbar').classList.toggle('off', !st.reactions_on);
    this.drawPeople();
    const v = this.$('.wp-voice');
    if (st.voice) {
      v.href = `https://discord.com/channels/${st.voice.guild}/${st.voice.id}`;
      v.target = '_blank'; v.rel = 'noopener';
      v.querySelector('span').textContent = `Join voice: ${st.voice.name}`;
      v.hidden = false;
    } else v.hidden = true;
    if (st.next) {
      this.$('.wp-nexttitle').textContent = st.next.year ? `${st.next.title} (${st.next.year})` : st.next.title;
      this.$('.wp-nextlabel').textContent = st.next.episode ? 'NEXT EPISODE' : 'UP NEXT · DOUBLE FEATURE';
      this.$('[data-act=next_now]').textContent = st.next.episode ? 'Play now' : 'Start now';
      this.$('.wp-nextverb').textContent = st.next.episode ? 'Plays' : 'Starts';
    }
    this.fsInfo();
  }

  drawPeople() {
    const st = this.state, list = this.$('.wp-people');
    this.$('.wp-count-n').textContent = `· ${st.members.length}`;
    list.innerHTML = st.members.map((m) => {
      const status = m.solo ? ['solo', 'paused (just them)'] : m.ready ? ['ok', 'in sync'] : ['wait', 'loading'];
      const initial = esc((m.name || '?').slice(0, 1).toUpperCase());
      return `<li><span class="wp-av">${m.avatar ? `<img src="${esc(m.avatar)}" alt="" onerror="this.remove()">` : ''}${initial}</span><span class="wp-pname">${esc(m.name)}${m.host ? I.crownFill : ''}</span><span class="wp-state"><i class="${status[0]}"></i>${status[1]}</span></li>`;
    }).join('');
    const sel = this.$('.wp-handsel');
    sel.innerHTML = st.members.filter((m) => m.id !== this.me).map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
    this.$('.wp-handbtn').disabled = !sel.options.length;
  }

  fillEpisodes() {
    const sel = this.$('.wp-epsel');
    let html = '', season = null;
    this.episodes.forEach((ep) => {
      if (ep.season !== season) { if (season !== null) html += '</optgroup>'; season = ep.season; html += `<optgroup label="Season ${esc(season)}">`; }
      html += `<option value="${esc(ep.id)}">S${esc(ep.season)} E${esc(ep.number)} · ${esc(ep.title)}</option>`;
    });
    sel.innerHTML = html + (season !== null ? '</optgroup>' : '');
    if (this.state) sel.value = this.state.item.id;
  }

  drawTracks() {
    const t = P.tracks();
    const a = this.$('[data-s=audio]'), s = this.$('[data-s=sub]');
    a.innerHTML = t.audio.length ? t.audio.map((x) => `<option value="${x.id}"${x.id === t.aid ? ' selected' : ''}>${esc(x.label)}</option>`).join('') : '<option>Default</option>';
    a.disabled = t.audio.length < 2;
    s.innerHTML = `<option value="no"${t.sid == null ? ' selected' : ''}>Off</option>` + t.subs.map((x) => `<option value="${x.id}"${x.id === t.sid ? ' selected' : ''}>${esc(x.label)}</option>`).join('');
    this.$('[data-s=size]').value = String(P.subScale());
    this.$('.wp-cc').classList.toggle('on', t.sid != null);
  }

  drawVolume() {
    const v = P.volume();
    const r = this.$('.wp-vol'); r.max = String(v.max); r.value = String(v.volume);
    r.style.setProperty('--v', `${(v.volume / v.max) * 100}%`);
    this.$('.wp-mute').innerHTML = v.muted ? I.muted : I.vol;
  }

  drawTime() {
    const st = this.state, now = this.expected(), total = st.item.runtime || this.mpv.duration || 0;
    this.$('.wp-tnow').textContent = fmt(now);
    this.$('.wp-tend').textContent = fmt(total);
    this.$('.wp-fill').style.width = total ? `${Math.min(100, (now / total) * 100)}%` : '0';
    const intro = st.item.intro;
    this.$('.wp-skipintro').hidden = !(intro && now >= intro[0] - 1 && now < intro[1] && st.playing && this.canControl());
  }

  drawOverlays() {
    const st = this.state, now = this.serverNow();
    // 3-2-1
    if (st.countdown_until && st.countdown_until > now) {
      const n = Math.ceil(st.countdown_until - now);
      this.show('.wp-count');
      this.$('.wp-countsub').textContent = `${st.item.show ? st.item.episode + ' · ' + st.item.title : st.item.title} starts for everyone`;
      if (n !== this.lastCount) {
        this.lastCount = n;
        const el = this.$('.wp-countnum');
        el.classList.remove('action'); el.textContent = String(n);
        el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
      }
    } else if (this.lastCount != null && st.playing && !st.countdown_until) {
      this.lastCount = null; this.actionUntil = Date.now() + 900;
      const el = this.$('.wp-countnum'); el.textContent = 'ACTION!'; el.classList.add('action');
      el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    }
    if (this.actionUntil && Date.now() > this.actionUntil) { this.actionUntil = 0; this.hide('.wp-count'); }
    if (!this.actionUntil && !(st.countdown_until && st.countdown_until > now)) this.hide('.wp-count');
    // waiting for the first play
    if (!st.started && !st.countdown_until && !st.break_until && !st.finished) {
      this.show('.wp-waiting');
      this.$('.wp-waitsub').textContent = st.pending ? 'Waiting a few seconds for everyone to finish loading…'
        : (this.canControl() ? 'Whoever presses play first starts a 3-2-1 for everyone.' : 'The host will start it.');
    } else this.hide('.wp-waiting');
    // intermission
    if (st.break_until) {
      this.show('.wp-break');
      this.$('.wp-breaktime').textContent = fmt(Math.max(0, st.break_until - now));
      this.$('.wp-breaksub').textContent = `Back at ${clock12(st.break_until)} · grab snacks`;
    } else this.hide('.wp-break');
    // up next
    if (st.up_next_until) {
      this.show('.wp-upnext');
      const left = Math.max(0, st.up_next_until - now), total = st.up_next_total || 60;
      this.$('.wp-nextwhen').hidden = false; this.$('.wp-bar').hidden = false;
      this.$('.wp-nexttime').textContent = fmt(left);
      this.$('.wp-nextbar').style.width = `${Math.min(100, ((total - left) / total) * 100)}%`;
    } else if (st.next_hold) {
      this.show('.wp-upnext');
      this.$('.wp-nextwhen').hidden = true; this.$('.wp-bar').hidden = true;
    } else this.hide('.wp-upnext');
  }

  show(q) { const e = this.$(q); if (e) e.hidden = false; }
  hide(q) { const e = this.$(q); if (e) e.hidden = true; }
  toast(text) {
    const t = this.$('.wp-toast'); if (!t) return;
    t.textContent = text; t.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
  }
  floater(emoji, name) {
    const box = this.$('.wp-floaters');
    const f = document.createElement('span'); f.className = 'wp-floater';
    const em = document.createElement('span'); em.className = 'em'; em.appendChild(emojiNode(emoji));
    f.append(em, document.createTextNode(name));
    box.appendChild(f);
    while (box.children.length > 6) box.firstChild.remove();
    setTimeout(() => f.remove(), 3100);
  }

  // ---------- reactions ----------
  drawReactBar() {
    const bar = this.$('.wp-reactbar');
    bar.textContent = '';
    this.reactions.forEach((e, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'wp-react'; b.setAttribute('aria-label', `React ${emojiName(e)}`);
      const em = document.createElement('span'); em.className = 'em'; em.appendChild(emojiNode(e));
      const k = document.createElement('small'); k.textContent = String(i + 1);
      b.append(em, k);
      b.addEventListener('click', () => this.react(i));
      bar.appendChild(b);
    });
    const edit = document.createElement('button');
    edit.type = 'button'; edit.className = 'edit'; edit.innerHTML = `${I.pen}Change my emojis`;
    edit.addEventListener('click', () => (this.pickMode === 'slots' && !this.$('.wp-picker').hidden ? this.closePicker() : this.openPicker('slots')));
    bar.appendChild(edit);
  }
  react(i) {
    if (!this.state || !this.state.reactions_on || !this.reactions[i]) return;
    if (Date.now() - (this.lastReact || 0) < 2000) return;
    this.lastReact = Date.now();
    this.send({ t: 'react', e: this.reactions[i] });
  }

  // One emoji picker for both: your 5 reaction buttons ("slots") and the chat box ("chat").
  async openPicker(mode) {
    this.pickMode = mode; this.pickSlot = 0;
    this.pickTab = this.serverEmojis.length || (mode === 'chat' && this.recent().length) ? 'server' : 'all';
    const pk = this.$('.wp-picker');
    pk.className = `wp-picker ${mode}`;
    pk.hidden = false;
    this.drawPicker(true);
    if (!this.allEmojis) {
      try { this.allEmojis = await wp('GET', '/static/emoji.json'); } catch { this.allEmojis = []; }
      if (!Array.isArray(this.allEmojis)) this.allEmojis = [];
      if (!pk.hidden) this.drawPicker();
    }
  }
  closePicker() { this.$('.wp-picker').hidden = true; }
  recent() { return (LS.get('recentEmojis', []) || []).filter((x) => typeof x === 'string'); }
  addRecent(e) { LS.set('recentEmojis', [e, ...this.recent().filter((x) => x !== e)].slice(0, 16)); }
  drawPicker(fresh) {
    const pk = this.$('.wp-picker');
    const tabName = this.serverName ? (this.serverName.length > 22 ? 'This server' : this.serverName) : 'This server';
    if (fresh || !pk.firstChild) {
      pk.innerHTML = `<div class="wp-pk-head"><b>${this.pickMode === 'slots' ? 'Your reaction buttons' : 'Emoji'}</b><button type="button" class="wp-x" aria-label="Close">${I.close}</button></div>
        ${this.pickMode === 'slots' ? '<div class="wp-slots"></div>' : ''}
        <div class="wp-pk-tabs"><button type="button" data-tab="server">${esc(tabName)}</button><button type="button" data-tab="all">All emojis</button></div>
        <input class="wp-input wp-pk-search" placeholder="Search emojis" autocomplete="off" spellcheck="false">
        <div class="wp-pk-body"></div>
        ${this.pickMode === 'slots' ? '<div class="wp-row"><button type="button" class="btn secondary sm" data-pk="reset">Back to the defaults</button><span class="grow"></span><button type="button" class="btn sm" data-pk="done">Done</button></div>' : ''}`;
      pk.querySelector('.wp-x').onclick = () => this.closePicker();
      pk.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { this.pickTab = b.dataset.tab; pk.querySelector('.wp-pk-search').value = ''; this.drawPicker(); }; });
      pk.querySelector('.wp-pk-search').oninput = () => this.drawPicker();
      pk.querySelector('.wp-pk-search').onkeydown = (e) => { if (e.key === 'Escape') this.closePicker(); if (e.key === 'Enter') e.preventDefault(); };
      const done = pk.querySelector('[data-pk=done]'); if (done) done.onclick = () => this.closePicker();
      const reset = pk.querySelector('[data-pk=reset]');
      if (reset) reset.onclick = () => { this.reactions = this.defaultReactions.slice(); this.send({ t: 'my_reactions', list: null }); this.drawReactBar(); this.drawPicker(); };
    }
    pk.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.pickTab));
    const slots = pk.querySelector('.wp-slots');
    if (slots) {
      slots.textContent = '';
      this.reactions.forEach((e, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'wp-slot' + (i === this.pickSlot ? ' sel' : '');
        const n = document.createElement('small'); n.textContent = String(i + 1);
        b.append(n, emojiNode(e));
        b.onclick = () => { this.pickSlot = i; this.drawPicker(); };
        slots.appendChild(b);
      });
    }
    const body = pk.querySelector('.wp-pk-body'); body.textContent = '';
    const q = pk.querySelector('.wp-pk-search').value.trim().toLowerCase();
    const serverList = this.serverEmojis.map((e) => [e, emojiName(e)]);
    const section = (title, list, empty) => {
      const h = document.createElement('span'); h.className = 'wp-label'; h.textContent = title; body.appendChild(h);
      if (list.length) {
        const g = document.createElement('div'); g.className = 'wp-egrid';
        list.forEach(([e, name]) => {
          const b = document.createElement('button'); b.type = 'button'; b.title = name || emojiName(e);
          b.appendChild(emojiNode(e)); b.onclick = () => this.choose(e); g.appendChild(b);
        });
        body.appendChild(g);
      } else if (empty) { const p = document.createElement('span'); p.className = 'wp-note'; p.textContent = empty; body.appendChild(p); }
    };
    const all = this.allEmojis || [];
    if (q) {
      const hits = serverList.filter(([, n]) => n.toLowerCase().includes(q));
      all.forEach((g) => (g.e || []).forEach(([e, n]) => { if (String(n).includes(q)) hits.push([e, n]); }));
      section('RESULTS', hits.slice(0, 120), 'No emojis match that.');
    } else if (this.pickTab === 'server') {
      const named = this.serverName ? `${this.serverName.toUpperCase()} EMOJIS` : 'THIS SERVER\'S EMOJIS';
      if (this.pickMode === 'chat') {
        section('RECENT', this.recent().map((e) => [e, emojiName(e)]), 'Emojis you pick show up here.');
        if (serverList.length) section(named, serverList);
      } else {
        section(named, serverList, 'This server has no emojis of its own yet.');
        section('RECENT', this.recent().map((e) => [e, emojiName(e)]), 'Emojis you pick show up here.');
      }
    } else if (!this.allEmojis) section('LOADING…', []);
    else all.forEach((g) => section(String(g.g || '').toUpperCase(), g.e || []));
  }
  choose(e) {
    this.addRecent(e);
    if (this.pickMode === 'chat') {
      const name = emojiName(e), inp = this.$('.wp-chatin');
      const at = inp.selectionStart ?? inp.value.length, end = inp.selectionEnd ?? at;
      const next = inp.value.slice(0, at) + name + inp.value.slice(end);
      if (next.length > 300) { this.toast('That message is as long as it can be'); return; }
      inp.value = next; inp.focus(); inp.setSelectionRange(at + name.length, at + name.length);
      return;
    }
    const list = this.reactions.slice();
    list[this.pickSlot] = e;
    this.reactions = list;
    this.send({ t: 'my_reactions', list });
    this.pickSlot = (this.pickSlot + 1) % list.length;
    this.drawReactBar(); this.drawPicker();
  }
  // :name: of one of this server's emojis -> the emoji itself
  withServerEmojis(text) {
    return text.replace(/:(\w{2,32}):/g, (whole, name) => this.serverEmojis.find((x) => { const c = CUSTOM.exec(x); return c && c[2] === name; }) || whole);
  }

  // ---------- chat and activity ----------
  feedEmpty() {
    const p = document.createElement('span'); p.className = 'wp-feedempty';
    p.textContent = 'Say hi! Chat and what happens in the room show up here.';
    this.$('.wp-feed').appendChild(p);
  }
  addFeed(item) {
    if (!item) return;
    const feed = this.$('.wp-feed');
    const atBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 60;
    feed.querySelector('.wp-feedempty')?.remove();
    const time = document.createElement('time'); time.textContent = clock12(item.at);
    let row;
    if (item.k === 'chat') {
      row = document.createElement('div'); row.className = 'wp-msg' + (item.id === this.me ? ' me' : '');
      const av = document.createElement('span'); av.className = 'wp-av sm';
      av.textContent = (item.name || '?').slice(0, 1).toUpperCase();
      if (item.avatar) { const im = document.createElement('img'); im.alt = ''; im.src = item.avatar; im.onerror = () => im.remove(); av.prepend(im); }
      const body = document.createElement('div');
      const name = document.createElement('b'); name.textContent = item.name;
      const text = document.createElement('p'); this.chatText(text, item.text);
      body.append(name, document.createTextNode(' '), time, text);
      row.append(av, body);
    } else {
      row = document.createElement('div'); row.className = 'wp-act';
      const ic = document.createElement('span'); ic.className = 'ic'; ic.appendChild(emojiNode(item.icon));
      const t = document.createElement('span'); t.className = 'tx'; t.textContent = item.text;
      row.append(ic, t, time);
    }
    feed.appendChild(row);
    while (feed.children.length > 150) feed.firstChild.remove();
    if (atBottom || item.id === this.me) feed.scrollTop = feed.scrollHeight;
  }
  // Plain text only, plus this server's own emojis as pictures.
  chatText(el, text) {
    const re = /<a?:\w{2,32}:\d{5,25}>/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (!this.serverEmojis.includes(m[0])) continue;
      if (m.index > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
      el.appendChild(emojiNode(m[0]));
      last = m.index + m[0].length;
    }
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
  }

  // ---------- drawers, theater, full screen, keys ----------
  drawer(id) {
    const map = { settings: '.wp-settings', host: '.wp-hostmenu', keys: '.wp-keys' };
    Object.entries(map).forEach(([k, q]) => { const e = this.$(q); e.hidden = k === id ? !e.hidden : true; });
    if (id === 'settings') this.drawTracks();
    this.root.querySelectorAll('[data-c=settings], [data-c=host], [data-c=keys]').forEach((b) => b.classList.toggle('on', !this.$(map[b.dataset.c]).hidden));
  }
  applyTheater() {
    this.root.classList.toggle('theater', this.theater);
    this.$('.wp-theaterbtn').classList.toggle('on', this.theater);
    this.$('.wp-theaterbtn').title = this.theater ? 'Exit theater mode (T)' : 'Theater mode (T)';
    this.placeVideo();
  }
  toggleTheater() {
    if (this.fs) return;
    this.theater = !this.theater; LS.set('theater', this.theater); this.applyTheater();
    const f = this.$('.wp-feed'); f.scrollTop = f.scrollHeight;
  }
  async toggleFs(force) {
    const on = force ?? !this.fs;
    this.fs = await invoke('set_fullscreen', { on }).catch(() => on);
    document.documentElement.classList.toggle('wp-fs', this.fs);
    this.$('.wp-fsbtn').innerHTML = this.fs ? I.fsExit : I.fs;
    this.$('.wp-fsbtn').title = this.fs ? 'Exit full screen (F)' : 'Full screen (F)';
    // In full screen the drawers pop up over the video instead of the side panel.
    const drawers = this.$('.wp-drawers');
    (this.fs ? this.stage : this.$('.wp-side')).insertBefore(drawers, this.fs ? null : this.$('.wp-chat'));
    this.fsInfo(); this.wake();
    setTimeout(() => this.placeVideo(true), 120);
  }
  fsInfo() {
    this.$('.wp-fstitle').textContent = this.$('.wp-title').textContent;
    this.$('.wp-fscount').textContent = this.state ? `${this.state.members.length} watching` : '';
  }
  wake() {
    if (!this.root) return;
    this.root.classList.remove('idle');
    clearTimeout(this.idleTimer);
    if (!this.fs) return;
    this.idleTimer = setTimeout(() => {
      const busy = [...this.root.querySelectorAll('.wp-drawer')].some((d) => !d.hidden) || this.$('.wp-dock').matches(':hover') || !this.$('.wp-picker').hidden;
      if (this.state && this.state.playing && !busy) this.root.classList.add('idle'); else this.wake();
    }, 3000);
  }
  playPause() {
    if (!this.state || !this.canControl()) return;
    this.send({ t: this.state.playing || this.state.countdown_until || this.state.pending ? 'pause' : 'play' });
  }
  key(e) {
    if (this.closed || e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    if (e.key === 'Escape') { if (!this.$('.wp-picker').hidden) { this.closePicker(); e.stopPropagation(); } else if (this.fs) { this.toggleFs(false); e.stopPropagation(); } return; }
    if (typing) return;
    const k = e.key;
    let done = true;
    if (k === ' ') this.playPause();
    else if (k === 'ArrowLeft') { if (this.canControl()) this.send({ t: 'skip', by: -10 }); }
    else if (k === 'ArrowRight') { if (this.canControl()) this.send({ t: 'skip', by: 30 }); }
    else if (k === 'ArrowUp' || k === 'ArrowDown') { const v = P.volume(); P.setVolume(v.volume + (k === 'ArrowUp' ? 5 : -5)); setTimeout(() => this.drawVolume(), 100); }
    else if (k === 'f' || k === 'F') this.toggleFs();
    else if (k === 't' || k === 'T') this.toggleTheater();
    else if (k === 'm' || k === 'M') P.toggleMute();
    else if (k === 'p' || k === 'P') this.setSolo(!this.solo);
    else if (k === 'c' || k === 'C') { P.toggleSubs(); setTimeout(() => this.drawTracks(), 300); }
    else if (k === 'r' || k === 'R') this.refresh(false);
    else if ((k === 's' || k === 'S') && !this.$('.wp-skipintro').hidden) this.send({ t: 'skip_intro' });
    else if (k === '?') this.drawer('keys');
    else if (['1', '2', '3', '4', '5'].includes(k)) this.react(Number(k) - 1);
    else done = false;
    if (done) { e.preventDefault(); e.stopPropagation(); }
  }

  // ---------- leaving ----------
  close() {
    if (this.closed) return;
    this.closed = true;
    this.timers.forEach(clearInterval);
    clearTimeout(this.toastTimer); clearTimeout(this.idleTimer); clearTimeout(this.onTimer);
    cancelAnimationFrame(this.placeRaf);
    try { this.ws?.close(); } catch {}
    this.unlisten.forEach((u) => { try { u(); } catch {} });
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('resize', this.onWin);
    window.removeEventListener('scroll', this.onWin);
    ['mousemove', 'pointerdown', 'keydown'].forEach((ev) => document.removeEventListener(ev, this.onMove));
    document.removeEventListener('pointerdown', this.onDown);
    this.ro?.disconnect();
    this.hole?.remove();
    this.videoOff();
    document.documentElement.classList.remove('wp-fs');
    if (this.fs) invoke('set_fullscreen', { on: false }).catch(() => {});
    ['left', 'right', 'top', 'bottom'].forEach((k) => invoke('player_set', { name: `video-margin-ratio-${k}`, value: '0' }).catch(() => {}));
    P.end();
  }
}
