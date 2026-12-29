import type { Ref, Release } from './types';

// Choosing a track is the only input. Everything a hand would do in between
// (sleeve, spindle, flip, needle) is a phase that plays out by itself.
export type Phase = 'empty' | 'loading' | 'aiming' | 'lowering' | 'playing'
  | 'lifting' | 'raised' | 'parking' | 'flipping' | 'unloading';

export interface Deck {
  phase: Phase;
  record: Release | null;
  side: number;
  track: number;
  // Where the needle is headed. Null once it is there, or while paused.
  want: Ref | null;
}
export type Action = { type: 'play'; to: Ref } | { type: 'toggle' } | { type: 'advance' };

export const durations: Partial<Record<Phase, number>> = {
  loading: 2600, aiming: 750, lowering: 520, lifting: 420, parking: 650, flipping: 1250, unloading: 1900,
};
// How long the last track goes round at its own speed before the needle
// reaches the locked groove.
export const RUNOUT = 180e3;
export const idle: Deck = { phase: 'empty', record: null, side: 0, track: 0, want: null };

// After the arm is clear: go straight to a groove, or park and swap the disc.
function route(s: Deck): Deck {
  const { want } = s;
  if (!want) return { ...s, phase: 'raised' };
  if (want.record.id === s.record?.id && want.side === s.side) return { ...s, phase: 'aiming', track: want.track };
  return { ...s, phase: 'parking' };
}

export function transport(s: Deck, action: Action): Deck {
  if (action.type === 'play') {
    const { to } = action;
    const next = { ...s, want: to };
    if (s.phase === 'empty') return { phase: 'loading', record: to.record, side: to.side, track: to.track, want: to };
    if (s.phase === 'playing') {
      const same = to.record.id === s.record!.id && to.side === s.side && to.track === s.track;
      return same ? s : { ...next, phase: 'lifting' };
    }
    if (s.phase === 'lowering') return { ...next, phase: 'lifting' };
    if (s.phase === 'raised' || s.phase === 'aiming') return route(next);
    return next;
  }
  if (action.type === 'toggle') {
    if (s.phase === 'playing') return { ...s, phase: 'lifting', want: null };
    if (s.phase === 'raised') return { ...s, phase: 'lowering' };
    return s;
  }
  switch (s.phase) {
    case 'loading': case 'flipping': return route(s);
    case 'aiming': return { ...s, phase: 'lowering' };
    case 'lowering': return { ...s, phase: 'playing', want: null };
    case 'lifting': return route(s);
    case 'parking':
      // Changed their mind while the arm was on its way back.
      if (s.want!.record.id === s.record!.id && s.want!.side === s.side) return route(s);
      // Sides A and B share a disc. Anything else is another disc in the sleeve.
      return s.want!.record.id === s.record!.id && s.want!.side >> 1 === s.side >> 1
        ? { ...s, phase: 'flipping', side: s.want!.side, track: s.want!.track }
        : { ...s, phase: 'unloading' };
    case 'unloading':
      return { ...s, phase: 'loading', record: s.want!.record, side: s.want!.side, track: s.want!.track };
    default: return s;
  }
}
