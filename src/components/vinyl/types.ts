export type Kind = 'solid' | 'splatter' | 'smoke' | 'marble' | 'split' | 'smash' | 'burst' | 'swirl' | 'galaxy' | 'glitter' | 'picture';
export interface Pressing { kind: Kind; colors: string[]; opacity: number; name?: string; image?: string }

export interface LiveTrack {
  title: string; date: string; venue?: string; city: string; tour?: string;
  songs?: number; opener?: string; closer?: string; setlist?: string;
  stage?: string; start?: string; genre?: string; family?: string; post?: { url: string; views: string };
  plays?: number; times?: number; clip?: string; wide?: boolean;
}
export interface ProjectTrack { title: string; story: string; url: string; link: string }
export interface AlbumTrack { title: string }
export type Track = LiveTrack | ProjectTrack | AlbumTrack;

// A hidden side isn't mentioned until it is the one playing.
export interface Side { name: string; tracks: Track[]; hidden?: boolean }
export interface Release {
  id: string; crate: 'live' | 'shelf' | 'desk';
  title: string; artist: string; cover: string; edge: string;
  pressing: Pressing; sides: Side[];
  size: 7 | 12; heart?: boolean; ink?: string; paper?: string;
  group?: 'festival' | 'venue'; years?: string; nights?: number;
  year?: number | null; label?: string; country?: string; edition?: string; discs?: number;
  cell?: number; number?: number;
  signed?: boolean; added?: string; plays?: number; url?: string;
}
export type View = 'Jacket' | 'Tracklist' | 'Gatefold' | 'Insert' | 'Crates' | 'Turntable';
export interface Ref { record: Release; side: number; track: number }
