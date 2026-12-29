// Builds the live pressings from the concert log, the clips matched in match.mjs
// and Last.fm. One artist per show becomes one track.
//   node scripts/vinyl/live.mjs
import fs from 'node:fs';
import sharp from 'sharp';
import { parse } from './csv.mjs';
import { contactSheet } from './sheet.mjs';
import { album, clipName, convert, entries, extract, footage, home, sourceKey, still } from './footage.mjs';

const { shows } = album;
const { picks, tags, venues, turns = {}, saw = {}, acts = {} } = JSON.parse(fs.readFileSync('scripts/vinyl/matches.json', 'utf8'));
const clips = home + '/clips';
const key = s => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}$]/gu, '');
const plays = new Map();
for (const r of parse(fs.readFileSync('gallery/lastfm.csv', 'utf8'))) plays.set(key(r.artist), (plays.get(key(r.artist)) ?? 0) + 1);

// Artists I added by hand, mostly openers the log never heard of. Lineups run
// from the last act of the night back to the first.
for (const [id, names] of Object.entries(acts)) shows[id].lineup.push(...names.map(artist => ({ artist, setlist: [], saw_reason: 'Added by me' })));

// The log is wider than what I saw: acts only found on a published setlist stay
// out until I say I saw them, and so does anyone I say I missed.
const went = (id, l) => saw[id + '|' + l.artist] ?? (!/not in your lineup/.test(l.saw_reason) || Object.values(footage).some(v => String(v.show) === id && tags[v.photos_id] === l.artist));
for (const [id, s] of Object.entries(shows)) s.lineup = s.lineup.filter(l => went(id, l));

const families = {
  'Hip hop': ['hip hop', 'drill', 'pop rap', 'trap', 'cloud rap', 'lo-fi hip hop', 'dark plugg'],
  Electronic: ['electronic', 'uk garage', 'dance', 'edm', 'tech house', 'dubstep', 'house', 'techno', 'drum and bass', 'riddim dubstep', 'electroclash', 'alternative dance', 'electro house', 'hyperpop', 'digicore', 'dancehall', 'hardcore'],
  Pop: ['pop', 'electropop', 'alternative pop', 'indie pop', 'bedroom pop', 'j-pop'],
  'K-pop': ['k-pop'],
  'R&B': ['r&b', 'contemporary r&b'],
  'Rock & indie': ['alternative rock', 'alternative', 'indie rock', 'rock', 'indie folk', 'post-hardcore', 'shoegaze', 'emo', 'singer-songwriter'],
  Latin: ['latin', 'música mexicana'],
};
const familyOf = genre => {
  const found = Object.keys(families).find(f => families[f].includes(genre));
  if (!found) throw new Error('No family for genre ' + genre);
  return found;
};
// A TikTok belongs to an act when it uses footage from that night and its
// caption names that act and nobody else on the bill.
const compact = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n);
function postOf(s, artist) {
  const named = p => s.lineup.filter(l => key(p.caption).includes(key(l.artist))).map(l => l.artist);
  const best = s.tiktok_posts.filter(p => p.how === 'same footage' && named(p).join() === artist).sort((a, b) => b.views - a.views)[0];
  return best && { url: best.url, views: compact(best.views) };
}

