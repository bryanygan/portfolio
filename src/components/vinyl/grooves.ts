// Deck geometry in model units (10 cm), measured from the spindle. Keep in
// step with models/turntable.py. x is right, y is towards the back.
export const pivot = { x: 1.67, y: 1.35 };
export const armLength = 2.3;
export const discRadius = 1.5;
const outer = 1.42, inner = .62;

// Seven-inch grooves are the same drawing at 7/12 scale.
export const scaleOf = (size: 7 | 12) => size / 12;

export function grooveRadius(index: number, count: number, size: 7 | 12 = 12) {
  return (outer - (outer - inner) * index / count) * scaleOf(size);
}

// The locked groove at the end of a side.
export const lockedRadius = (size: 7 | 12 = 12) => .585 * scaleOf(size);
// Inside this is the label.
export const labelRadius = (size: 7 | 12 = 12) => .5 * scaleOf(size);

export function nearestGroove(radius: number, count: number, size: 7 | 12 = 12) {
  const index = Math.floor((outer - radius / scaleOf(size)) * count / (outer - inner));
  return Math.max(0, Math.min(count - 1, index));
}

// Arm rotation about the vertical that puts the stylus on a radius. Zero is
// the rest position, pointing at the front of the deck.
export function armYaw(radius: number) {
  const reach = Math.hypot(pivot.x, pivot.y);
  const bend = Math.acos((reach ** 2 + armLength ** 2 - radius ** 2) / (2 * reach * armLength));
  return Math.atan2(-pivot.y, -pivot.x) + bend + Math.PI / 2;
}

export function stylusAt(yaw: number) {
  return { x: pivot.x + armLength * Math.sin(yaw), y: pivot.y - armLength * Math.cos(yaw) };
}
