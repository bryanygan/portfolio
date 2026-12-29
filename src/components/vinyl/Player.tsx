import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useArrival } from './arrival';
import { art } from './art';
import { Clip } from './Clip';
import { Grip } from './Sheet';
import { LuArrowUpRight, LuCheck, LuLink, LuPause, LuPlay, LuSkipBack, LuSkipForward, LuVideo, LuX } from 'react-icons/lu';
import { at, cue, sets, videos } from './catalog';
import { pace, percent, RANGE, tempo, type Motor } from './motor';
import type { Action, Deck } from './transport';
import type { LiveTrack, Ref, Release, Track } from './types';

export const day = (date: string, year = true) => new Date(date + 'T12:00').toLocaleDateString('en-US',
  { month: 'short', day: 'numeric', ...(year && { year: 'numeric' }) });
const month = (date: string) => new Date(date + 'T12:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
const clock = (time: string) => new Date('2000-01-01T' + time).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const pressed = (r: Release) => r.pressing.name ?? (r.edition?.replace(/,?\s*(Gatefold|180 ?g(ram)?|Alternat\S+ (Cover|Artwork)( \d)?|Alt Cover|Cover \d)\b,?\s*/gi, ' ').trim() || 'Black');

export function Swatch({ record }: { record: Release }) {
  const { colors: [a, b = a, c = b], opacity } = record.pressing;
  return <i className="swatch" aria-hidden="true" style={{ background: `conic-gradient(${a}, ${b}, ${a}, ${c}, ${a})`, opacity: Math.max(.6, opacity) }} />;
}

function Footage({ track, playing, sound, rate }: { track: LiveTrack; playing: boolean; sound: boolean; rate: number }) {
  return (
    <figure className="footage">
      <Clip src={`${videos}/vinyl/live/${track.clip}.mp4`} poster={art(`/vinyl/live/${track.clip}.webp`)} label={`${track.title} on stage`} {...{ playing, sound, rate }} />
      <figcaption>Filmed by me</figcaption>
    </figure>
  );
}

function Share({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return <button aria-label="Copy link" onClick={() => navigator.clipboard?.writeText(location.origin + location.pathname + '#' + id).then(() => setCopied(true), () => {})}>
    {copied ? <LuCheck /> : <LuLink />}<span aria-hidden="true">{copied ? 'Copied' : 'Copy link'}</span><span className="sr-only" role="status">{copied && 'Copied'}</span></button>;
}

function Notes({ track, id, playing, sound, rate, owned, dig, play }: { track: Track; id: string; playing: boolean; sound: boolean; rate: number; owned: number; dig: () => void; play: (to: Ref) => void }) {
  if ('story' in track) return (
    <>
      <p>{track.story}</p>
      <div className="links"><a href={track.url} target="_blank" rel="noreferrer">{track.link} <LuArrowUpRight /></a><Share key={id} id={id} /></div>
    </>
  );
  if (!('date' in track)) return null;
  const { post } = track, others = sets.filter(s => s.track.title === track.title && s.track.date !== track.date);
  return (
    <div className="live-cut" data-bare={!track.clip} data-wide={track.wide}>
      {track.clip && <Footage key={track.clip} {...{ track, playing, sound, rate }} />}
      <div className="facts">
        <p><b>{day(track.date)}</b>{track.venue && <>{track.venue}<br /></>}{track.city}</p>
        {track.start ? <p>Scheduled for {clock(track.start)}{track.stage && (track.stage === 'The Grove' ? ' at The Grove' : ` on the ${track.stage} stage`)}</p> : track.tour && <p>{track.tour}</p>}
        {track.opener && track.closer && <p>Opened with <em>{track.opener}</em>, closed with <em>{track.closer}</em>.</p>}
        {track.plays && <p>{track.plays.toLocaleString('en-US')} plays on Last.fm</p>}
        {others.length > 0 && <p className="again">Seen {others.length > 1 ? others.length + 1 + ' times' : 'twice'}, also in {others.map(o => <button key={o.track.date} onClick={() => play(o.ref)}>{month(o.track.date)}</button>)}</p>}
        <div className="links">
          {post && <a href={post.url} target="_blank" rel="noreferrer">TikTok, {post.views} views <LuArrowUpRight /></a>}
          {track.setlist && <a href={track.setlist} target="_blank" rel="noreferrer">Setlist <LuArrowUpRight /></a>}
          {owned > 0 && <button onClick={dig}>{owned} in my crate</button>}
          <Share key={id} id={id} />
        </div>
      </div>
    </div>
  );
}

interface Props {
  deck: Deck; motor: Motor; setMotor: Dispatch<SetStateAction<Motor>>; dispatch: Dispatch<Action>; play: (to: Ref) => void; sound: boolean; hover: number | null;
  shelf: Release[]; dig: (artist: string) => void; back: () => void;
  locked: boolean; etching: string; etch: () => void;
}
export const ownedBy = (shelf: Release[], artist: string) => {
  const name = artist.toLowerCase();
  return shelf.filter(r => r.artist.toLowerCase().split(/, | & | hosted by | with /).includes(name));
};

export function Player({ deck, motor, setMotor, dispatch, play, sound, hover, shelf, dig, back, locked, etching, etch }: Props) {
  const list = useRef<HTMLOListElement>(null);
  const panel = useArrival('deck');
  const want = deck.want;
  const record = want?.record ?? deck.record;
  const side = want?.side ?? deck.side, index = want?.track ?? deck.track;
  useEffect(() => {
    const box = list.current, row = box?.children[index] as HTMLElement | undefined;
    if (box && row) box.scrollTo({ top: row.offsetTop - box.clientHeight / 2 + row.clientHeight / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }, [record, side, index]);
  const aside = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (etching) aside.current?.scrollIntoView({ block: 'nearest' }); }, [etching]);
  if (!record) return null;
  const { tracks } = record.sides[side], track = tracks[index];
  const playing = deck.phase === 'playing', raised = deck.phase === 'raised', paused = raised || (playing && !motor.on);
  // A hidden side stays quiet until it is found, and then it is on its own.
  const secret = record.sides.some(s => s.hidden), hiding = secret && !record.sides[side].hidden;
  const flat = secret ? tracks.map((_, j) => at(record, side, j)) : record.sides.flatMap((s, i) => s.tracks.map((_, j) => at(record, i, j)));
  const spot = flat.findIndex(f => f.side === side && f.track === index);
  const step = (by: number) => play(flat[(spot + by + flat.length) % flat.length]);

  return (
    <section ref={panel} className="panel player" aria-label="Turntable" data-phase={deck.phase}>
      <Grip />
      <div className="now">
        <img src={record.cover} alt="" width="56" height="56" />
        <div><b>{record.title}</b><button onClick={etch} disabled={deck.phase === 'loading' || !!want} aria-label={pressed(record) + ', read the run-out'}><Swatch record={record} />{pressed(record)}</button></div>
        <button className="icon" aria-label="Back to the crates" onClick={back}><LuX /></button>
      </div>
      <div className="song" aria-live="polite">
        <h2>{track.title}</h2>
        {record.crate === 'shelf' && <p className="by">{record.artist}</p>}
        <Notes {...{ track, sound, play }} playing={playing && !locked} rate={pace(motor, record)} id={cue(at(record, side, index))} owned={'date' in track ? ownedBy(shelf, track.title).length : 0} dig={() => dig(track.title)} />
      </div>
      <div className="transport">
        <button className="icon" aria-label="Previous track" onClick={() => step(-1)}><LuSkipBack /></button>
        <button className="icon main" aria-label={playing && !paused ? 'Pause' : 'Play'} disabled={!playing && !paused}
          onClick={() => { if (paused) setMotor(m => ({ ...m, on: true })); if (raised || !paused) dispatch({ type: 'toggle' }); }}>
          {paused ? <LuPlay /> : <LuPause />}
        </button>
        <button className="icon" aria-label="Next track" onClick={() => step(1)}><LuSkipForward /></button>
        {record.sides.length > 1 && !hiding && <div className="sides" role="group" aria-label="Side">
          {record.sides.map((s, i) => <button key={s.name} aria-pressed={i === side} aria-label={'Side ' + s.name} onClick={() => i !== side && play(at(record, i))}>{s.name}</button>)}
        </div>}
      </div>
      <div className="speed">
        <div className="sides" role="group" aria-label="Speed">
          {([33, 45] as const).map(rpm => <button key={rpm} aria-pressed={motor.rpm === rpm} aria-label={rpm === 33 ? '33⅓ rpm' : '45 rpm'} onClick={() => setMotor(m => ({ ...m, on: true, rpm }))}>{rpm}</button>)}
        </div>
        <label><span>Tempo</span><input type="range" min={-RANGE} max={RANGE} step={.1} value={motor.tempo} aria-valuetext={percent(motor.tempo)} onChange={e => { const v = tempo(+e.target.value); setMotor(m => ({ ...m, tempo: v })); }} /></label>
        <button aria-label={'Tempo ' + percent(motor.tempo) + ', reset'} disabled={!motor.tempo} onClick={() => setMotor(m => ({ ...m, tempo: 0 }))}>{percent(motor.tempo)}</button>
      </div>
      {(etching || locked) && <p ref={aside} className="aside" role="status">
        {etching && <span>Etched in the run-out: <b>{etching}</b></span>}
        {locked && <span>Side’s over. <button onClick={() => play(record.sides.length > 1 ? at(record, (side + 1) % record.sides.length) : at(record, side, index))}>{record.sides.length > 1 ? 'Flip it?' : 'Play it again?'}</button></span>}
      </p>}
      <ol className="tracks" ref={list} tabIndex={-1}>
        {tracks.map((t, i) => (
          <li key={i}><button aria-current={i === index ? 'true' : undefined} data-hover={hover === i} onClick={() => play(at(record, side, i))}>
            <span>{record.sides[side].name}{i + 1}</span><b>{t.title}{'date' in t && t.clip && <LuVideo aria-label="Has a video" />}</b>{'date' in t && <time dateTime={t.date}>{record.group === 'festival' ? day(t.date, false) : month(t.date)}</time>}
          </button></li>
        ))}
      </ol>
    </section>
  );
}
