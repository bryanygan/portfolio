import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { etching } from '../src/components/vinyl/etching';
import { address, artistCount, at, bonus, cue, cued, desk, genres, keepsakes, liveRecords, places, rotation, search, sets } from '../src/components/vinyl/catalog';
import { settle as release } from '../src/components/vinyl/gesture';
import { armYaw, grooveRadius, nearestGroove, stylusAt } from '../src/components/vinyl/grooves';
import { cut, pace, percent, strobe, tempo, turn, turns } from '../src/components/vinyl/motor';
import { retry } from '../src/components/vinyl/retry';
import { durations, idle, transport, type Deck } from '../src/components/vinyl/transport';
import type { LiveTrack, Release } from '../src/components/vinyl/types';

const shelf = JSON.parse(readFileSync('public/vinyl/collection.json', 'utf8'));
const advance = (d: Deck) => transport(d, { type: 'advance' });
// Run every timed phase until the deck settles, recording the order.
function settle(d: Deck) {
  const phases = [d.phase];
  while (durations[d.phase]) { d = advance(d); phases.push(d.phase); }
  return { deck: d, phases };
}
const start = settle(transport(idle, { type: 'play', to: at(desk, 0, 1) }));

// Same rule as scripts/vinyl/footage.mjs, which needs the private album to load.
const clipName = (artist: string, date: string) => artist.normalize('NFKD').replace(/\$/g, 's').replace(/[^\w ]/g, '').trim().toLowerCase().replace(/\s+/g, '-') + '-' + date.slice(2).replace(/-/g, '');

describe('needle geometry', () => {
  it('puts the stylus on each groove and maps the tip back to its track', () => {
    for (const size of [7, 12] as const) for (const count of [1, 3, 17]) for (let i = 0; i < count; i++) {
      const radius = grooveRadius(i + .5, count, size);
      const tip = stylusAt(armYaw(radius));
      expect(Math.hypot(tip.x, tip.y)).toBeCloseTo(radius, 8);
      expect(nearestGroove(radius, count, size)).toBe(i);
    }
  });
  it('rests clear of the platter', () => {
    const tip = stylusAt(0);
    expect(Math.hypot(tip.x, tip.y)).toBeGreaterThan(1.7);
  });
  it('clamps to the first and last track', () => {
    expect(nearestGroove(1.5, 3)).toBe(0);
    expect(nearestGroove(.4, 3)).toBe(2);
  });
});

describe('the insert and jacket in the hand', () => {
  it('carries on over once past half way, the way it went', () => {
    expect([release(1.7, 0), release(-1.7, 0)]).toEqual([1, -1]);
  });
  it('turns over on a flick', () => {
    expect([release(.6, .003), release(-.6, -.003)]).toEqual([1, -1]);
  });
  it('swings back from a small, slow or stopped turn', () => {
    for (const [angle, speed] of [[0, 0], [1.4, 0], [.3, .001], [0, .004]]) expect(release(angle, speed)).toBe(0);
  });
  it('swings back when thrown back', () => {
    expect(release(1.8, -.004)).toBe(0);
    expect(release(-1.8, .008)).toBe(0);
  });
});

describe('the turntable controls', () => {
  const seven = { size: 7 } as Release, twelve = { size: 12 } as Release;
  it('plays each size at its own speed', () => {
    expect([cut(seven), cut(twelve)]).toEqual([45, 33]);
    expect(pace({ on: true, rpm: 45, tempo: 0 }, seven)).toBe(1);
    expect(pace({ on: true, rpm: 33, tempo: 0 }, twelve)).toBe(1);
  });
  it('speeds up at 45, and by the tempo on top', () => {
    expect(pace({ on: true, rpm: 45, tempo: 0 }, twelve)).toBeCloseTo(1.35);
    expect(pace({ on: true, rpm: 33, tempo: -8 }, twelve)).toBeCloseTo(.92);
  });
  it('stands still when stopped', () => {
    expect(pace({ on: false, rpm: 45, tempo: 8 }, twelve)).toBe(0);
  });
  it('keeps the fader on its scale, with a notch at zero', () => {
    expect([tempo(12), tempo(-12), tempo(.3), tempo(2.46)]).toEqual([8, -8, 0, 2.5]);
    expect([percent(2.5), percent(0), percent(-3)]).toEqual(['+2.5%', '0.0%', '−3.0%']);
  });
});

