// Makes a small full-length preview of every concert video for the matcher, and
// tags the ones the concert log is certain about.
//   node scripts/vinyl/previews.mjs
import fs from 'node:fs';
import path from 'node:path';
import { convert, entries, extract, footage, home, probe, sourceKey, still } from './footage.mjs';

const stem = f => path.basename(f).replace(/\.\w+$/, ''), base = f => stem(f).replace(/-\d+$/, '');
fs.mkdirSync(`${home}/previews`, { recursive: true });
const mapFile = `${home}/sources.json`;
const map = fs.existsSync(mapFile) ? JSON.parse(fs.readFileSync(mapFile, 'utf8')) : {};
const done = new Set(Object.values(map).map(sourceKey));
const files = entries(), stills = new Set(files.filter(f => /\.heic$/i.test(f.entry)).map(f => f.zip + stem(f.entry)));
const queue = files.filter(f => /\.(mov|mp4)$/i.test(f.entry) && !done.has(sourceKey(f))).sort((a, b) => b.bytes - a.bytes);
const lost = [];
async function one(file, n) {
  const src = `${home}/source-${n}.mov`;
  try {
    await extract(file, src);
    const info = probe(src), photo = stills.has(file.zip + stem(file.entry)) && info.seconds < 4;
    const length = v => v.kind === 'photo' ? (photo ? 0 : 99) : photo ? 99 : Math.min(Math.abs(info.seconds - v.seconds), v.edited_seconds ? Math.abs(info.seconds - v.edited_seconds) : 99);
    const v = footage.filter(v => !map[v.photos_id] && base(v.filename) === base(file.entry) && length(v) < .4).sort((a, b) => length(a) - length(b))[0];
    if (!v) return void lost.push(`${file.entry} ${info.seconds}s`);
    map[v.photos_id] = { zip: file.zip, entry: file.entry, ...info };
    const out = `${home}/previews/${v.photos_id}`;
    await convert(src, out + '.mp4', { hdr: info.hdr, short: 360, fps: 24, crf: 30, rate: 700, preset: 'veryfast' });
    still(out + '.mp4', out + '.jpg', info.seconds * .4);
    fs.writeFileSync(mapFile, JSON.stringify(map, null, 1));
  } catch (e) { lost.push(file.entry + ' ' + e.message); }
  finally { fs.rmSync(src, { force: true }); }
}
// The largest files go one at a time, so a nearly full disk can still hold them.
while (queue[0]?.bytes > 3e8) await one(queue.shift(), 0);
await Promise.all([0, 1, 2, 3].map(async n => { let f; while ((f = queue.shift())) { await one(f, n); if (queue.length % 20 === 0) console.log(queue.length, 'left'); } }));

const matchFile = 'scripts/vinyl/matches.json', matches = JSON.parse(fs.readFileSync(matchFile, 'utf8'));
let named = 0;
for (const v of [...footage].sort((a, b) => (a.rank ?? 9) - (b.rank ?? 9))) {
  if (v.status !== 'confirmed' || !v.artist || !map[v.photos_id] || v.photos_id in matches.tags) continue;
  matches.tags[v.photos_id] = v.artist;
  matches.picks[v.show + '|' + v.artist] ??= { id: v.photos_id, from: v.best_start ?? 0 };
  named++;
}
if (named) fs.writeFileSync(matchFile, JSON.stringify(matches, null, 1) + '\n');
console.log(Object.keys(map).length, 'of', footage.length, 'ready,', named, 'tagged from the log');
if (lost.length) console.log('Unmatched:\n' + lost.join('\n'));
