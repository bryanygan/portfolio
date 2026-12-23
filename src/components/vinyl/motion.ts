import * as T from 'three';

// Two chained exponential followers: soft start, soft landing, no overshoot,
// and safe to retarget halfway through a move.
export class Glide {
  private mid: number;
  value: number;
  constructor(value = 0, public tau = .12) { this.value = this.mid = value; }
  step(target: number, dt: number) {
    const k = 1 - Math.exp(-dt / this.tau);
    this.mid += (target - this.mid) * k;
    this.value += (this.mid - this.value) * k;
    if (Math.abs(target - this.value) + Math.abs(target - this.mid) < 1e-4) { this.jump(target); return false; }
    return true;
  }
  jump(value: number) { this.value = this.mid = value; }
}

export interface Pose { p: T.Vector3; q: T.Quaternion }
export const pose = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Pose =>
  ({ p: new T.Vector3(x, y, z), q: new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')) });

export class PoseGlide {
  private p = new T.Vector3();
  private q = new T.Quaternion();
  constructor(private object: T.Object3D, start: Pose, private tau = .15) { this.jump(start); }
  step(to: Pose, dt: number) {
    const k = 1 - Math.exp(-dt / this.tau), o = this.object;
    this.p.lerp(to.p, k); this.q.slerp(to.q, k);
    o.position.lerp(this.p, k); o.quaternion.slerp(this.q, k);
    if (o.position.distanceTo(to.p) + this.p.distanceTo(to.p) + o.quaternion.angleTo(to.q) < 1e-3) { this.jump(to); return false; }
    return true;
  }
  // Same place on screen, new parent.
  shift(dx: number) { this.p.x += dx; this.object.position.x += dx; }
  jump(to: Pose) {
    this.p.copy(to.p); this.q.copy(to.q);
    this.object.position.copy(to.p); this.object.quaternion.copy(to.q);
  }
}

// Eased progress of a sub-range of a phase.
export function span(t: number, from: number, to: number) {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * x * (x * (x * 6 - 15) + 10);
}
