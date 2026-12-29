// The credits insert in the hand. It turns about its middle, like the jacket.
export const SHEET = 3;
export const TILT = .6;

// Let go after turning it by `angle`, still going at `speed` radians a
// millisecond: 1 or -1 if it carries on over to its other side, or 0 to swing back.
export function settle(angle: number, speed: number): -1 | 0 | 1 {
  const thrown = angle + speed * 350;
  return Math.abs(thrown) > Math.PI / 2 && thrown * angle > 0 ? thrown > 0 ? 1 : -1 : 0;
}
