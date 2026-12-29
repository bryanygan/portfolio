import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { LuArrowUpRight, LuPlay } from 'react-icons/lu';
import { analytics, artistCount, at, bonus, credits, desk, keepsakes, liveRecords, mostSeen, nights, profile, rotation, scrobbles } from './catalog';
import { Gallery } from './Gallery';
import { Swatch } from './Player';
import type { Ref, View } from './types';

// Phones: the 3D print is too small to read or tap there, so the same words
// come up on a sheet beneath it. Keep this in step with vinyl.css.
const small = '(max-width: 860px) and (orientation: portrait), (max-height: 520px)';
const watch = (on: () => void) => { const m = matchMedia(small); m.addEventListener('change', on); return () => m.removeEventListener('change', on); };
export const useCompact = () => useSyncExternalStore(watch, () => matchMedia(small).matches, () => false);

// Tap it, or swipe it up and down, to give the sheet more of the screen.
export function Grip() {
  const [tall, setTall] = useState(false);
  const from = useRef<number | null>(null), swiped = useRef(false), button = useRef<HTMLButtonElement>(null);
  // As on the canvas: claim the swipe, so the next tap isn't swallowed.
  useEffect(() => {
    const el = button.current!, claim = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
    el.addEventListener('touchmove', claim, { passive: false });
    return () => el.removeEventListener('touchmove', claim);
  }, []);
  return <button ref={button} className="grip" data-tall={tall} aria-label={tall ? 'Make this panel smaller' : 'Make this panel taller'} aria-expanded={tall}
    onPointerDown={e => { from.current = e.clientY; swiped.current = false; e.currentTarget.setPointerCapture(e.pointerId); }}
    onPointerMove={e => {
      if (from.current === null) return;
      const by = e.clientY - from.current;
      if (Math.abs(by) > 18) { swiped.current = true; setTall(by < 0); }
    }}
    onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}
    onClick={() => { if (!swiped.current) setTall(!tall); swiped.current = false; }} />;
}

interface Props { view: View; flipped: boolean; flip: (on: boolean) => void; play: (to: Ref) => void; go: (view: View) => void; shelf: () => void; scan: () => void }

export function Sheet({ view, flipped, flip, play, go, shelf, scan }: Props) {
  const wrap = (label: string, body: ReactNode) => <section className="panel sheet" aria-label={label} key={view}><Grip />{body}</section>;
  if (view === 'Tracklist') return wrap('Tracklist', <>
    <h3>The projects</h3>
    <ul>{desk.sides[0].tracks.map((t, i) => <li key={t.title}><button onClick={() => play(at(desk, 0, i))}><span className="no">A{i + 1}</span><b>{t.title}</b><LuPlay /></button></li>)}</ul>
    {([['Festivals', 'festival'], ['By venue', 'venue']] as const).map(([name, group]) => <div key={group}>
      <h3>{name}</h3>
      <ul>{liveRecords.filter(r => r.group === group).map(r => <li key={r.id}><button onClick={() => play(at(r))}><Swatch record={r} /><b>{r.title}</b><span>{r.sides.reduce((n, s) => n + s.tracks.length, 0)} sets</span></button></li>)}</ul>
    </div>)}
    <h3>More</h3>
    <ul>
      <li><button onClick={shelf}><b>My record collection</b></button></li>
      <li><button onClick={() => go('Insert')}><b>Credits and work history</b></button></li>
    </ul>
    <button className="barcode" aria-label="Scan the barcode" onClick={scan} />
  </>);
  if (view === 'Gatefold') return wrap('Inside the gatefold', <>
    <h3>Pick something up</h3>
    <ul>{keepsakes.map(k => <li key={k.name}><button onClick={() => play(at(desk, 0, k.track))}><b>{k.name}</b><span>Plays {desk.sides[0].tracks[k.track].title}</span></button></li>)}
      <li><button onClick={() => play(bonus)}><b>Takeout box</b><span>Still warm</span></button></li></ul>
    <h3>Camera roll</h3>
    <Gallery strip />
  </>);
  if (view === 'Insert') return wrap('Insert', <>
    <div className="tabs" role="group" aria-label="Side of the insert">
      <button aria-pressed={!flipped} onClick={() => flip(false)}>Credits</button>
      <button aria-pressed={flipped} onClick={() => flip(true)}>In rotation</button>
    </div>
    {flipped ? <>
      <p><b className="big">{scrobbles.toLocaleString('en-US')}</b> plays on Last.fm since August 2020</p>
      <dl>{rotation.map(([kind, name, count]) => <div key={kind}><dt>Top {kind.toLowerCase()}</dt><dd><b>{name}</b>{count} plays</dd></div>)}</dl>
      <h3>Seen live since 2023</h3>
      <ul className="stats">{[[nights, 'nights'], [artistCount, 'artists'], [mostSeen[0][1] + '×', mostSeen.map(([name]) => name).slice(0, 2).join(', ')]].map(([value, label]) => <li key={label}><b>{value}</b>{label}</li>)}</ul>
    </> : <>
      <dl>{credits.map(([year, company, role]) => <div key={year}><dt>{year}</dt><dd><b>{company}</b>{role}</dd></div>)}</dl>
      <h3>TikTok, May 27, 2026 to present</h3>
      <ul className="stats">{analytics.map(([value, label]) => <li key={label}><b>{value}</b>{label}</li>)}</ul>
      <div className="links"><a href={profile} target="_blank" rel="noreferrer">@bghyped on TikTok <LuArrowUpRight /></a></div>
    </>}
  </>);
  return null;
}
