// A local page for matching concert videos to the artist on stage.
//   npm run match   (run previews.mjs once first)
import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { album, footage, home } from './footage.mjs';

const PORT = 4330, FILE = 'scripts/vinyl/matches.json';
const ids = new Set(footage.map(v => v.photos_id)), sources = JSON.parse(fs.readFileSync(`${home}/sources.json`, 'utf8'));
let build = { state: 'idle', note: '' };

const json = (res, body, status = 200) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
// The page sends back the version it loaded, so an old tab can't undo newer matches.
const version = () => String(fs.statSync(FILE).mtimeMs);
function data() {
  const videos = footage.filter(v => sources[v.photos_id]).map(v => ({
    id: v.photos_id, show: String(v.show), at: v.recorded_at, seconds: v.seconds ?? sources[v.photos_id].seconds, photo: v.kind === 'photo',
    couldBe: v.could_be, evidence: v.question ?? (v.status === 'likely' ? v.evidence : undefined), favorite: v.favorite, cut: v.my_cut, guess: v.artist_guess,
    song: v.song && { title: v.song.title, artist: v.song.artist }, summary: v.summary, start: v.best_start ?? v.moments?.[0]?.from ?? 0,
    ready: fs.existsSync(`${home}/previews/${v.photos_id}.jpg`),
  }));
  const matches = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  const shows = Object.fromEntries(Object.entries(album.shows).map(([id, s]) => [id, { date: s.date, venue: s.venue, city: s.city, event: s.event, acts: [...(matches.acts?.[id] ?? []), ...s.lineup.map(l => l.artist)],
    unsure: s.lineup.filter(l => l.saw === 'unknown').map(l => ({ act: l.artist, why: l.saw_reason, out: /not in your lineup/.test(l.saw_reason) })) }]));
  return { videos, shows, matches, version: version(), build };
}
function check(m) {
  const plain = o => o && typeof o === 'object' && !Array.isArray(o);
  if (!plain(m) || !plain(m.tags) || !plain(m.picks) || !plain(m.venues) || !plain(m.turns) || !plain(m.saw) || !plain(m.acts)) return false;
  return Object.entries(m.tags).every(([id, a]) => ids.has(id) && (a === null || typeof a === 'string'))
    && Object.values(m.picks).every(p => ids.has(p.id) && Number.isFinite(p.from))
    && Object.entries(m.turns).every(([id, t]) => ids.has(id) && [90, 180, 270].includes(t))
    && Object.entries(m.acts).every(([id, names]) => album.shows[id] && Array.isArray(names) && names.every(n => typeof n === 'string' && n.trim()))
    && Object.entries(m.saw).every(([k, v]) => album.shows[k.split('|')[0]] && typeof v === 'boolean')
    && Object.entries(m.venues).every(([id, v]) => album.shows[id] && typeof v === 'string');
}
function media(req, res, file, type) {
  const { size } = fs.statSync(file), range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let from = 0, to = size - 1;
  if (range) {
    if (range[1]) { from = +range[1]; if (range[2]) to = Math.min(to, +range[2]); } else from = Math.max(0, size - +range[2]);
    if (from > to) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
  }
  res.writeHead(range ? 206 : 200, { 'content-type': type, 'content-length': to - from + 1, 'accept-ranges': 'bytes', ...(range && { 'content-range': `bytes ${from}-${to}/${size}` }) });
  fs.createReadStream(file, { start: from, end: to }).pipe(res);
}
http.createServer((req, res) => {
  // This page can write files, so only answer to itself.
  if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) return json(res, {}, 403);
  if (req.method === 'POST') {
    if (req.headers['content-type'] !== 'application/json') return json(res, {}, 415);
    let body = '';
    req.on('data', d => { body += d; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => {
      if (req.url === '/save') {
        let next;
        try { next = JSON.parse(body); } catch { return json(res, {}, 400); }
        if (!check(next)) return json(res, {}, 400);
        if (next.version !== version()) return json(res, {}, 409);
        const sorted = { tags: next.tags, picks: next.picks, venues: next.venues, turns: next.turns, saw: next.saw, acts: next.acts };
        fs.writeFileSync(FILE + '.tmp', JSON.stringify(sorted, null, 1) + '\n');
        fs.renameSync(FILE + '.tmp', FILE);
        return json(res, { version: version() });
      }
      if (req.url === '/build') {
        if (build.state !== 'running') {
          build = { state: 'running', note: 'Starting' };
          const p = spawn(process.execPath, ['scripts/vinyl/live.mjs']);
          let said = '';
          for (const s of [p.stdout, p.stderr]) s.on('data', d => { said += d; build.note = String(d).trim().split('\n').at(-1); });
          p.on('close', code => { build = code ? { state: 'failed', note: said.slice(-600) } : { state: 'done', note: '' }; if (code) console.error(said); });
        }
        return json(res, build);
      }
      json(res, {}, 404);
    });
    return;
  }
  const url = new URL(req.url, 'http://x').pathname;
  if (url === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(fs.readFileSync('scripts/vinyl/match.html')); }
  if (url === '/data') return json(res, data());
  if (url === '/build') return json(res, build);
  const m = /^\/p\/([\w-]+)\.(mp4|jpg)$/.exec(url), file = m && `${home}/previews/${m[1]}.${m[2]}`;
  if (m && ids.has(m[1]) && fs.existsSync(file)) return media(req, res, file, m[2] === 'mp4' ? 'video/mp4' : 'image/jpeg');
  json(res, {}, 404);
}).listen(PORT, '127.0.0.1', () => console.log(`Match your videos at http://localhost:${PORT}`));
