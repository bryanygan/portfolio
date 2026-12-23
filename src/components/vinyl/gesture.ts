// What a hand on the credits insert means. Lengths are in sheet units, where
// the sheet is 3 across, except `dx`, `dy` and `speed`, which are in pixels.
export type Way = -1 | 0 | 1;
export const SHEET = 3;

// Which way a grab at `x` would turn the page: inward from the nearer edge, or
// 0 over the middle. Fingers get a wider edge than a mouse.
export const edgeAt = (x: number, touch = false): Way => Math.abs(x) < SHEET * (touch ? .23 : .3) ? 0 : x > 0 ? -1 : 1;

// How far the page has turned, for a grab at `from` dragged to `to`. The edge
// stays under the pointer, so half way across is edge-on.
export const turnAt = (from: number, to: number) => Math.acos(Math.max(-1, Math.min(1, to / from)));

// How far off centre the sheet may lie: most of it stays in the free part of the window.
export const reach = (free: number) => Math.max(0, free / 2 - SHEET * .1);
export const keep = (v: number, limit: number) => Math.max(-limit, Math.min(limit, v));

// Let go: which way the page flips, or 0 to leave it as it is.
// `turning` is the way an edge was being turned, or 0 if the sheet was moving.
// `ms` counts from when the drag set off, `speed` is sideways as it was let go.
export function released(d: { turning: Way; from: number; to: number; dx: number; dy: number; ms: number; speed: number }): Way {
  const way = Math.sign(d.dx) as Way;
  const flick = d.ms < 260 && Math.abs(d.dx) > 36 && Math.abs(d.dx) > 2 * Math.abs(d.dy) && d.speed * way > .25;
  if (flick && (!d.turning || way === d.turning)) return way;
  // Past a third of the way across, unless it was thrown back.
  return d.turning && (1 - d.to / d.from) / 2 > 1 / 3 && d.speed * d.turning > -.4 ? d.turning : 0;
}
