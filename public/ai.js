'use strict';
// Ayvo AI (Browser): Anmeldung mit Discord, Chats, Tageslimit. Alles Weitere macht src/ayvoai.js.
const $ = (s) => document.querySelector(s);
// Jeder Chat läuft für sich: S.view ist der offene, S.live sind alle mit einer laufenden Antwort. So bremst eine lange Antwort die anderen nicht.
const S = { view: { id: null, job: null }, live: new Map(), fresh: new Set(), images: new Map(), ready: true };
const input = $('#input');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
async function call(path, body) {
  const r = await fetch(`/api/aichat/${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Fehler'), { status: r.status, data: j });
  return j;
}
const main = $('.ai-main');
const MODEL_NAMES = { 'ayvo-impuls': 'Impuls', 'ayvo-fokus': 'Fokus', 'ayvo-atlas': 'Atlas', 'ayvo-prisma': 'Prisma' };
const secs = (ms) => `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0).replace('.', ',')} s`;
/** Zeile unter einer Antwort: wie lange sie gebraucht hat, welches Modell, wie viele Token. */
function meta(m, { ms, model, tokens }) {
  if (!ms) return;
  const row = el('div', 'ai-meta');
  row.append(el('span', '', `Gedacht für ${secs(ms)}`));
  if (model) row.append(el('span', '', MODEL_NAMES[model] ?? model));
  if (tokens) row.append(el('span', '', `${fmt(tokens)} Token`));
  m.append(row);
}
// Limit aufgebraucht: Eingabe wird durch einen Hinweis mit Rückzähler ersetzt
let resetTimer = 0;
function limitState(me) {
  const out = me.limit && me.used >= me.limit;
  clearInterval(resetTimer);
  $('#limit').hidden = !out; $('#form').hidden = out; $('#chips').hidden = out || !main.classList.contains('empty');
  if (!out || !me.resetAt) return;
  const upd = () => {
    const left = me.resetAt - Date.now();
    if (left <= 0) { clearInterval(resetTimer); call('me').then((x) => { meter(x.used, x.limit); limitState(x); }); return; }
    const h = Math.floor(left / 3_600_000), mi = Math.ceil((left % 3_600_000) / 60_000);
    $('#limit-text').textContent = `Es wird um ${new Date(me.resetAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr zurückgesetzt, in ${h ? `${h} Std. ` : ''}${mi} Min.`;
  };
  upd(); resetTimer = setInterval(upd, 30_000);
}
const fmt = (n) => new Intl.NumberFormat('de-DE').format(n);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let shown = 0;
/** Zähler und Balken laufen weich zum neuen Wert. */
function meter(u, limit) {
  const m = $('#meter'), from = shown, t0 = performance.now();
  m.hidden = !limit; m.max = limit || 1;
  const text = (v) => { $('#meter-text').textContent = limit ? `${fmt(v)} von ${fmt(limit)} Token heute` : `${fmt(v)} Token heute, ohne Limit`; m.value = Math.min(v, limit || 1); };
  shown = u;
  if (calm || from === u) return text(u);
  const tick = (t) => { const k = Math.min(1, (t - t0) / 900), e = 1 - (1 - k) ** 3; text(Math.round(from + (u - from) * e)); if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
const toEnd = () => { $('#log').scrollTo({ top: $('#log').scrollHeight, behavior: calm ? 'auto' : 'smooth' }); };
/** Antwort erscheint Wort für Wort, höchstens etwa drei Sekunden lang. */
function typeInto(m, p, text) {
  if (calm) { p.textContent = text; return Promise.resolve(); }
  const parts = text.match(/\s+|\S+/g) ?? [], step = Math.max(1, Math.ceil(parts.length / 90)); let i = 0;
  m.classList.add('typing');
  return new Promise((done) => {
    const go = () => { if (!m.isConnected) return done(); i = Math.min(parts.length, i + step); p.textContent = parts.slice(0, i).join(''); toEnd(); if (i < parts.length) setTimeout(go, 32); else { m.classList.remove('typing'); done(); } };
    go();
  });
}
function add(role, text, image, typed, steps, info) {
  $('#log .ai-empty')?.remove(); main.classList.remove('empty'); $('#chips').hidden = true;
  const m = el('div', `ai-msg ${role}`), p = el('p', '', typed ? '' : text); m.append(p);
  if (role.includes('wait')) { p.textContent = ''; const d = el('span', 'ai-dots'); d.append(el('i'), el('i'), el('i')); d.setAttribute('role', 'status'); d.setAttribute('aria-label', 'Ayvo AI denkt nach'); p.append(d); }
  if (steps?.length) { const w = el('div', 'ai-steps'); steps.forEach((s, n) => { const c = el('span', s.ok ? 'ai-step' : 'ai-step bad', s.label); c.style.setProperty('--i', n); w.append(c); }); m.prepend(w); }
  if (image) { const i = el('img'); i.alt = 'Von Ayvo AI erzeugtes Bild'; i.addEventListener('load', toEnd); i.src = image; m.append(i); }
  $('#log').append(m); toEnd();
  if (!typed) { if (info) meta(m, info); return m; }
  return typeInto(m, p, text).then(() => { if (info) { meta(m, info); toEnd(); } return m; });
}
const MODELS = [['ayvo-auto', 'Automatisch', 'Wählt selbst'], ['ayvo-impuls', 'Impuls', 'Einfach'], ['ayvo-fokus', 'Fokus', 'Mittel'], ['ayvo-atlas', 'Atlas', 'Stark'], ['image', 'Prisma', 'Bild erzeugen']];
const LEVELS = [['min', 'Minimal'], ['low', 'Niedrig'], ['mid', 'Mittel'], ['high', 'Hoch'], ['max', 'Maximal']];
const P = { model: 'ayvo-auto', level: 2, tools: false };
const AV = { 'ayvo-auto': true, 'ayvo-impuls': true, 'ayvo-fokus': true, 'ayvo-atlas': true, image: true }; // was in der Verwaltung gerade verfügbar ist
$('#tools').addEventListener('change', (e) => { P.tools = e.target.checked; syncPick(); });
const modelName = () => MODELS.find((m) => m[0] === P.model)[1];
function syncPick() {
  const img = P.model === 'image', range = $('#effort');
  range.style.setProperty('--p', `${P.level * 25}%`); range.style.setProperty('--n', P.level / 4); range.setAttribute('aria-valuetext', LEVELS[P.level][1]);
  $('#pop-model').textContent = modelName(); $('#pop-effort').textContent = img ? `Qualität ${LEVELS[P.level][1]}` : LEVELS[P.level][1];
  $('#range-lo').textContent = img ? 'Schnell, günstig' : 'Kurz'; $('#range-hi').textContent = img ? 'Beste Qualität' : 'Gründlich';
  $('#model-label').textContent = img ? `Prisma · ${LEVELS[P.level][1]}` : `${modelName()} · ${LEVELS[P.level][1]}${P.tools ? ' · Werkzeuge' : ''}`;
  $('#tools').disabled = img;
  for (const b of $('#models').children) {
    const ok = AV[b.dataset.id]; b.disabled = !ok; b.setAttribute('aria-checked', String(b.dataset.id === P.model));
    b.lastChild.textContent = ok ? MODELS.find((m) => m[0] === b.dataset.id)[2] : 'Nicht verfügbar';
  }
  $('#send').disabled = !!S.view.job || !AV[P.model]; $('#send').classList.toggle('loading', !!S.view.job);
}
/** Verfügbarkeit aus den Einstellungen der Verwaltung übernehmen. Ist das gewählte Modell weg, wechselt die Auswahl. */
function avail(me) {
  Object.assign(AV, { 'ayvo-auto': !!me.chat, ...me.models, image: !!me.image });
  if (!AV[P.model]) P.model = AV['ayvo-auto'] ? 'ayvo-auto' : MODELS.find((m) => AV[m[0]])?.[0] ?? 'ayvo-auto';
  $('#notice').hidden = !!me.chat || !!me.image;
  if (!$('#notice').hidden) $('#notice').textContent = 'Ayvo AI ist gerade nicht verfügbar. Bitte versuch es später noch einmal.';
  syncPick();
}
for (const [id, name, sub] of MODELS) {
  const b = el('button', 'ai-opt'); b.type = 'button'; b.dataset.id = id; b.setAttribute('role', 'radio');
  b.append(el('span', '', name), el('small', '', sub)); b.addEventListener('click', () => { P.model = id; syncPick(); }); $('#models').append(b);
}
$('#effort').addEventListener('input', (e) => { P.level = Number(e.target.value); syncPick(); });
const pop = (open) => { $('#model-pop').hidden = !open; $('#model-btn').setAttribute('aria-expanded', String(open)); };
$('#model-btn').addEventListener('click', (e) => { e.stopPropagation(); pop($('#model-pop').hidden); call('me').then(avail).catch(() => {}); });
document.addEventListener('click', (e) => { if (!e.target.closest('.ai-model')) pop(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { pop(false); $('#model-btn').focus(); } });
syncPick();
// [Vorschlag, Linien-Symbol]
const IDEAS = [
  ['Schreib eine freundliche Ankündigung für ein Update', '<path d="M4 10v4a1 1 0 0 0 1 1h2l9 4V5L7 9H5a1 1 0 0 0-1 1Z"/><path d="M20 10v4"/>'],
  ['Erkläre mir Home Assistant in drei Sätzen', '<path d="m3 11 9-7 9 7"/><path d="M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9"/>'],
  ['Gib mir Ideen für einen Discord-Event', '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/>'],
  ['Verbessere diesen Text für mich', '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17Z"/><path d="M14 8l3 3"/>'],
];
const line = (paths) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v); s.innerHTML = paths; return s; };
let who = '';
function empty() {
  const d = el('div', 'ai-empty'), chips = $('#chips');
  chips.replaceChildren(...IDEAS.map(([t, ic]) => { const b = el('button'); b.type = 'button'; b.append(line(ic), el('span', '', t)); b.addEventListener('click', () => { input.value = t; input.dispatchEvent(new Event('input')); input.focus(); }); return b; }));
  d.append(el('strong', '', who ? `Hallo ${who}, wobei kann ich helfen?` : 'Wobei kann ich helfen?'));
  $('#log').replaceChildren(d); $('#title').textContent = 'Neuer Chat'; main.classList.add('empty'); chips.hidden = !$('#limit').hidden;
}
let listNo = 0;
async function loadChats() {
  const no = ++listNo, list = await call('chats'), ul = $('#chats');
  if (no !== listNo) return; // eine neuere Liste ist schon unterwegs
  ul.replaceChildren(...list.map((c, n) => {
    const li = el('li'); li.style.setProperty('--i', n); if (c.id === S.view.id) li.setAttribute('aria-current', 'true');
    const open = el('button', '', c.title); open.type = 'button'; open.addEventListener('click', () => openChat(c.id));
    if (c.running) { li.classList.add('running'); open.append(el('span', 'sr-only', ', antwortet gerade')); } else if (S.fresh.has(c.id)) { li.classList.add('fresh'); open.append(el('span', 'sr-only', ', neue Antwort')); }
    const del = el('button', 'del'); del.append(line('<path d="M6 6l12 12M18 6 6 18"/>')); del.type = 'button'; del.setAttribute('aria-label', `Chat „${c.title}“ löschen`);
    del.addEventListener('click', async () => { if (!confirm('Diesen Chat löschen?')) return; await call('delete', { id: c.id }); S.fresh.delete(c.id); li.classList.add('out'); await new Promise((r) => setTimeout(r, calm ? 0 : 340)); if (S.view.id === c.id) newChat(); else li.remove(); });
    li.append(open, del); return li;
  }));
  $('#menu').classList.toggle('fresh', S.fresh.size > 0);
}
/** Wartepunkte mit Sekunden, solange dieser Chat offen ist und antwortet. */
function waiting(job) {
  const wait = add('bot wait', '');
  const tick = setInterval(() => { if (!wait.isConnected) return clearInterval(tick); const s = Math.floor((Date.now() - job.t0) / 1000); if (s >= 2) wait.querySelector('p').dataset.t = `${s} s`; }, 1000);
  return wait;
}
let openNo = 0;
async function openChat(id) {
  const no = ++openNo;
  let c; try { c = await call(`chat/${id}`); } catch (err) { if (no === openNo) { side(false); toast(err.message); loadChats(); } return; }
  if (no !== openNo) return; // inzwischen wurde ein anderer Chat geöffnet
  const mine = S.live.get(id);
  S.view = mine ?? { id, job: null }; S.fresh.delete(id);
  $('#log').replaceChildren(); $('#title').textContent = c.title;
  c.msgs.forEach((m, n) => add(m.role === 'user' ? 'user' : 'bot', m.content, S.images.get(`${id}:${n}`), false, null, m.role === 'user' ? null : m));
  if (mine && !c.pending) mine.job = null; // Antwort ist schon da, die Anfrage kommt gleich zurück
  if (c.pending) { S.view.job ??= { text: c.pending, t0: Date.now() }; add('user', c.pending); waiting(S.view.job); if (!mine) poll(S.view); }
  side(false); syncPick(); loadChats();
}
/** Nach dem Neuladen oder von einem anderen Gerät: nachsehen, bis die laufende Antwort da ist. */
async function poll(v) {
  while (S.view === v) {
    await new Promise((r) => setTimeout(r, 2000));
    if (S.view !== v) return;
    const c = await call(`chat/${v.id}`).catch((err) => (err.status === 404 ? { gone: true } : { pending: true }));
    if (S.view !== v) return;
    if (c.gone) { newChat(); toast('Diese Frage ließ sich nicht beantworten. Bitte stell sie noch einmal.'); return; }
    if (!c.pending) return openChat(v.id);
  }
}
let toastTimer = 0;
function toast(text) { const n = $('#toast'); n.textContent = text; n.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { n.hidden = true; }, 7000); }
function newChat() { openNo++; S.view = { id: null, job: null }; empty(); side(false); syncPick(); $('#input').focus(); loadChats(); }
async function init() {
  const q = new URLSearchParams(location.search);
  let me;
  try { me = await call('me'); } catch { me = { loggedIn: false }; }
  if (!me.loggedIn) {
    $('#v-login').hidden = false;
    if (q.get('fehler')) { const e = $('#login-err'); e.hidden = false; e.textContent = q.get('fehler') === 'server' ? 'Du bist nicht auf dem Ayvo-Discord-Server.' : 'Die Anmeldung hat nicht geklappt. Bitte versuch es noch einmal.'; }
    return;
  }
  if (location.pathname !== '/') history.replaceState(null, '', '/');
  $('#v-app').hidden = false; $('#me-name').textContent = me.name; if (me.avatar) $('#me-av').src = me.avatar; else $('#me-av').hidden = true;
  who = String(me.name).split(' ')[0]; meter(me.used, me.limit); S.ready = me.chat; $('#tools-row').hidden = !me.tools; avail(me);
  empty(); limitState(me); loadChats();
}
$('#new').addEventListener('click', newChat);
function side(open) { $('#side').classList.toggle('open', open); $('#scrim').hidden = !open; $('#menu').setAttribute('aria-expanded', String(open)); }
$('#menu').addEventListener('click', () => side(!$('#side').classList.contains('open')));
$('#scrim').addEventListener('click', () => side(false));
addEventListener('keydown', (e) => { if (e.key === 'Escape') side(false); });
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#form').requestSubmit(); } });
input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 160)}px`; });
const newId = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('');
$('#form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim(), v = S.view, first = !v.id; if (!text || v.job) return;
  const id = v.id ?? newId(), job = { text, t0: Date.now() }, open = () => S.view === v;
  v.id = id; v.job = job; S.live.set(id, v); input.value = ''; input.style.height = 'auto'; syncPick();
  add('user', text); waiting(job); if (first) $('#title').textContent = text.slice(0, 48);
  const req = call('send', { ...(first ? { newId: id } : { chatId: id }), text, mode: P.model === 'image' ? 'image' : 'chat', model: P.model, effort: LEVELS[P.level][0], tools: P.tools });
  if (first) setTimeout(loadChats, 250); // zeigt den neuen Chat gleich in der Liste
  const end = () => { v.job = null; S.live.delete(id); if (open()) { $('#log .wait')?.remove(); syncPick(); } };
  try {
    const r = await req, seen = open() && !!v.job; // hat jemand den fertigen Chat gerade geöffnet, steht die Antwort schon da
    if (r.image) S.images.set(`${id}:${r.count - 1}`, r.image);
    end(); meter(r.used, r.limit); limitState({ ...r });
    if (!open()) { S.fresh.add(id); loadChats(); return; }
    loadChats();
    if (seen) await add('bot', r.content, r.image, true, r.steps, r);
    if (open()) input.focus();
  } catch (err) {
    end();
    if (open()) { add('bot err', err.message); if (first) v.id = null; input.focus(); } else toast(`„${text.slice(0, 40)}${text.length > 40 ? ' …' : ''}“: ${err.message}`);
    loadChats();
    if (err.data?.limitReached) call('me').then((x) => { meter(x.used, x.limit); limitState({ ...x, used: x.limit || x.used, limit: x.limit || 1 }); }).catch(() => {});
  }
});
init();
