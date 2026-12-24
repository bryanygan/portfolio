// What is scratched into the run-out of each side, beside the label.
import type { Release } from './types';

const lines = {
  desk: ['MADE AFTER HOURS', 'YOU FOUND THE B-SIDE'],
  live: ['ONE MORE SONG', 'LOUDER UP FRONT', 'EARS STILL RINGING', 'HOUSE LIGHTS UP', 'MEET AT THE MERCH TABLE', 'LAST TRAIN HOME', 'HOLD MY SPOT'],
  shelf: ['PLAY IT LOUD', 'CLEAN HANDS ONLY', 'FLIP ME OVER', 'NO SKIPPING', 'ONE MORE SPIN', 'WORTH THE DIG', 'FILE UNDER FAVORITES'],
};

export function etching(record: Release, side: number) {
  const { name } = record.sides[side], own = lines[record.crate], cell = record.cell ?? 0;
  // The number on the sleeve for mine, the Discogs release for the rest.
  const matrix = record.crate === 'desk' ? 'BG–001' : record.crate === 'live' ? 'BG–LIVE ' + String(record.number).padStart(2, '0') : record.id;
  return `${matrix}–${name} · ${own[(cell * 3 + side) % own.length]}`;
}