const P = (kind, colors, opacity = 1, name) => ({ kind, colors, opacity, name });
// Festivals get a record each. Everything else is filed by the room it was in.
const plan = [
  { id: 'gov-ball-2023', group: 'festival', title: 'Gov Ball 2023', still: 'night-230609', focus: 0.47, paper: '#ffd9a0', ink: '#c8341a',
    pressing: P('splatter', ['#ff6a2b', '#1c3fae', '#fff0cf'], .9, 'Sunset with cobalt and cream splatter'), sides: [[1], [2, 4]] },
  { id: 'gov-ball-2024', group: 'festival', title: 'Gov Ball 2024', still: 'night-240607', focus: 0.5, paper: '#bfe2ef', ink: '#c72d6b',
    pressing: P('split', ['#ff86b0', '#54b4e0'], 1, 'Pink and sky split'), sides: [[15, 16], [17]] },
  { id: 'breakaway-2025', group: 'festival', title: 'Breakaway 2025', still: 'excision-250913', focus: 0.52, paper: '#d8ff7a', ink: '#47209c',
    pressing: P('splatter', ['#b7f03a', '#6a2ad0', '#18112e'], .88, 'Neon with violet splatter'), sides: [[26], [27]] },
  { id: 'project-glow-2026', group: 'festival', title: 'Project GLOW 2026', still: 'ninajirachi-260531', focus: 0.36, paper: '#f1ffb0', ink: '#0b6d5a',
    pressing: P('burst', ['#d9ff4d', '#0fb07a'], .84, 'Glow-stick burst'), sides: [[38], [40]] },
  { id: 'gov-ball-2026', group: 'festival', title: 'Gov Ball 2026', still: 'jane-remover-260606', focus: 0.44, paper: '#ffe27a', ink: '#1b4c9c',
    pressing: P('swirl', ['#ffcf33', '#ff6138', '#2d62c9'], 1, 'Tri-colour smear'), sides: [[44], [45], [46]] },
  { id: 'franklin', group: 'venue', title: 'Franklin Music Hall', print: ['Franklin', 'Music Hall'], still: 'night-241021', focus: 0.38, paper: '#a9b8ff', ink: '#17186b',
    pressing: P('picture', ['#17186b'], 1, 'Picture disc'), sides: [[9, 18, 19, 20], [22, 25, 29, 31]] },
  { id: 'fillmore', group: 'venue', title: 'The Fillmore', print: ['The', 'Fillmore'], still: 'osamason-251109', focus: 0.45, paper: '#f7cfd6', ink: '#7c2440',
    pressing: P('marble', ['#f6dfe2', '#ee9db1', '#d6637f'], 1, 'Strawberry milk marble'), sides: [[7, 11, 28, 30], [33, 48, 49, 50, 51, 56]] },
  { id: 'union-transfer', group: 'venue', title: 'Union Transfer', print: ['Union', 'Transfer'], still: 'saba-250614', focus: 0.38, paper: '#efe9dc', ink: '#191919',
    pressing: P('smash', ['#d5151f', '#101012'], 1, 'Red and black smash'), sides: [[24, 54, 57], [58, 60]] },
  { id: 'tla', group: 'venue', title: 'Theatre of Living Arts', print: ['Theatre of', 'Living Arts'], still: 'nate-sib-260916', focus: 0.42, paper: '#cfe8d2', ink: '#143d2c',
    pressing: P('smoke', ['#1f7a52', '#06170f', '#7fd0a0'], .84, 'Bottle green smoke'), sides: [[12, 13, 14, 21], [35, 37, 53]] },
  { id: 'clubs', group: 'venue', title: 'Clubs & Theaters', print: ['Clubs &', 'Theaters'], still: 'slayr-260901', focus: 0.42, paper: '#d5dae2', ink: '#1c2230',
    pressing: P('galaxy', ['#1b2140', '#7c8fd0', '#e6e9f5'], 1, 'Midnight galaxy'), sides: [[6, 1001, 1002], [32, 52, 59]] },
  { id: 'arenas', group: 'venue', title: 'Arenas & Stadiums', print: ['Arenas &', 'Stadiums'], still: 'travis-scott-231210', focus: 0.42, paper: '#e9c9b4', ink: '#6d1019',
    pressing: P('smoke', ['#8f1420', '#1b0507', '#b8303a'], .84, 'Oxblood smoke'), sides: [[8, 10, 23], [34, 36, 55]] },
];
// Every record plays from my newest night back to my oldest, and the newest
// festival stands at the front of the crate. Catalogue numbers stay put.
plan.forEach((p, n) => { p.number = n + 1; });
const newest = (a, b) => shows[b].date.localeCompare(shows[a].date);
for (const p of plan) p.sides = p.sides.map(ids => ids.sort(newest)).sort((a, b) => newest(a[0], b[0]));
plan.sort((a, b) => a.group === 'festival' && b.group === 'festival' ? newest(a.sides[0][0], b.sides[0][0]) : 0);
const yearsOf = p => {
  const y = p.sides.flat().map(id => +shows[id].date.slice(0, 4)), a = Math.min(...y), b = Math.max(...y);
  return a === b ? String(a) : a + '–' + String(b).slice(2);
};
const covered = plan.flatMap(p => p.sides.flat());
const missing = Object.keys(shows).filter(id => !covered.includes(+id));
if (missing.length || new Set(covered).size !== covered.length) throw new Error('Shows not pressed exactly once: ' + missing);

