// Turns a Discogs collection export into public/vinyl/collection.json + covers.
//   node scripts/vinyl/collection.mjs <discogs.csv> <cache dir> [token file] [lastfm.csv]
// The token (discogs.com/settings/developers) is only needed for releases that
// are not cached yet.
import fs from 'node:fs';
import sharp from 'sharp';
import { parse } from './csv.mjs';
import { pressing } from './pressings.mjs';

const [csv, cache, tokenFile, lastfm] = process.argv.slice(2);
const rows = parse(fs.readFileSync(csv, 'utf8'));
fs.mkdirSync(cache + '/rel', { recursive: true });
fs.mkdirSync(cache + '/img', { recursive: true });
const headers = { 'User-Agent': 'VinylCrate/1.0' };
for (const { release_id: id } of rows) {
  const file = `${cache}/rel/${id}.json`, image = `${cache}/img/${id}.jpg`;
  if (!fs.existsSync(file)) {
    const auth = { ...headers, Authorization: 'Discogs token=' + fs.readFileSync(tokenFile, 'utf8').trim() };
    const res = await fetch('https://api.discogs.com/releases/' + id, { headers: auth });
    if (!res.ok) throw new Error(`Release ${id}: ${res.status}`);
    fs.writeFileSync(file, await res.text());
    await new Promise(r => setTimeout(r, 1050));
  }
  if (!fs.existsSync(image)) {
    const { images = [] } = JSON.parse(fs.readFileSync(file, 'utf8'));
    const pick = images.find(i => i.type === 'primary') ?? images[0];
    if (pick) fs.writeFileSync(image, Buffer.from(await (await fetch(pick.uri, { headers })).arrayBuffer()));
  }
}

const key = s => s.toLowerCase().normalize('NFKD').replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^\p{L}\p{N}]/gu, '');
const albumPlays = new Map();
if (lastfm) for (const r of parse(fs.readFileSync(lastfm, 'utf8'))) {
  const k = key(r.album);
  if (k) (albumPlays.get(k) ?? albumPlays.set(k, []).get(k)).push(key(r.artist));
}
const clean = s => s.replace(/\s\(\d+\)$/, '').trim();
const out = [];
for (const row of rows) {
  const r = JSON.parse(fs.readFileSync(`${cache}/rel/${row.release_id}.json`, 'utf8'));
  const vinyl = r.formats.filter(f => f.name === 'Vinyl');
  const text = vinyl[0]?.text ?? '';
  const descriptions = vinyl.flatMap(f => f.descriptions ?? []);
  const sides = {};
  for (const t of r.tracklist.flatMap(t => t.type_ === 'index' ? t.sub_tracks ?? [] : [t])) {
    if (t.type_ && t.type_ !== 'track') continue;
    const side = t.position?.match(/^(?:LP\d+-?)?([A-Z])(?![A-Z])/i)?.[1]?.toUpperCase() ?? '?';
    (sides[side] ??= []).push(t.title.trim());
  }
  // Releases without side letters still need somewhere to put the needle.
  if (sides['?']) {
    const all = Object.values(sides).flat(), n = 2 * (+vinyl[0]?.qty || 1), per = Math.ceil(all.length / n);
    for (const k of Object.keys(sides)) delete sides[k];
    for (let i = 0; i * per < all.length; i++) sides[String.fromCharCode(65 + i)] = all.slice(i * per, i * per + per);
  }
  const cover = sharp(`${cache}/img/${row.release_id}.jpg`);
  const { width, height } = await cover.metadata();
  const square = Math.abs(width / height - 1) < .06 ? 'fill' : 'cover';
  await cover.clone().resize(640, 640, { fit: square }).webp({ quality: 82 }).toFile(`public/vinyl/covers/${r.id}.webp`);
  // Spine colour: the left edge of the sleeve.
  const px = await cover.clone().resize(24, 24, { fit: square }).removeAlpha().raw().toBuffer();
  const edge = [0, 1, 2].map(c => Math.round(Array.from({ length: 24 }, (_, y) => px[y * 72 + c]).reduce((a, b) => a + b) / 24));
  const artist = r.artists.map((a, i) => clean(a.name) + (i < r.artists.length - 1 ? (a.join === ',' ? ', ' : ` ${a.join || '&'} `) : '')).join('');
  out.push({
    id: String(r.id), artist, title: r.title.trim(), year: r.year || +row.Released || null,
    label: clean(r.labels?.[0]?.name ?? ''), country: r.country ?? '',
    edition: text.replace(/\*$/, '').trim(), discs: vinyl.reduce((n, f) => n + (+f.qty || 1), 0),
    size: descriptions.includes('7"') && !descriptions.includes('LP') ? 7 : 12,
    heart: descriptions.includes('Shape') || undefined,
    signed: /signed/i.test(row['Collection Notes']) || undefined,
    added: row['Date Added'].slice(0, 10), edge: '#' + edge.map(v => v.toString(16).padStart(2, '0')).join(''),
    pressing: pressing(r.id, text), url: r.uri,
    // Scrobbles often credit features, so match on any one of the album's artists.
    plays: (albumPlays.get(key(r.title)) ?? []).filter(p => r.artists.some(a => p.includes(key(clean(a.name))) || key(clean(a.name)).includes(p))).length,
    sides: Object.entries(sides).sort(([a], [b]) => a.localeCompare(b)).map(([name, tracks]) => ({ name, tracks })),
  });
}
const by = r => r.artist.replace(/^the /i, '').toLowerCase();
out.sort((a, b) => by(a).localeCompare(by(b)) || a.year - b.year || a.title.localeCompare(b.title));
fs.writeFileSync('public/vinyl/collection.json', JSON.stringify(out));
console.log(out.length, 'records', out.filter(r => r.pressing.colors[0] !== '#0c0c0e').length, 'coloured', out.filter(r => r.plays).length, 'with plays');
