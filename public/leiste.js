'use strict';
// Gemeinsamer Rahmen aller Panels: Ansicht (hell/dunkel), Geist-Logo mit Schild und der Schalter unten in der Seitenleiste.
// Steht im <head> vor den Stylesheets und ohne defer: Die gemerkte Ansicht gilt vor dem ersten Zeichnen, nichts blitzt auf.
(() => {
  const root = document.documentElement;
  const KEY = 'ayvo.theme'; // derselbe Schlüssel wie auf ayvo-home.eu
  const paint = (t) => {
    root.dataset.theme = t;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#ffffff' : '#000000');
    for (const b of document.querySelectorAll('.theme-btn')) b.setAttribute('aria-pressed', String(t === 'light'));
  };
  let saved = 'dark';
  try { saved = localStorage.getItem(KEY); } catch { /* ohne Speicher: dunkel */ }
  paint(saved === 'light' ? 'light' : 'dark');
  addEventListener('storage', (e) => { if (e.key === KEY) paint(e.newValue === 'light' ? 'light' : 'dark'); }); // andere Tabs ziehen mit

  const make = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const svg = (cls, paths) => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
  const SUN = svg('for-dark', '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>');
  const MOON = svg('for-light', '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>');
  const LOGO = '<span class="ayvo-logo"><img class="for-dark" src="/assets/logo-hell.svg" alt="Ayvo" width="86" height="32"><img class="for-light" src="/assets/logo.svg" alt="Ayvo" width="86" height="32"></span>';
  const mark = (label) => { const e = make(`<span class="ayvo-mark">${LOGO}</span>`); if (label) e.append(Object.assign(document.createElement('span'), { className: 'ayvo-pill', textContent: label })); return e; };
  const toggle = (compact) => {
    const b = make(`<button class="theme-btn${compact ? ' icon-btn theme-icon' : ''}" type="button" aria-label="Helle Ansicht" title="Hell / Dunkel">${SUN}${MOON}${compact ? '' : '<span>Hell / Dunkel</span>'}</button>`);
    b.addEventListener('click', () => {
      const t = root.dataset.theme === 'light' ? 'dark' : 'light';
      paint(t);
      try { localStorage.setItem(KEY, t); } catch { /* gilt dann nur für diesen Besuch */ }
    });
    return b;
  };

  /** Hinweis aus dem Panel auf websites.<domain>: steht über dem Inhalt und auf der Anmeldung, auf Seiten ohne diese Bereiche schwebt er oben. Geschlossen bleibt er weg, bis ein anderer Text kommt. */
  async function hint() {
    const h = await fetch('/api/site/hinweis').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const seen = () => { try { return localStorage.getItem('ayvo.hinweis'); } catch { return null; } };
    if (!h?.text || seen() === h.text) return;
    const show = (place) => {
      const box = make(`<aside class="site-hint" aria-label="Hinweis"><p role="status"></p><button type="button" aria-label="Hinweis schließen">${svg('', '<path d="M18 6 6 18M6 6l12 12"/>')}</button></aside>`);
      const p = box.querySelector('p');
      p.textContent = h.text;
      if (/^(https:\/\/|\/(?!\/))/.test(h.link)) p.append(' ', Object.assign(document.createElement('a'), { href: h.link, textContent: 'Mehr dazu' }));
      box.querySelector('button').addEventListener('click', () => { for (const x of document.querySelectorAll('.site-hint')) x.remove(); try { localStorage.setItem('ayvo.hinweis', h.text); } catch { /* kommt dann beim nächsten Laden wieder */ } });
      if (place) { box.classList.add('flow'); place.prepend(box); } else document.body.append(box);
    };
    const places = [...document.querySelectorAll('.shell > .content, .apply-wrap, .w-main, .login-card')];
    places.length ? places.forEach(show) : show();
  }

  // Läuft nach den defer-Skripten: Drive und Developers haben sich dann schon als eigene Seite (body.solo) gemeldet
  document.addEventListener('DOMContentLoaded', () => {
    const area = document.querySelector('.topbar .brand-label, .topbar .mt-sub, .docs-brand .wordmark + span')?.textContent.trim();
    // Seitenleisten: oben Logo mit Schild, unten der Schalter
    const bars = document.body.classList.contains('solo') ? [...document.querySelectorAll('.drive-side')] : [...document.querySelectorAll('.sidebar')];
    for (const bar of bars) {
      bar.classList.add('ayvo-bar');
      bar.prepend(mark('Panel'));
      const foot = make('<div class="bar-foot"></div>');
      foot.append(toggle(false));
      bar.append(foot);
    }
    const ai = document.querySelector('.ai-side');
    if (ai) {
      ai.querySelector('.ai-brand').replaceWith(mark('AI'));
      ai.querySelector('.ai-me').before(toggle(false));
    }
    // Obere Leiste: am Handy und auf Seiten ohne Seitenleiste steht das Logo hier
    const brand = document.querySelector('.topbar .brand, .docs-brand');
    if (brand) {
      brand.parentElement.classList.toggle('has-bar', bars.length > 0);
      for (const old of brand.querySelectorAll(':scope > img, .wordmark, .brand-sep, .brand-label, .mt-sub, .wordmark + span')) old.remove();
      brand.append(mark(area));
      if (bars.length && area) brand.after(make('<p class="bar-area"></p>')), brand.nextElementSibling.textContent = area;
      if (!bars.length) {
        const me = document.querySelector('.topbar .me');
        me ? me.prepend(toggle(true)) : brand.parentElement.append(toggle(true));
      }
    }
    // Anmeldung: Geist auf blauer Kachel, Logo mit Schild, der Bereich als Überschrift
    const card = document.querySelector('.login-card');
    if (card) {
      const name = card.querySelector('.eyebrow'), h1 = card.querySelector('h1');
      card.querySelector('.login-mark')?.replaceWith(make('<span class="login-tile" aria-hidden="true"><img src="/assets/geist.svg" alt=""></span>'));
      h1.before(mark('Panel'));
      h1.className = 'login-title';
      if (name) { h1.textContent = name.textContent; name.remove(); }
    }
    // Panels: unter „Mit Discord anmelden“ der zweite Weg, unten in der Leiste die Einstellungen dazu (Seite /konto, src/konten.js)
    for (const a of document.querySelectorAll('a[href^="/auth/login"]')) {
      const goal = new URL(a.href).searchParams.get('ziel') ?? '';
      if (a.closest('.an-step') || !['', 'mail', 'websites', 'ai', 'watch', 'meet'].includes(goal)) continue;
      const b = make('<a class="btn btn-lg mail-login">Mit E-Mail anmelden</a>');
      b.href = `/auth/email${goal ? `?ziel=${goal}` : ''}`;
      if (a.classList.contains('btn-xl')) b.classList.replace('btn-lg', 'btn-xl');
      a.after(b);
      if (goal === '' || goal === 'mail') for (const foot of document.querySelectorAll('.bar-foot')) foot.prepend(make(`<a class="theme-btn bar-link" href="/konto">${svg('', '<circle cx="8" cy="15" r="4.5"/><path d="M11.2 11.8 20 3M16 7l3 3"/>')}<span>E-Mail-Anmeldung</span></a>`));
    }
    const aiLogin = document.querySelector('.ai-login > img');
    if (aiLogin) aiLogin.replaceWith(make('<span class="login-tile" aria-hidden="true"><img src="/assets/geist.svg" alt=""></span>'));
    paint(root.dataset.theme);
    hint();
  });
})();
