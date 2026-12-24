import { art } from './art';
import live from './data/live.json';
import { retry } from './retry';
import type { LiveTrack, Pressing, Ref, Release, View } from './types';

// The published site plays concert clips from Cloudflare R2. On my computer they
// come from public/vinyl/live, so new ones show before they are uploaded.
export const videos = import.meta.env?.PUBLIC_VIDEOS ?? (import.meta.env?.PROD ? 'https://media.bryangan.com' : '');

export const profile = 'https://www.tiktok.com/@bghyped';

// TikTok Analytics overview, as of Dec 21, 2026, labelled May 27 to present. The post export has a
// different scope, so don't sum it to get the account totals.
export const analytics = [
  ['2.6M', 'post views'], ['379K', 'likes'], ['20K', 'shares'],
  ['4K', 'comments'], ['16.2K', 'profile views'],
];

export const desk: Release = {
  id: 'desk', crate: 'desk', title: 'Off the Clock', artist: 'Bryan Gan', year: 2026, size: 12,
  cover: art('/vinyl/cover.webp'), edge: '#2f3f9f', ink: '#1b2c86', paper: '#ffedc9',
  // The sun and the sky off the cover.
  pressing: { kind: 'burst', colors: ['#1f37bd', '#ff6a30', '#15206f'], opacity: 1, name: 'Cobalt with sunset burst' },
  sides: [{
    name: 'A',
    tracks: [
      {
        title: 'Crazy8s',
        story: 'A card game with a grudge. Stack a draw card, knock someone out, and keep the hand going even if a friend drops offline.',
        url: 'https://crazy8s.me/', link: 'Play Crazy8s',
      },
      {
        title: 'GearMatch',
        story: 'What makes a pair of headphones worth it to you? I built a quiz that weighs your priorities and explains every pick, from audio gear to gaming mice.',
        url: 'https://gearmatch.app/', link: 'Find your setup',
      },
      {
        title: 'Event Tracker',
        story: 'Concert announcements and Sixers home games all in one place. I built this to catch Philly presales and turn a packed calendar into ideas for my next video.',
        url: 'https://events.bryangan.com/', link: 'Explore Event Tracker',
      },
    ],
  }, {
    name: 'B', hidden: true,
    tracks: [{
      title: 'MunchMatch',
      story: 'Can’t agree on dinner? Swipe on dishes until it learns your taste, then let it pick a top three. It began as a prototype with three teammates, and I rebuilt it on my own as a mobile app.',
      url: 'https://munchmatch.bryangan.com', link: 'Try the prototype',
    }],
  }],
};

export const liveSheet = art('/vinyl/live/covers.webp');
export const liveRecords: Release[] = live.map((r, cell) => ({
  ...r, cell, crate: 'live', group: r.group as Release['group'], artist: r.group === 'festival' ? 'Festival' : 'Venue', cover: art(`/vinyl/live/${r.id}.webp`), edge: r.ink, size: 12,
  pressing: r.pressing as Pressing,
  sides: r.sides as { name: string; tracks: LiveTrack[] }[],
}));
export interface LiveSet { ref: Ref; track: LiveTrack }
export const sets: LiveSet[] = liveRecords.flatMap(record => record.sides.flatMap((s, side) =>
  (s.tracks as LiveTrack[]).map((track, i) => ({ ref: { record, side, track: i }, track })))).sort((a, b) => b.track.date.localeCompare(a.track.date));
const count = (values: (string | undefined)[]) => {
  const n = new Map<string, number>();
  for (const v of values) if (v) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]);
};
const artists = count(sets.map(s => s.track.title));
export const artistCount = artists.length;
// Families with only a set or two stay searchable without taking up a button.
export const genres = count(sets.map(s => s.track.family)).filter(([, n]) => n > 2);
export const nights = new Set(sets.map(s => s.track.date)).size;
export const mostSeen = artists.filter(([, n]) => n === artists[0][1]);

export function search(query: string, family?: string) {
  const q = query.trim().toLowerCase();
  const rank = ({ track }: LiveSet) => track.title.toLowerCase().startsWith(q) ? 0 : track.title.toLowerCase().includes(q) ? 1 : 2;
  return sets.filter(({ ref, track: t }) => (!family || t.family === family)
    && [t.title, t.venue, t.city, t.tour, t.genre, t.family, ref.record.title, t.date.slice(0, 4)].join(' ').toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b));
}

// Every set has its own address, such as /vinyl#wisp-261002.
const slug = (s: string) => s.normalize('NFKD').replace(/\$/g, 's').replace(/[^\w ]/g, '').trim().toLowerCase().replace(/\s+/g, '-');
export function cue({ record, side, track }: Ref) {
  const t = record.sides[side].tracks[track];
  return record.crate === 'shelf' ? '' : slug(t.title) + ('date' in t ? '-' + t.date.slice(2).replace(/-/g, '') : '');
}
export const cued = (id: string): Ref | undefined => id ? [...desk.sides.flatMap((s, side) => s.tracks.map((_, i) => at(desk, side, i))), ...sets.map(s => s.ref)].find(r => cue(r) === id) : undefined;

// So does everywhere else on the album, which is what makes Back work.
export const places: Record<string, View> = { tracklist: 'Tracklist', gatefold: 'Gatefold', insert: 'Insert', crates: 'Crates', collection: 'Crates', turntable: 'Turntable' };
export function address(view: View, crate: 'live' | 'shelf', on: Ref | null) {
  if (view === 'Jacket') return '';
  if (view === 'Crates') return crate === 'live' ? 'crates' : 'collection';
  return (view === 'Turntable' && on && cue(on)) || view.toLowerCase();
}

export async function loadShelf(): Promise<Release[]> {
  const rows = await retry(async () => {
    const res = await fetch(art('/vinyl/collection.json'));
    if (!res.ok) throw new Error('Collection ' + res.status);
    return res.json();
  }) as (Omit<Release, 'sides' | 'crate' | 'cover'> & { sides: { name: string; tracks: string[] }[] })[];
  return rows.map((r, cell) => ({
    ...r, cell, crate: 'shelf', cover: art(`/vinyl/covers/${r.id}.webp`),
    sides: r.sides.map(s => ({ name: s.name, tracks: s.tracks.map(title => ({ title })) })),
  }));
}

export const at = (record: Release, side = 0, track = 0): Ref => ({ record, side, track });

// Raw scrobble counts from the Aug 2020 to Dec 2026 export.
export const scrobbles = 116575;
// Donda takes in the deluxe edition, as it does in the crate.
export const rotation = [['Artist', 'Playboi Carti', '5,103'], ['Album', 'Donda', '1,665'], ['Track', 'Location', '330']];

// Kept in step with src/components/sections/Experience.astro on the main site.
export const credits = [
  ['2027', 'Burns Engineering', 'IT Co-op, starting March'],
  ['2026', 'PCOM', 'Information Technology Services Co-op'],
  ['2025', 'Drexel University', 'IMS Classroom AV & Graphics Lab Assistant'],
  ['2024', 'Advantage Solutions', 'Amazon Fresh Brand Ambassador'],
];

// The hidden track, in the takeout box.
export const bonus = at(desk, 1);
export const keepsakes = [
  { name: 'Headphones', x: 23, y: 30, track: 1 },
  { name: 'Ticket stub', x: 16, y: 82, track: 2 },
  { name: 'Eight of hearts', x: 75, y: 77, track: 0 },
];