const seen = {};
for (const s of Object.values(shows)) for (const { artist } of s.lineup) seen[key(artist)] = (seen[key(artist)] ?? 0) + 1;
// Cut each matched clip once, and again only if the match or start point changes.
const madeFile = clips + '/made.json', made = JSON.parse(fs.readFileSync(madeFile, 'utf8'));
const sources = JSON.parse(fs.readFileSync(home + '/sources.json', 'utf8'));
const jobs = [];
const clip = (id, artist) => {
  const pick = picks[id + '|' + artist];
  if (!pick || tags[pick.id] !== artist) return;
  const name = clipName(artist, shows[id].date), old = made[name];
  if (!fs.existsSync(`${clips}/${name}.mp4`) || old?.id !== pick.id || Math.abs(old.from - pick.from) > .05 || (old.turn ?? 0) !== (turns[pick.id] ?? 0)) jobs.push({ name, pick });
  used.add(name);
  return name;
};
const used = new Set();
const records = plan.map((p, n) => ({
  id: p.id, number: p.number, group: p.group, title: p.title, years: yearsOf(p), nights: p.sides.flat().length, pressing: { ...p.pressing, ...(p.pressing.kind === 'picture' && { image: `/vinyl/live/${p.id}-disc.webp` }) },
  ink: p.ink, paper: p.paper,
  sides: p.sides.map((ids, i) => ({ name: 'ABC'[i], tracks: ids.flatMap(id => {
    const s = shows[id];
    return s.lineup.map(l => ({
        title: l.artist, date: s.date, venue: s.venue ?? (venues[id] || undefined), city: s.city, tour: l.tour ?? s.tour ?? undefined,
        stage: l.stage?.replace(/ \(.*/, '').replace(/ Stage$/, ''), start: l.set_start ?? undefined,
        genre: l.genre && l.genre_sure ? l.genre : undefined, family: l.genre && l.genre_sure ? familyOf(l.genre) : undefined, post: postOf(s, l.artist),
        songs: l.setlist.length || undefined, opener: l.setlist[0], closer: l.setlist.length > 1 ? l.setlist.at(-1) : undefined, setlist: l.setlist.length ? l.setlist_source : undefined,
        plays: plays.get(key(l.artist)), times: seen[key(l.artist)] > 1 ? seen[key(l.artist)] : undefined,
        clip: clip(id, l.artist),
      }));
  }) })),
}));
let left = jobs.length;
if (left) console.log('Cutting', left, left === 1 ? 'clip' : 'clips');
async function cut({ name, pick }, n) {
  const src = `${home}/cut-${n}.mov`, source = sources[pick.id], { seconds, hdr } = source;
  try {
    await extract(source, src);
    const from = Math.max(0, Math.min(pick.from, seconds - 3)), length = Math.min(9, seconds - from);
    await convert(src, `${clips}/${name}.mp4`, { hdr, from, length, turn: turns[pick.id] });
    still(`${clips}/${name}.mp4`, `${clips}/${name}.jpg`, length * .4);
    made[name] = { ...pick, turn: turns[pick.id] };
    fs.writeFileSync(madeFile, JSON.stringify(made, null, 1));
  } finally { fs.rmSync(src, { force: true }); }
  console.log(name, --left, 'left');
}
// The largest files go one at a time, so a nearly full disk can still hold them.
if (left) {
  const bytes = new Map(entries().map(f => [sourceKey(f), f.bytes])), big = j => bytes.get(sourceKey(sources[j.pick.id])) > 3e8;
  for (const job of jobs.filter(big)) await cut(job, 0);
  const rest = jobs.filter(j => !big(j));
  await Promise.all([0, 1, 2].map(async n => { let job; while ((job = rest.shift())) await cut(job, n); }));
}
for (const t of records.flatMap(r => r.sides.flatMap(s => s.tracks))) if (t.clip) {
  const { width, height } = await sharp(`${clips}/${t.clip}.jpg`).metadata();
  if (width > height) t.wide = true;
}
const web = 'public/vinyl/live';
fs.mkdirSync(web, { recursive: true });
// The running site can briefly hold a file open on Windows.
async function patiently(work) {
  for (let i = 0; ; i++) try { return await work(); } catch (e) { if (i === 8) throw e; await new Promise(r => setTimeout(r, 250)); }
}
const fresh = (from, to) => fs.existsSync(to) && fs.statSync(to).mtimeMs >= fs.statSync(from).mtimeMs;
for (const name of used) {
  const from = `${clips}/${name}`, to = `${web}/${name}`;
  if (!fresh(from + '.mp4', to + '.mp4') || fs.statSync(from + '.mp4').size !== fs.statSync(to + '.mp4').size) await patiently(() => {
    fs.copyFileSync(from + '.mp4', to + '.mp4');
    fs.utimesSync(to + '.mp4', new Date(), new Date());
  });
  if (!fresh(from + '.jpg', to + '.webp')) await patiently(() => sharp(from + '.jpg').webp({ quality: 74 }).toFile(to + '.webp'));
}
const keep = new Set([...used].flatMap(n => [n + '.mp4', n + '.webp']).concat(plan.flatMap(p => [p.id + '.webp', p.id + '-disc.webp']), ['covers.webp']));
for (const f of fs.readdirSync(web)) if (!keep.has(f)) await patiently(() => fs.rmSync(`${web}/${f}`));

// Two-colour halftone sleeves, so very different nights read as one series.
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
async function halftone(p, size, pitch, height = size) {
  const w = Math.ceil(size / pitch) * 4, h = Math.ceil(w * height / size);
  const still = sharp(`${clips}/${p.still}.jpg`);
  const meta = await still.metadata();
  const tall = Math.min(meta.height, Math.round(meta.width * height / size));
  const top = Math.round(Math.min(meta.height - tall, Math.max(0, meta.height * p.focus - tall / 2)));
  const rgb = await still.extract({ left: 0, top, width: meta.width, height: tall }).resize(w, h, { fit: 'cover' })
    .removeAlpha().raw().toBuffer();
  // Brightest channel, not luma: saturated blue stage light would print black.
  const peak = Array.from({ length: w * h }, (_, i) => Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]));
  const order = [...peak].sort((a, b) => a - b), lo = order[Math.floor(w * h * .02)], hi = order[Math.floor(w * h * .98)];
  const raw = peak.map(v => 255 * Math.min(1, Math.max(0, (v - lo) / (hi - lo))) ** 1.15);
  const [a, b] = [hex(p.paper), hex(p.ink)], out = Buffer.alloc(size * height * 3);
  const c = Math.cos(.4), s = Math.sin(.4);
  for (let y = 0; y < height; y++) for (let x = 0; x < size; x++) {
    const u = (x * c + y * s) / pitch, v = (y * c - x * s) / pitch;
    const cu = Math.floor(u) + .5, cv = Math.floor(v) + .5;
    const px = (cu * c - cv * s) * pitch, py = (cu * s + cv * c) * pitch;
    const at = (Math.min(h - 1, Math.max(0, Math.round(py / size * w))) * w + Math.min(w - 1, Math.max(0, Math.round(px / size * w))));
    const r = Math.sqrt(1 - raw[at] / 255) * .74, d = Math.hypot(u - cu, v - cv);
    const k = Math.min(1, Math.max(0, (r - d) * pitch * .9 + .5));
    for (let i = 0; i < 3; i++) out[(y * size + x) * 3 + i] = a[i] + (b[i] - a[i]) * k;
  }
  return sharp(out, { raw: { width: size, height, channels: 3 } });
}
const S = 1000, esc = t => t.replace(/&/g, '&amp;');
for (const [n, p] of plan.entries()) {
  const years = yearsOf(p), lines = p.print ?? [p.title.slice(0, -5)];
  const size = Math.min(lines.length > 1 ? 114 : 205, 1480 / Math.max(...lines.map(l => l.length)));
  const acts = records[n].sides.reduce((a, s) => a + s.tracks.length, 0);
  const type = Buffer.from(`<svg width="${S}" height="${S}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${S}" height="${S * .3}" fill="${p.ink}"/>
    ${lines.map((l, i) => `<text x="40" y="${S * .3 - 40 - (lines.length - 1 - i) * size * .88}" font-family="Georgia" font-style="italic" font-weight="bold" font-size="${size}" letter-spacing="${-size * .055}" fill="${p.paper}">${esc(l)}</text>`).join('')}
    <g font-family="Courier New" font-weight="bold" font-size="24" letter-spacing="2" fill="${p.paper}">
      <text x="44" y="52">BG–LIVE ${String(p.number).padStart(2, '0')}</text><text x="${S - 44}" y="52" text-anchor="end">BRYAN GAN</text></g>
    <rect x="${S - 130 - years.length * 59}" y="${S - 150}" width="${130 + years.length * 59}" height="150" fill="${p.ink}"/>
    <text x="${S - 40}" y="${S - 40}" text-anchor="end" font-family="Georgia" font-style="italic" font-weight="bold" font-size="112" letter-spacing="-6" fill="${p.paper}">${years}</text>
    <rect y="${S - 60}" width="250" height="60" fill="${p.ink}"/>
    <text x="44" y="${S - 22}" font-family="Courier New" font-weight="bold" font-size="24" letter-spacing="2" fill="${p.paper}">${acts} ACTS</text></svg>`);
  const print = await (await halftone(p, S, 9, S * .7)).png().toBuffer();
  await sharp({ create: { width: S, height: S, channels: 3, background: p.ink } }).composite([{ input: print, left: 0, top: S * .3 }, { input: type }]).webp({ quality: 86 }).toFile(`public/vinyl/live/${p.id}.webp`);
  if (p.pressing.kind === 'picture') await (await halftone(p, S, 8)).webp({ quality: 86 }).toFile(`public/vinyl/live/${p.id}-disc.webp`);
}
await contactSheet(plan.map(p => `${web}/${p.id}.webp`), `${web}/covers.webp`);
fs.writeFileSync('src/components/vinyl/data/live.json', JSON.stringify(records, null, 1) + '\n');
const all = records.flatMap(r => r.sides.flatMap(s => s.tracks));
console.log(Object.keys(shows).length, 'shows', all.length, 'tracks', Object.keys(seen).length, 'artists', used.size, 'matched clips');
for (const r of records) console.log(r.title, r.sides.map(s => s.name + s.tracks.length).join(' '));