describe('automatic playback', () => {
  it('goes from an empty deck to playing after a single choice', () => {
    expect(start.phases).toEqual(['loading', 'aiming', 'lowering', 'playing']);
    expect(start.deck).toMatchObject({ track: 1, want: null });
  });
  it('lifts and swings within a side', () => {
    const { deck, phases } = settle(transport(start.deck, { type: 'play', to: at(desk, 0, 2) }));
    expect(phases).toEqual(['lifting', 'aiming', 'lowering', 'playing']);
    expect(deck.track).toBe(2);
  });
  it('flips the disc for another side and swaps it for another record', () => {
    const swap = settle(transport(start.deck, { type: 'play', to: at(liveRecords[0], 0, 0) }));
    expect(swap.phases).toEqual(['lifting', 'parking', 'unloading', 'loading', 'aiming', 'lowering', 'playing']);
    const flip = settle(transport(swap.deck, { type: 'play', to: at(liveRecords[0], 1, 3) }));
    expect(flip.phases).toEqual(['lifting', 'parking', 'flipping', 'aiming', 'lowering', 'playing']);
    expect(flip.deck).toMatchObject({ side: 1, track: 3 });
  });
  it('changes discs for a side that is on another one', () => {
    const long = liveRecords.find(r => r.sides.length > 2)!;
    const second = settle(transport(idle, { type: 'play', to: at(long, 1, 0) })).deck;
    const { phases, deck } = settle(transport(second, { type: 'play', to: at(long, 2, 0) }));
    expect(phases).toEqual(['lifting', 'parking', 'unloading', 'loading', 'aiming', 'lowering', 'playing']);
    expect(deck.side).toBe(2);
  });
  it('leaves the disc alone when the choice is undone before the flip', () => {
    const first = settle(transport(idle, { type: 'play', to: at(liveRecords[0], 0, 0) })).deck;
    const parking = advance(transport(first, { type: 'play', to: at(liveRecords[0], 1, 0) }));
    expect(parking.phase).toBe('parking');
    expect(settle(transport(parking, { type: 'play', to: at(liveRecords[0], 0, 2) })).phases).toEqual(['parking', 'aiming', 'lowering', 'playing']);
  });
  it('reaches the latest choice from any phase', () => {
    let d = transport(idle, { type: 'play', to: at(desk) });
    for (let i = 0; i < 12; i++) {
      const target = at(liveRecords[i % 3], i % 2, i % 4);
      const { deck } = settle(transport(d, { type: 'play', to: target }));
      expect([deck.record!.id, deck.side, deck.track, deck.phase]).toEqual([target.record.id, target.side, target.track, 'playing']);
      d = advance(transport(d, { type: 'play', to: at(desk, 0, i % 3) }));
    }
  });
  it('pauses in place and resumes', () => {
    const paused = settle(transport(start.deck, { type: 'toggle' })).deck;
    expect(paused).toMatchObject({ phase: 'raised', track: 1 });
    expect(settle(transport(paused, { type: 'toggle' })).deck).toMatchObject({ phase: 'playing', track: 1 });
  });
});

