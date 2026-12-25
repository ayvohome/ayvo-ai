// Kleiner Webserver dieser Domain, ohne Abhängigkeiten.
// Seiten und Dateien kommen aus public/ (Zuordnung in site.json). Alles andere (Anmeldung, /api, Uploads, WebSocket) geht an den Ayvo-Bot,
// der Konten und Daten verwaltet. Geheimnisse gehören nicht in dieses Repository.
import http from 'node:http';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

const site = JSON.parse(readFileSync(new URL('./site.json', import.meta.url), 'utf8'));
const bot = new URL(process.env.BOT_URL || 'http://bot:3000');
const PORT = Number(process.env.PORT || 3000);
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const CSP = "default-src 'self'; img-src 'self' data: https://cdn.discordapp.com https://media.discordapp.net; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const read = (name) => readFileSync(new URL(`./public/${name}`, import.meta.url));

/** %KOPF%, %FUSS% und die Adressen aus site.json einsetzen. Kopf und Fuß zuerst, sie enthalten selbst Platzhalter. */
function page(name) {
  let html = String(read(name));
  for (const [key, file] of Object.entries(site.parts ?? {})) html = html.replaceAll(`%${key}%`, () => String(read(file)));
  for (const [key, value] of Object.entries(site.values ?? {})) html = html.replaceAll(`%${key}%`, () => value);
  return Buffer.from(html);
}
// Alles einmal beim Start laden: Fehlt eine Datei, startet der Container nicht und die bisherige Version läuft weiter.
const files = new Map(Object.entries(site.files).map(([path, name]) => [path, { type: MIME[extname(name)], body: extname(name) === '.html' ? page(name) : read(name) }]));
const patterns = (site.patterns ?? []).map(([re, path]) => [new RegExp(re), files.get(path)]);
for (const [re, f] of patterns) if (!f) throw new Error(`site.json: Muster ${re} zeigt auf keine Datei`);
const find = (path) => files.get(path) ?? patterns.find(([re]) => re.test(path))?.[1];

const hostOf = (req) => { const h = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim(); return /^[a-z0-9.:-]+$/i.test(h) ? h : 'localhost'; };
/** Kopfzeilen unverändert weitergeben (auch Host und X-Forwarded-For von Caddy), nur ohne die der einzelnen Verbindung */
const pass = ({ connection, 'keep-alive': _, ...headers }) => headers;
const upstream = (req, headers) => http.request({ hostname: bot.hostname, port: bot.port || 80, method: req.method, path: req.url, headers });

const server = http.createServer((req, res) => {
  const f = (req.method === 'GET' || req.method === 'HEAD') && find(req.url.split('?')[0]);
  if (f) {
    const html = f.type.startsWith('text/html');
    res.writeHead(200, { 'Content-Security-Policy': (html && site.csp ? site.csp : CSP).replaceAll('{host}', hostOf(req)), 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...(html && site.headers), 'Content-Type': f.type, 'Content-Length': f.body.length, 'Cache-Control': 'no-cache' });
    return res.end(req.method === 'HEAD' ? undefined : f.body);
  }
  const up = upstream(req, pass(req.headers));
  up.on('response', (r) => { res.writeHead(r.statusCode, pass(r.headers)); r.pipe(res); r.on('error', () => res.destroy()); });
  up.on('error', () => {
    if (res.headersSent) return res.destroy();
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: 'Ayvo ist gerade nicht erreichbar. Bitte versuch es gleich noch einmal.' }));
  });
  res.on('close', () => { if (!res.writableFinished) up.destroy(); });
  req.pipe(up);
});
server.requestTimeout = 0; // große Uploads (Drive) dürfen länger als fünf Minuten dauern

// WebSocket (Meet): Verbindung durchreichen
server.on('upgrade', (req, socket, head) => {
  const up = upstream(req, req.headers);
  const end = () => { socket.destroy(); up.destroy(); };
  const lines = (r) => { let s = `HTTP/1.1 ${r.statusCode} ${r.statusMessage}\r\n`; for (let i = 0; i < r.rawHeaders.length; i += 2) s += `${r.rawHeaders[i]}: ${r.rawHeaders[i + 1]}\r\n`; return `${s}\r\n`; };
  up.on('upgrade', (r, other, first) => {
    socket.write(lines(r)); if (first.length) socket.write(first); if (head.length) other.write(head);
    other.on('error', end); other.on('close', () => socket.destroy()); socket.on('close', () => other.destroy());
    other.pipe(socket).pipe(other);
  });
  up.on('response', (r) => { socket.end(`HTTP/1.1 ${r.statusCode} ${r.statusMessage}\r\nConnection: close\r\n\r\n`); r.resume(); });
  up.on('error', end); socket.on('error', end);
  up.end();
});
server.listen(PORT, () => console.log(`${site.name} läuft auf Port ${PORT}, ${files.size} Dateien, Bot: ${bot.origin}`));
process.on('SIGTERM', () => { server.close(); setTimeout(() => process.exit(0), 3000).unref(); });
