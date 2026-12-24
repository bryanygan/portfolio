import { useEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';
import {
  LuArchive, LuArrowUpRight, LuBookOpen, LuDisc3, LuFileText, LuListMusic, LuPlus, LuSquare, LuVolume2, LuVolumeX,
} from 'react-icons/lu';
import { address, analytics, artistCount, at, bonus, credits, cue, cued, desk, keepsakes, liveRecords, loadShelf, mostSeen, nights, places, profile, rotation, scrobbles } from './catalog';
import { art } from './art';
import { Crates, sorts, type Sort } from './Crates';
import { etching } from './etching';
import { Gallery } from './Gallery';
import { ownedBy, Player, Swatch } from './Player';
import { Receipt } from './Receipt';
import { Sheet, useCompact } from './Sheet';
import { createSound } from './sound';
import type { Stage, StageEvent } from './stage';
import { cut, pace, turn, type Motor } from './motor';
import { durations, idle, RUNOUT, transport } from './transport';
import type { Ref, Release, View } from './types';

// Start on the 3D code while the page is still waking up.
const stageCode = typeof window === 'undefined' ? null : import('./stage');
stageCode?.catch(() => {});

const views = [
  ['Jacket', LuSquare], ['Tracklist', LuListMusic], ['Gatefold', LuBookOpen],
  ['Insert', LuFileText], ['Crates', LuArchive], ['Turntable', LuDisc3],
] as const;

function Bar({ value, label }: { value: number; label: string }) {
  return <div className="bar"><i role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><b style={{ transform: `scaleX(${value / 100})` }} /></i><span>{label}</span></div>;
}

export default function Vinyl() {
  const [view, setView] = useState<View>('Jacket');
  const [open, setOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [crate, setCrate] = useState<'live' | 'shelf'>('live');
  const [index, setIndex] = useState({ live: 0, shelf: 0 });
  const [pulled, setPulled] = useState(false);
  const [sort, setSort] = useState<Sort>('added');
  const [raw, setRaw] = useState<Release[]>([]);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [deck, dispatch] = useReducer(transport, idle);
  const [motor, setMotor] = useState<Motor>({ on: true, rpm: 33, tempo: 0 });
  const [sound, setSound] = useState(false);
  const [mode, setMode] = useState<'loading' | '3d' | 'flat'>('loading');
  const [progress, setProgress] = useState(12);
  const [room, setRoom] = useState({ crates: false, deck: false, value: 0 });
  // What didn't make it, even after asking again.
  const [lost, setLost] = useState({ crates: false, deck: false }), [asks, setAsks] = useState(0);
  const [flicked, setFlicked] = useState(false);
  const [handled, setHandled] = useState(false);
  const [restarts, setRestarts] = useState(0);
  const [locked, setLocked] = useState(false), [etched, setEtched] = useState(false), [receipt, setReceipt] = useState(false);
  const compact = useCompact();
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null);
  const pages = useRef<Partial<Record<'back' | 'inside' | 'leaf' | 'credits' | 'rotation', HTMLDivElement | null>>>({});
  const audio = useRef<ReturnType<typeof createSound> | null>(null);
  const main = useRef<HTMLElement>(null);

  const shelf = useMemo(() => sort === 'artist' ? raw : [...raw].sort(sorts[sort][1]), [raw, sort]);
  const list = crate === 'live' ? liveRecords : shelf;

  // There is only one copy: what is on the turntable can't be in your hand.
  const playing = !!deck.record && list[index[crate]]?.id === deck.record.id, inHand = pulled && !playing;

  const waking = mode === 'loading';
  useEffect(() => { if (!waking) loadShelf().then(setRaw, () => setFailed(true)); }, [waking, asks]);

  function show(next: View) {
    setView(next);
    setPulled(false);
    if (next !== 'Jacket') setOpen(false);
    if (next === 'Insert') setFlipped(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function play(to: Ref) {
    // A new record starts at its own speed. The fader stays where it was left.
    setMotor(m => ({ ...m, on: true, rpm: to.record.id === (deck.want?.record ?? deck.record)?.id ? m.rpm : cut(to.record) }));
    setLocked(false);
    dispatch({ type: 'play', to });
    show('Turntable');
  }
  function navigate(next: View) {
    if (next === 'Turntable' && deck.phase === 'empty') play(at(inHand ? list[index[crate]] : desk));
    else show(next);
  }
  function browse(to: number | ((from: number) => number)) {
    setFlicked(true);
    setPulled(false);
    setIndex(now => ({ ...now, [crate]: Math.max(0, Math.min(list.length - 1, typeof to === 'number' ? to : to(now[crate]))) }));
  }
  function dig(artist: string) {
    const first = shelf.indexOf(ownedBy(shelf, artist)[0]);
    if (first < 0) return;
    show('Crates');
    setCrate('shelf');
    setIndex(now => ({ ...now, shelf: first }));
    setPulled(true);
  }

  // The stage calls back outside React's render, so keep the latest handler in a ref.
  const handle = useRef<(e: StageEvent) => void>(() => {});
  handle.current = e => {
    switch (e.type) {
      case 'open': return setOpen(!open);
      case 'insert': return navigate('Insert');
      case 'desk': return play(at(desk));
      case 'browse': return browse(e.index);
      case 'nudge': return inHand ? setPulled(false) : browse(from => from + e.by);
      case 'pull': return playing ? navigate('Turntable') : setPulled(true);
      case 'putback': return setPulled(false);
      case 'play': return play(at(list[index[crate]]));
      case 'turn': setHandled(true); return navigate(view === 'Jacket' ? 'Tracklist' : 'Jacket');
      case 'power': return setMotor(m => ({ ...m, on: !m.on }));
      case 'rpm': return setMotor(m => ({ ...m, on: true, rpm: e.rpm }));
      case 'tempo': return setMotor(m => ({ ...m, tempo: e.tempo }));
      case 'etching': return setEtched(true);
      case 'again': return setRestarts(n => n + 1);
      case 'handled': return setHandled(true);
      case 'flip': return setFlipped(e.on);
      case 'progress': return setRoom(now => ({ ...now, value: e.value }));
      case 'arrived': return setRoom(now => ({ ...now, [e.what]: true }));
      case 'failed': return setLost(now => ({ ...now, [e.what]: true }));
      case 'hover': return setHover(e.track);
      case 'cue': return deck.record && play(at(deck.record, deck.side, e.track));
    }
  };
  const state = { view, open, flipped, crate, index: index[crate], pulled: inHand, live: liveRecords, shelf, desk, deck, motor, locked, etched };
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => { stage.current?.set(latest.current); });

  useEffect(() => {
    let gone = false;
    const lost = () => { gone = true; stage.current?.dispose(); stage.current = null; setMode('flat'); };
    const node = canvas.current!;
    node.addEventListener('webglcontextlost', lost);
    setProgress(35);
    stageCode!.then(({ mount }) => {
      if (gone) return;
      setProgress(65);
      return mount(node, e => handle.current(e));
    }).then(made => {
      if (!made) return;
      if (gone) return made.dispose();
      for (const [name, el] of Object.entries(pages.current)) if (el) made.page(el, name as 'back');
      made.set(latest.current);
      stage.current = made;
      setMode('3d');
    }).catch(error => {
      console.warn('3D view unavailable, showing the flat version.', error);
      if (!gone) setMode('flat');
    });
    return () => {
      gone = true;
      node.removeEventListener('webglcontextlost', lost);
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  // Each phase hands over to the next; nothing here waits for the visitor.
  useEffect(() => {
    const length = durations[deck.phase];
    // The needle waits for the turntable to be carried in.
    if (!length || (mode === '3d' && !room.deck && !lost.deck) || mode === 'loading') return;
    const quick = mode === 'flat' || lost.deck || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => dispatch({ type: 'advance' }), quick ? 0 : length);
    return () => window.clearTimeout(timer);
    // Asking for another track part-way through a phase must not start it over.
  }, [deck.phase, deck.record, deck.side, deck.track, mode, room.deck, lost.deck, restarts]);

  // The last track doesn't go on for ever: the needle ends up in the locked groove.
  const last = !!deck.record && deck.track === deck.record.sides[deck.side].tracks.length - 1, rate = pace(motor, deck.record);
  useEffect(() => { setLocked(false); }, [deck.phase, deck.record, deck.side, deck.track]);
  useEffect(() => { setEtched(false); }, [deck.record, deck.side]);
  useEffect(() => {
    if (deck.phase !== 'playing' || !last || !rate || locked) return;
    const timer = window.setTimeout(() => setLocked(true), RUNOUT / rate);
    return () => window.clearTimeout(timer);
  }, [deck, last, rate, locked]);

  // Every view has its own address, and so does every track, so Back goes back
  // a view. `entry` is the view the browser's current entry stands for, and
  // `heading` one that an address has asked for and that isn't up yet.
  const entry = useRef<View>('Jacket'), heading = useRef<View | null>(null);
  const cueUp = deck.want ?? (deck.record && at(deck.record, deck.side, deck.track));
  const here = address(view, crate, cueUp);
  const jump = useRef(() => {});
  jump.current = () => {
    const id = location.hash.slice(1), to = cued(id), next = to ? 'Turntable' : id ? Object.hasOwn(places, id) && places[id] : 'Jacket';
    if (!next) return;
    document.querySelector<HTMLDialogElement>('dialog[open]')?.close();
    entry.current = next;
    if (next !== view) heading.current = next;
    // Whatever is on the turntable already just carries on.
    if (to && !(cueUp && cue(cueUp) === id)) play(to);
    else if (next !== view) navigate(next);
    if (next === 'Crates') setCrate(id === 'collection' ? 'shelf' : 'live');
  };
  useEffect(() => { if (!waking) jump.current(); }, [waking]);
  useEffect(() => {
    const listen = () => jump.current();
    window.addEventListener('hashchange', listen);
    return () => window.removeEventListener('hashchange', listen);
  }, []);
  useEffect(() => {
    if (waking || (heading.current && heading.current !== view)) return;
    heading.current = null;
    if (location.hash.slice(1) !== here) {
      // Moving on is a new entry. Another track or crate is still the same one.
      history[entry.current === view ? 'replaceState' : 'pushState'](null, '', location.pathname + location.search + (here && '#' + here));
    }
    entry.current = view;
  }, [waking, view, here]);

  // Whoever is on a keyboard is taken along to the new view, and isn't left
  // nowhere when the button they pressed goes away.
  const seen = useRef(view), focused = useRef<Element | null>(null);
  useEffect(() => {
    const adrift = focused.current && !focused.current.isConnected && document.activeElement === document.body;
    if (seen.current !== view || adrift) main.current?.focus({ preventScroll: true });
    if (adrift) focused.current = null;
    seen.current = view;
  });

  useEffect(() => () => audio.current?.close(), []);
  useEffect(() => {
    if (!sound || deck.phase !== 'playing') return audio.current?.stop();
    if (locked) audio.current?.start(null, turn(deck.record));
    else audio.current?.start(deck.record!.crate === 'desk' ? deck.side * 3 + deck.track : null);
  }, [sound, locked, deck.phase, deck.record, deck.side, deck.track]);
  useEffect(() => audio.current?.setRate(pace(motor, deck.record)), [sound, motor, deck.record]);

  function keys(e: KeyboardEvent) {
    // Alt and an arrow is the browser's own Back.
    if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]') || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.key === 'Escape') return inHand ? setPulled(false) : navigate('Jacket');
    const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (view !== 'Crates' || !by) return;
    e.preventDefault();
    browse(from => from + by);
  }
  // On the window, since clicking the canvas leaves nothing focused.
  const onKey = useRef(keys);
  onKey.current = keys;
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const part = view === 'Crates' ? 'crates' : view === 'Turntable' ? 'deck' : null;
  const missing = mode === '3d' && part && lost[part] ? part : null, coming = mode === '3d' && part && !room[part] && !missing;
  function again(what: 'crates' | 'deck') {
    setLost(now => ({ ...now, [what]: false }));
    stage.current?.bring(what);
  }
  const spare = view === 'Turntable' ? deck.want?.record ?? deck.record : view === 'Crates' ? list[index[crate]] : desk;
  return (
    <div className="pressing" style={{ '--inside': `url(${art('/vinyl/inside.webp')})` } as CSSProperties} data-view={view} data-mode={mode} data-pulled={inHand} data-ready={mode === 'flat' || ((room.crates || lost.crates) && (room.deck || lost.deck))}
      onFocus={e => { focused.current = e.target; }}>
      <canvas ref={canvas} className="stage" aria-hidden="true" />
      <p className="tip" aria-hidden="true" />
      <header>
        <h1><span className="brand-disc" aria-hidden="true" />Bryan Gan<span className="sr-only">, Off the Clock</span></h1>
        <div className="tools">
          <button aria-pressed={sound} aria-label="Sound" onClick={() => {
            audio.current ??= createSound();
            setSound(!sound);
          }}>{sound ? <LuVolume2 /> : <LuVolumeX />}<span>Sound {sound ? 'on' : 'off'}</span></button>
          <a href="/">Portfolio <LuArrowUpRight /></a>
        </div>
      </header>
      <main ref={main} tabIndex={-1} aria-label={view}>
        <div className="free">
          {waking && <div className="loader">
            <picture><source media="(max-width: 860px), (max-height: 520px)" srcSet={art('/vinyl/cover-small.webp')} /><img src={desk.cover} alt="" crossOrigin="anonymous" /></picture>
            <Bar value={progress} label="Taking it out of the sleeve" />
          </div>}
          {coming && <div className="loader"><Bar value={room.value} label={view === 'Crates' ? 'Carrying the crates over' : 'Setting up the turntable'} /></div>}
          {missing && <div className="loader">
            {spare && <img src={spare.cover} alt={spare.title} />}
            <p role="status">The {missing === 'deck' ? 'turntable' : 'crates'} didn’t load. <button onClick={() => again(missing)}>Try again</button></p>
          </div>}
          {mode === 'flat' && spare && ['Jacket', 'Crates', 'Turntable'].includes(view) && <img className="spare" src={spare.cover} alt={spare.title} />}
        </div>
        <div className="pages">
          <div className="page back" ref={el => { pages.current.back = el; }} data-off={view !== 'Tracklist'} inert={compact || view !== 'Tracklist'}>
            <div className="print-line"><span>Bryan Gan</span><span>BG–001</span></div>
            <h2>Off the Clock</h2>
            <div className="columns">
              <section>
                <h3>The projects</h3>
                {desk.sides[0].tracks.map((t, i) => <button key={t.title} onClick={() => play(at(desk, 0, i))}><span>A{i + 1}</span>{t.title}</button>)}
                <h3>The packaging</h3>
                <button onClick={() => navigate('Jacket')}>Front cover</button>
                <button onClick={() => navigate('Gatefold')}>Inside the gatefold</button>
                <button onClick={() => navigate('Insert')}>Insert, credits</button>
                <button onClick={() => { navigate('Crates'); setCrate('shelf'); }}>My record collection</button>
              </section>
              <section>
                {([['Festivals', 'festival'], ['By venue', 'venue']] as const).map(([name, group]) => <div key={group}>
                  <h3>{name}</h3>
                  {liveRecords.filter(r => r.group === group).map(r => <button key={r.id} onClick={() => play(at(r))}><Swatch record={r} />{r.title}</button>)}
                </div>)}
              </section>
            </div>
            <div className="print-line"><span>Philadelphia, PA</span><button className="barcode" aria-label="Scan the barcode" onClick={() => setReceipt(true)} /></div>
          </div>
          {/* Each half of the gatefold carries its own, so they swing with it. */}
          {(['leaf', 'inside'] as const).map((name, half) => (
            <div key={name} className={half ? 'page inside' : 'page inside leaf'} ref={el => { pages.current[name] = el; }} data-off={view !== 'Gatefold'} inert={compact || view !== 'Gatefold'}>
              {keepsakes.filter(k => +(k.x >= 50) === half).map(k => (
                <button key={k.name} style={{ left: k.x * 2 - 100 * half + '%', top: k.y + '%' }} onClick={() => play(at(desk, 0, k.track))}
                  aria-label={`${k.name}, plays ${desk.sides[0].tracks[k.track].title}`}><LuPlus /><span>{desk.sides[0].tracks[k.track].title}</span></button>
              ))}
              {half === 1 && <><button className="takeout" aria-label="Takeout box, plays a hidden track" onClick={() => play(bonus)} /><Gallery /></>}
            </div>
          ))}
          <div className="page credits" ref={el => { pages.current.credits = el; }} data-off={view !== 'Insert' || flipped} inert={compact || view !== 'Insert' || flipped}>
            <h2>Credits</h2>
            <dl>
              {credits.map(([year, company, role]) => <div key={year}><dt>{year}</dt><dd><b>{company}</b>{role}</dd></div>)}
            </dl>
            <div className="figures">
              <a href={profile} target="_blank" rel="noreferrer">TikTok, @bghyped <LuArrowUpRight /></a>
              <span>May 27, 2026 to present</span>
              <ul>{analytics.map(([value, label]) => <li key={label}><b>{value}</b>{label}</li>)}</ul>
            </div>
          </div>
          <div className="page rotation" ref={el => { pages.current.rotation = el; }} data-off={view !== 'Insert' || !flipped} inert={compact || view !== 'Insert' || !flipped}>
            <h2>In rotation</h2>
            <p className="total"><b>{scrobbles.toLocaleString('en-US')}</b> plays on Last.fm since August 2020</p>
            <dl>{rotation.map(([kind, name, count]) => <div key={kind}><dt>Top {kind.toLowerCase()}</dt><dd><b>{name}</b>{count} plays</dd></div>)}</dl>
            <div className="figures">
              <b>Seen live since 2023</b>
              <ul>{[[nights, 'nights'], [artistCount, 'artists'], [mostSeen[0][1] + '×', mostSeen.map(([name]) => name).slice(0, 2).join(', ')]].map(([value, label]) => <li key={label}><b>{value}</b>{label}</li>)}</ul>
            </div>
          </div>
        </div>
        {compact && !waking && <Sheet {...{ view, flipped, play }} scan={() => setReceipt(true)} flip={setFlipped} go={navigate} shelf={() => { navigate('Crates'); setCrate('shelf'); }} />}
        {compact && view === 'Crates' && mode === '3d' && room.crates && !flicked && !inHand && <p className="hint">Swipe to flip, tap to pull one out</p>}
        {compact && view === 'Insert' && mode === '3d' && !handled && <p className="hint">Drag the sheet to turn it, swipe to flip it</p>}
        {view === 'Crates' && <Crates {...{ crate, list, sort, failed, browse, play, playing }} again={() => { setFailed(false); setAsks(n => n + 1); }} pulled={inHand} deck={() => navigate('Turntable')} index={index[crate]}
          setCrate={c => { setCrate(c); setPulled(false); }} pull={setPulled}
          setSort={s => { setSort(s); setPulled(false); setIndex(now => ({ ...now, shelf: 0 })); }} />}
        {view === 'Turntable' && <Player {...{ deck, motor, setMotor, dispatch, play, sound, hover, shelf, dig, locked }} etching={etched && deck.record ? etching(deck.record, deck.side) : ''} etch={() => setEtched(true)} back={() => show('Crates')} />}
        {view === 'Jacket' && <div className="guide">
          <button onClick={() => play(at(desk))}>Play the record</button>
          <button onClick={() => navigate('Crates')}>Dig through the crates</button>
          {mode === '3d' && !compact && !handled && <span className="far">or drag it round</span>}
        </div>}
        {view === 'Insert' && !compact && <div className="guide"><button onClick={() => setFlipped(!flipped)}>{flipped ? 'Flip to credits' : 'Flip to listening history'}</button>{mode === '3d' && !handled && <span>or drag it round</span>}</div>}
      </main>
      {receipt && <Receipt records={raw.length} close={() => setReceipt(false)} />}
      <footer>
        <nav aria-label="Explore the album">
          {views.map(([name, Icon]) => <button key={name} aria-current={view === name ? 'page' : undefined} onClick={() => navigate(name)}><Icon />{name}</button>)}
        </nav>
      </footer>
    </div>
  );
}