describe('records', () => {
  const tracks = liveRecords.flatMap(r => r.sides.flatMap(s => s.tracks as LiveTrack[]));
  it('presses every artist from every show exactly once', () => {
    expect(new Set(tracks.map(t => t.date + t.title)).size).toBe(tracks.length);
    expect(new Set(tracks.map(t => t.date)).size).toBe(55);
    expect(new Set(liveRecords.map(r => r.pressing.name)).size).toBe(liveRecords.length);
  });
  it('plays every record from newest to oldest', () => {
    for (const r of liveRecords) {
      const dates = r.sides.flatMap(s => (s.tracks as LiveTrack[]).map(t => t.date));
      expect(dates, r.title).toEqual([...dates].sort().reverse());
    }
    const festivals = liveRecords.filter(r => r.group === 'festival').map(r => r.years!);
    expect(festivals.map(String)).toEqual([...festivals.map(String)].sort().reverse());
  });
  it('has every clip, poster and sleeve it refers to', () => {
    // The clips themselves stay out of the repo, so a fresh copy has none.
    const local = readdirSync('public/vinyl/live').some(f => f.endsWith('.mp4'));
    for (const t of tracks) if (t.clip) for (const ext of local ? ['mp4', 'webp'] : ['webp']) expect(existsSync(`public/vinyl/live/${t.clip}.${ext}`), t.clip).toBe(true);
    for (const r of [desk, ...liveRecords]) expect(existsSync('public' + r.cover.split('?')[0])).toBe(true);
  });
  it('only shows footage that was matched to that artist and night', () => {
    const own = tracks.filter(t => t.clip);
    expect(own.length).toBeGreaterThan(40);
    for (const t of own) expect(t.clip).toBe(clipName(t.title, t.date));
    expect(new Set(own.map(t => t.clip)).size).toBe(own.length);
  });
  it('files each night under its festival or its room', () => {
    for (const r of liveRecords) {
      const nights = r.sides.flatMap(s => s.tracks as LiveTrack[]);
      expect(new Set(nights.map(t => t.date)).size).toBe(r.nights);
      if (r.group === 'festival') expect(new Set(nights.map(t => t.venue)).size).toBe(1);
    }
    const rooms = (id: string) => new Set(liveRecords.find(r => r.id === id)!.sides.flatMap(s => (s.tracks as LiveTrack[]).map(t => t.venue)));
    expect([...rooms('franklin')]).toEqual(['Franklin Music Hall']);
    expect([...rooms('union-transfer')]).toEqual(['Union Transfer']);
    expect([...rooms('tla')]).toEqual(['Theatre of Living Arts']);
  });
  it('gives every set its own address', () => {
    const ids = sets.map(s => cue(s.ref));
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of sets) expect(cued(cue(s.ref))).toEqual(s.ref);
    expect(cued(cue(at(desk, 0, 1)))).toEqual(at(desk, 0, 1));
    for (const id of ['', 'nobody', '__proto__']) expect(cued(id)).toBeUndefined();
  });
  it('finds sets by artist, venue and genre', () => {
    expect(search('wisp')[0].track.title).toBe('Wisp');
    expect(search('union transfer').every(s => s.track.venue === 'Union Transfer')).toBe(true);
    for (const [name, n] of genres) {
      expect(search('', name)).toHaveLength(n);
      expect(search('', name).every(s => s.track.family === name)).toBe(true);
    }
    expect(search('no such act')).toEqual([]);
    expect(artistCount).toBe(new Set(tracks.map(t => t.title)).size);
  });
  it('keeps private and unconfirmed details off the site', () => {
    const allowed = ['title', 'date', 'venue', 'city', 'tour', 'stage', 'start', 'genre', 'family', 'post', 'songs', 'opener', 'closer', 'setlist', 'plays', 'times', 'clip', 'wide'];
    for (const t of tracks) expect(Object.keys(t).filter(k => !allowed.includes(k))).toEqual([]);
  });
  it('imports the whole collection with covers, pressings and grooves', () => {
    expect(shelf).toHaveLength(174);
    for (const r of shelf) {
      expect(existsSync(`public/vinyl/covers/${r.id}.webp`), r.title).toBe(true);
      expect(r.sides.length && r.sides.every((s: { tracks: string[] }) => s.tracks.length), r.title).toBeTruthy();
      expect(r.pressing.colors[0]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it('has a track for every object in the gatefold', () => {
    for (const k of keepsakes) expect(desk.sides[0].tracks[k.track]).toBeDefined();
  });
});

describe('addresses', () => {
  const views = ['Tracklist', 'Gatefold', 'Insert', 'Crates', 'Turntable'] as const;
  it('gives every view one that leads back to it', () => {
    for (const view of views) for (const crate of ['live', 'shelf'] as const) expect(places[address(view, crate, null)]).toBe(view);
    expect(address('Jacket', 'live', at(desk))).toBe('');
    expect(address('Crates', 'shelf', null)).not.toBe(address('Crates', 'live', null));
  });
  it('uses the track on the turntable, and falls back for records without track addresses', () => {
    expect(address('Turntable', 'live', at(desk))).toBe('crazy8s');
    expect(address('Turntable', 'shelf', at({ ...desk, crate: 'shelf' }))).toBe('turntable');
  });
  it('never gives a track the address of a view', () => {
    for (const id of Object.keys(places)) expect(cued(id)).toBeUndefined();
  });
});

describe('downloads', () => {
  it('asks again after a failure, and gives up in the end', async () => {
    let asked = 0;
    const after = (n: number) => () => ++asked > n ? Promise.resolve('here') : Promise.reject(new Error('dropped'));
    expect(await retry(after(2), [0, 0])).toBe('here');
    expect(asked).toBe(3);
    asked = 0;
    await expect(retry(after(9), [0, 0])).rejects.toThrow('dropped');
    expect(asked).toBe(3);
  });
});

describe('listening figures', () => {
  it('agree between the insert and the crate', () => {
    const [, name, plays] = rotation.find(([kind]) => kind === 'Album')!;
    const copies = shelf.filter((r: Release) => r.title.replace(/ \(.*/, '') === name);
    expect(copies.length).toBeGreaterThan(0);
    for (const r of copies) expect(r.plays!.toLocaleString('en-US')).toBe(plays);
  });
});

describe('things to find', () => {
  it('etches something different on both sides of every record', () => {
    const rows = [desk, ...liveRecords, ...shelf.map((r: Release, cell: number) => ({ ...r, cell, crate: 'shelf' }))] as Release[];
    const all = rows.flatMap(r => r.sides.map((_, i) => etching(r, i)));
    expect(new Set(all).size).toBe(all.length);
    expect(all.some(s => s.includes('undefined'))).toBe(false);
  });
  it('etches the number that is printed on the sleeve', () => {
    expect(etching(liveRecords.find(r => r.id === 'gov-ball-2026')!, 0)).toMatch(/^BG–LIVE 05–A/);
    expect(liveRecords.map(r => r.number).sort((a, b) => a! - b!)).toEqual(liveRecords.map((_, i) => i + 1));
  });
  it('keeps the hidden track off the tracklist but gives it an address', () => {
    expect(desk.sides.map(s => !!s.hidden)).toEqual([false, true]);
    expect(cue(bonus)).toBe('munchmatch');
    expect(cued('munchmatch')).toEqual(bonus);
    const { deck, phases } = settle(transport(start.deck, { type: 'play', to: bonus }));
    expect(phases).toContain('flipping');
    expect([deck.phase, deck.side, deck.track]).toEqual(['playing', 1, 0]);
  });
  it('holds the strobe dots still at the right speed and lets them creep off it', () => {
    for (const rpm of [33, 45] as const) {
      const at = (tempo: number) => { const m = { on: true, rpm, tempo }; return strobe(turns(m), m); };
      expect(at(0)).toBeCloseTo(0);
      expect(at(2)).toBeGreaterThan(0);
      expect(at(-2)).toBeCloseTo(-at(2));
    }
    expect(strobe(0, { on: false, rpm: 33, tempo: 0 })).toBe(0);
    expect(turn(desk)).toBeCloseTo(1.8);
  });
});
