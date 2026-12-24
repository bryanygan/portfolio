// The hand on the turntable's own controls: start/stop, the two speeds and the tempo fader.
import type { Release } from './types';

export interface Motor { on: boolean; rpm: 33 | 45; tempo: number }
export type Control = 'power' | 33 | 45 | 'tempo';
export const RANGE = 8;
const real = { 33: 100 / 3, 45: 45 };

// The speed a record was cut at.
export const cut = (r?: Release | null) => r?.size === 7 ? 45 : 33;
// Turns a minute, once it is up to speed.
export const turns = (m: Motor) => m.on ? real[m.rpm] * (1 + m.tempo / 100) : 0;
// How fast the music goes, where 1 is as it was recorded.
export const pace = (m: Motor, r?: Release | null) => turns(m) / real[cut(r)];
// To a tenth of a percent, with a notch in the middle.
export const tempo = (v: number) => Math.abs(v) < .35 ? 0 : Math.round(Math.max(-RANGE, Math.min(RANGE, v)) * 10) / 10;
export const percent = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;
