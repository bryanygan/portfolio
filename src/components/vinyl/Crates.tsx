import { useState } from 'react';
import { LuArrowUpRight, LuChevronLeft, LuChevronRight, LuDisc3, LuPlay, LuSearch, LuShuffle } from 'react-icons/lu';
import { useArrival } from './arrival';
import { Grip } from './Sheet';
import { art } from './art';
import { artistCount, at, genres, search, sets } from './catalog';
import { day, pressed, Swatch } from './Player';
import type { Ref, Release } from './types';

export const sorts = {
  added: ['Newest in', (a: Release, b: Release) => (b.added ?? '').localeCompare(a.added ?? '')],
  plays: ['Most played', (a: Release, b: Release) => (b.plays ?? 0) - (a.plays ?? 0)],
  artist: ['Artist', () => 0],
  colour: ['Colored vinyl first', (a: Release, b: Release) => +(b.pressing.colors[0] !== '#0c0c0e') - +(a.pressing.colors[0] !== '#0c0c0e')],
} as const;
export type Sort = keyof typeof sorts;

interface Props {
  crate: 'live' | 'shelf'; list: Release[]; index: number; pulled: boolean; playing: boolean; sort: Sort; failed: boolean;
  setCrate: (c: 'live' | 'shelf') => void; setSort: (s: Sort) => void;
  browse: (index: number) => void; pull: (on: boolean) => void; play: (to: Ref) => void; deck: () => void; again: () => void;
}

export function Crates({ crate, list, index, pulled, playing, sort, failed, setCrate, setSort, browse, pull, play, deck, again }: Props) {
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState<string>();
  const panel = useArrival(crate);
  const record = list[index];
  const q = query.trim().toLowerCase();
  const live = crate === 'live', count = record?.sides.reduce((n, s) => n + s.tracks.length, 0);
  const acts = live && (q || genre) ? search(q, genre) : [];
  const records = !live && q ? list.map((r, i) => [r, i] as const).filter(([r]) => (r.artist + ' ' + r.title).toLowerCase().includes(q)) : [];
  const total = acts.length + records.length;
  function clear() { setQuery(''); setGenre(undefined); }
  function choose(i: number) { clear(); browse(i); pull(true); }
  function surprise() {
    const filmed = sets.filter(s => s.track.clip);
    play(filmed[Math.floor(Math.random() * filmed.length)].ref);
  }
  return (
    <section ref={panel} className="panel crates" aria-label="Record crates" data-full={!!(q || genre) || undefined}>
      <Grip />
      <div className="tabs" role="group" aria-label="Crate">
        <button aria-pressed={crate === 'live'} onClick={() => { clear(); setCrate('live'); }}>Seen live</button>
        <button aria-pressed={crate === 'shelf'} onClick={() => { clear(); setCrate('shelf'); }}>My collection</button>
      </div>
      <div className="search">
        <LuSearch />
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label="Search this crate"
          placeholder={live ? `Search ${artistCount} artists, venues, genres` : `Find one of ${list.length || 174} records`}
          onKeyDown={e => {
            e.stopPropagation();
            if (e.key === 'Escape') clear();
            if (e.key === 'Enter' && acts[0]) play(acts[0].ref);
            else if (e.key === 'Enter' && records[0]) choose(records[0][1]);
          }} />
      </div>
      {live && <div className="genres" role="group" aria-label="Genre">
        {genres.map(([name, n]) => <button key={name} aria-pressed={genre === name} onClick={() => setGenre(genre === name ? undefined : name)}>{name}<span>{n}</span></button>)}
      </div>}
      {q || genre ? <>
        <div className="count"><span role="status">{total ? `${total} ${live ? 'set' : 'record'}${total === 1 ? '' : 's'}` : 'Nothing in this crate matches'}</span><button onClick={clear}>Clear</button></div>
        {!total && query && <div className="actions"><button onClick={() => { setGenre(undefined); setCrate(live ? 'shelf' : 'live'); }}>Look in {live ? 'my collection' : 'seen live'}</button></div>}
        <ul className="found">
          {acts.map(({ ref, track }) => <li key={track.date + track.title}><button onClick={() => play(ref)}>
            <img src={track.clip ? art(`/vinyl/live/${track.clip}.webp`) : ref.record.cover} alt="" loading="lazy" width="42" height="42" />
            <span><b>{track.title}</b>{ref.record.group === 'festival' ? ref.record.title : track.venue}, {day(track.date)}</span></button></li>)}
          {records.map(([r, i]) => <li key={r.id}><button onClick={() => choose(i)}><img src={r.cover} alt="" loading="lazy" width="42" height="42" /><span><b>{r.title}</b>{r.artist}</span></button></li>)}
        </ul>
      </> : !record ? <p className="wait">{failed ? <>The collection didn’t load. <button onClick={again}>Try again</button></> : 'Carrying the crate over…'}</p> : <>
        <div className="sleeve-notes" aria-live="polite">
          <p className="by">{record.artist}</p>
          <h2>{record.title}</h2>
          <p className="pressed"><Swatch record={record} />{pressed(record)}{record.signed && <b>Signed</b>}</p>
          <p className="fine">{live ? `${count} sets over ${record.nights} ${record.group === 'festival' ? 'days' : 'nights'}${record.group === 'venue' ? ', ' + record.years : ''}`
            : [record.label, record.country, record.year, (record.discs ?? 1) > 1 ? record.discs + (record.size === 7 ? '×7″' : 'LP') : record.size === 7 ? '7″' : 'LP'].filter(Boolean).join(' · ')}</p>
          {!!record.plays && <p className="fine">{record.plays.toLocaleString('en-US')} plays on Last.fm</p>}
        </div>
        <div className="actions">
          {playing ? <button className="solid" onClick={deck}><LuDisc3 />On the turntable</button> : <>
            <button className="solid" onClick={() => play(at(record))}><LuPlay />Play it</button>
            <button onClick={() => pull(!pulled)}>{pulled ? 'Put it back' : 'Pull it out'}</button>
          </>}
          {record.url && <a href={record.url} target="_blank" rel="noreferrer">Discogs <LuArrowUpRight /></a>}
        </div>
        <div className="flip">
          <button className="icon" aria-label="Previous record" disabled={!index} onClick={() => browse(index - 1)}><LuChevronLeft /></button>
          <input type="range" min={0} max={list.length - 1} value={index} aria-label="Flip through the crate"
            aria-valuetext={`${record.artist}, ${record.title}`} onChange={e => browse(+e.target.value)} />
          <button className="icon" aria-label="Next record" disabled={index === list.length - 1} onClick={() => browse(index + 1)}><LuChevronRight /></button>
        </div>
        <div className="count">
          <span>{index + 1} of {list.length}</span>
          {live ? <button onClick={surprise}><LuShuffle />Surprise me</button> : <label>Sort <select value={sort} onChange={e => setSort(e.target.value as Sort)}>
            {Object.entries(sorts).map(([k, [name]]) => <option key={k} value={k}>{name}</option>)}
          </select></label>}
        </div>
      </>}
    </section>
  );
}
