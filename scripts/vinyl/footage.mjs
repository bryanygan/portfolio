// Reads concert videos out of the iCloud export and converts them for the web.
// Two ffmpeg builds: one with libplacebo for the HDR to SDR step, one with x264.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

export const home = 'gallery/match';
export const album = JSON.parse(fs.readFileSync('gallery/concert_edits_v2.json', 'utf8'));
// Everything that can be matched: videos, plus the clips and photos nobody has
// named yet. A Live Photo counts as a short video.
const photos = album.missing_artists.flatMap(m => m.photos.map(p => ({ ...p, show: m.show, artist: null, [p.status === 'confirmed' ? 'artist' : 'artist_guess']: m.artist })));
const unnamed = album.unidentified.flatMap(u => u.items.map(p => ({ ...p, show: u.show, could_be: u.could_be, question: u.question })));
export const footage = [
  ...album.videos.map(v => ({ ...v, kind: 'video', artist_guess: v.artist_guess ?? (v.status === 'likely' ? v.found_for : null) })),
  ...[...photos, ...unnamed].filter((p, i, all) => all.findIndex(q => q.photos_id === p.photos_id) === i),
];
const FIRST = 'iCloud Photos (2).zip';
const PLACEBO = process.env.FFMPEG_PLACEBO ?? `${process.env.LOCALAPPDATA}/Programs/Ultimate Vocal Remover 6/ffmpeg.exe`;
const X264 = process.env.FFMPEG_X264 ?? path.resolve(home, 'ffmpeg-x264.exe');

export const slug = s => s.normalize('NFKD').replace(/\$/g, 's').replace(/[^\w ]/g, '').trim().toLowerCase().replace(/\s+/g, '-');
export const clipName = (artist, date) => slug(artist) + '-' + date.slice(2).replace(/-/g, '');

export const entries = () => fs.readdirSync('gallery').filter(f => /^iCloud Photos.*\.zip$/.test(f)).flatMap(zip =>
  spawnSync('unzip', ['-l', 'gallery/' + zip], { encoding: 'utf8', maxBuffer: 1e8 }).stdout.split(/\r?\n/)
    .map(l => /^\s*(\d+)\s+\S+\s+\d+:\d+\s+(.+)$/.exec(l)).filter(Boolean).map(m => ({ zip, entry: m[2], bytes: +m[1] })));
export function extract({ zip = FIRST, entry }, out) {
  return new Promise((ok, no) => {
    const p = spawn('unzip', ['-p', 'gallery/' + zip, entry.replace(/([[\]*?\\])/g, '\\$1')]), file = fs.createWriteStream(out);
    p.on('error', no); file.on('error', no); file.on('finish', ok);
    p.stdout.pipe(file);
  });
}
export const sourceKey = ({ zip = FIRST, entry }) => zip + '/' + entry;
export function probe(file) {
  const said = spawnSync(PLACEBO, ['-hide_banner', '-i', file], { encoding: 'utf8' }).stderr;
  const m = said.match(/Duration: (\d+):(\d+):([\d.]+)/);
  return { seconds: m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0, hdr: /arib-std-b67|smpte2084/.test(said) };
}
// Decode and tone-map in one process, encode in the other, joined by a pipe.
export async function convert(src, out, { hdr, turn = 0, from = 0, length, short = 480, fps = 30, crf = 27, rate = 1500, preset = 'slow' }) {
  const cut = ['-ss', String(from), ...(length ? ['-t', String(length)] : [])];
  const fit = `scale='if(gt(iw,ih),-2,${short})':'if(gt(iw,ih),${short},-2)':flags=lanczos,fps=${fps},format=yuv420p,setsar=1`;
  const tone = 'libplacebo=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv:tonemapping=bt.2390:format=yuv420p,';
  const part = out + '.part.mp4';
  const read = spawn(PLACEBO, ['-v', 'error', ...(hdr ? ['-init_hw_device', 'vulkan'] : []), ...cut, '-i', src, '-an', '-vf', (hdr ? tone : '') + ({ 90: 'transpose=1,', 180: 'hflip,vflip,', 270: 'transpose=2,' }[turn] ?? '') + fit, '-f', 'yuv4mpegpipe', '-']);
  const write = spawn(X264, ['-v', 'error', '-y', '-i', '-', ...cut, '-i', src, '-map', '0:v:0', '-map', '1:a:0?', '-map_metadata', '-1', '-map_chapters', '-1',
    '-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-maxrate', rate + 'k', '-bufsize', rate * 2 + 'k', '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-c:a', 'aac', '-b:a', '96k', '-ac', '2', '-shortest', '-movflags', '+faststart', part]);
  let said = '';
  for (const p of [read, write]) p.stderr.on('data', d => { said += d; });
  write.stdin.on('error', () => {});
  read.stdout.pipe(write.stdin);
  const codes = await Promise.all([read, write].map(p => new Promise((ok, no) => { p.on('close', ok); p.on('error', no); })));
  if (codes.some(Boolean)) { fs.rmSync(part, { force: true }); throw new Error(said.slice(-400) || 'ffmpeg failed'); }
  fs.renameSync(part, out);
}
export function still(video, out, at) {
  const r = spawnSync(X264, ['-v', 'error', '-y', '-ss', String(at), '-i', video, '-frames:v', '1', '-q:v', '3', out], { encoding: 'utf8' });
  if (r.status) throw new Error(r.stderr.slice(-300));
}
