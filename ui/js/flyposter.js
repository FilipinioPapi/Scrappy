// Opening a movie or show from its poster: a copy of the poster you clicked glides from where
// it was into its place on the title page (approved mock ModernTitle). Only transform and
// opacity animate, so it's cheap on weak PCs. It is skipped when Reduce motion is on, when the
// page takes too long to open, or when the two pictures aren't the same shape.
let pending = null;

document.addEventListener('click', (e) => {
  if (e.button !== 0 || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
  const a = e.target.closest?.('a.card[href^="#/item/"]');
  if (!a || a.classList.contains('click-play') || e.target.closest('[data-play]')) { pending = null; return; }
  const im = a.querySelector('.art img');
  const art = a.querySelector('.art');
  if (!im || !art || !im.complete || !im.naturalWidth) { pending = null; return; }
  const r = art.getBoundingClientRect();
  pending = { href: a.getAttribute('href'), src: im.currentSrc || im.src, x: r.left, y: r.top, w: r.width, h: r.height, t: performance.now() };
}, true);

const calm = () => document.documentElement.classList.contains('calm');

/** Called by the title page right after it draws. `box` is its .detail-poster. */
export function flyIn(box, page) {
  const p = pending;
  pending = null;
  if (!p || !box || calm() || performance.now() - p.t > 1500) return;
  if (!location.hash.startsWith(p.href.split('?')[0])) return;
  const art = box.querySelector('.art');
  if (!art) return;
  box.classList.add('flying');
  page?.classList.add('fly');
  requestAnimationFrame(() => {
    const r = art.getBoundingClientRect();
    // Different shapes (a wide tile opening a tall poster) would stretch: just show the page normally.
    if (!r.width || !r.height || Math.abs(p.w / p.h - r.width / r.height) > 0.2 || r.top > innerHeight) { land(box, null); return; }
    const c = document.createElement('div');
    c.className = 'fly-poster';
    c.style.width = r.width + 'px';
    c.style.height = r.height + 'px';
    c.style.transform = `translate(${p.x}px, ${p.y}px) scale(${p.w / r.width}, ${p.h / r.height})`;
    c.innerHTML = `<img src="${p.src.replace(/"/g, '&quot;')}" alt="">`;
    document.body.appendChild(c);
    void c.offsetWidth;
    c.style.transform = `translate(${r.left}px, ${r.top}px) scale(1, 1)`;
    let done = false;
    const finish = () => { if (done) return; done = true; land(box, c); };
    c.addEventListener('transitionend', (e) => { if (e.propertyName === 'transform') finish(); });
    setTimeout(finish, 800);
  });
}

// Show the real poster once its own picture is ready, then fade the copy away.
function land(box, copy) {
  const real = box.querySelector('.art img');
  const reveal = () => {
    box.classList.remove('flying');
    box.classList.add('flown');
    if (!copy) return;
    copy.classList.add('done');
    setTimeout(() => copy.remove(), 350);
  };
  if (!copy || !real || (real.complete && real.naturalWidth)) { reveal(); return; }
  let shown = false;
  const once = () => { if (!shown) { shown = true; reveal(); } };
  real.addEventListener('load', once, { once: true });
  real.addEventListener('error', once, { once: true });
  setTimeout(once, 900);
}
