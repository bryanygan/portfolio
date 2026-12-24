// Sends the concert clips to Cloudflare R2, which keeps them out of the repo.
// Only new or changed clips go up.
//   npx wrangler login            (once)
//   npm run upload                (add --local to rehearse on this computer)
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';

const BUCKET = process.env.VIDEO_BUCKET ?? 'bryangan-media', from = 'public/vinyl/live';
const local = process.argv.includes('--local'), logFile = `gallery/match/uploaded${local ? '-local' : ''}.json`;
const log = fs.existsSync(logFile) ? JSON.parse(fs.readFileSync(logFile, 'utf8')) : {};
const jobs = fs.readdirSync(from).filter(f => f.endsWith('.mp4')).map(f => ({ f, hash: createHash('sha1').update(fs.readFileSync(`${from}/${f}`)).digest('hex') })).filter(j => log[j.f] !== j.hash);
const total = jobs.length;
let left = total, failed = 0;
console.log(total ? `Uploading ${total} clips` : 'Every clip is already up');
const put = ({ f }) => new Promise(ok => {
  const p = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'r2', 'object', 'put', `${BUCKET}/vinyl/live/${f}`, '--file', `${from}/${f}`,
    '--content-type', 'video/mp4', '--cache-control', 'public, max-age=86400', local ? '--local' : '--remote'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { said += d; });
  p.on('close', code => ok(code ? said.slice(-500) : null));
});
await Promise.all(Array.from({ length: local ? 1 : 4 }, async () => {
  let job;
  while (!failed && (job = jobs.shift())) {
    const error = await put(job);
    if (error) { failed++; console.error(job.f, error); continue; }
    log[job.f] = job.hash;
    fs.writeFileSync(logFile, JSON.stringify(log, null, 1));
    if (--left % 20 === 0) console.log(left, 'left');
  }
}));
if (failed) process.exit(1);
