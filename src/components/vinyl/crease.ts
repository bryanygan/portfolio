import * as T from 'three';
import { SLEEVE } from './crate';

// Card doesn't hinge, it bends: a strip of each cover beside the spine gives as
// the gatefold opens, and lies in a shallow gutter once it is flat.
const STRIP = .36, GUTTER = .075, BOW = .07;

// How far the card is off flat, `d` from the spine, with the cover turned by
// `angle`, and its slope there. `side` is 1 for the cover that swings. The other
// is a pocket, which can't sink while it is `full` near the spine.
export function bend(d: number, angle: number, side: 1 | -1, full = 0) {
  if (d >= STRIP) return { off: 0, slope: 0 };
  const u = d / STRIP, open = T.MathUtils.smoothstep(angle, Math.PI * .5, Math.PI * .97), strain = Math.sin(Math.max(0, Math.min(Math.PI, angle)));
  const gutter = side * GUTTER * open * (side < 0 ? 1 - full : 1), bow = (side > 0 ? -1 : .35) * BOW * strain;
  return { off: gutter * (1 - u) ** 2 + bow * 4 * u * (1 - u) ** 2, slope: (-2 * gutter * (1 - u) + bow * 4 * (1 - u) * (1 - 3 * u)) / STRIP };
}

// A cover with most of its slices in the strip that bends.
export function card(depth: number) {
  const g = new T.BoxGeometry(SLEEVE, SLEEVE, depth, 24, 1, 1), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / SLEEVE + .5, n = Math.round(u * 24), to = n <= 20 ? n / 20 * STRIP / SLEEVE : STRIP / SLEEVE + (n - 20) / 4 * (1 - STRIP / SLEEVE);
    p.setX(i, (to - .5) * SLEEVE);
    // The print on the front and the back stays where it was.
    uv.setX(i, g.attributes.normal.getZ(i) < -.5 ? 1 - to : to);
  }
  return g;
}

// Worn board along the fold: a dark gutter, two scored lines, and ink that has
// cracked and rubbed away to bare card. `x` runs from the spine outwards.
function wear(outside: boolean) {
  const c = document.createElement('canvas');
  c.width = 192; c.height = 2048;
  const g = c.getContext('2d')!;
  let seed = outside ? 7 : 3;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const shade = g.createLinearGradient(0, 0, 192, 0);
  shade.addColorStop(0, `rgba(12,10,24,${outside ? .3 : .62})`); shade.addColorStop(.16, `rgba(12,10,24,${outside ? .1 : .26})`); shade.addColorStop(.7, 'rgba(12,10,24,0)');
  g.fillStyle = shade; g.fillRect(0, 0, 192, 2048);
  for (const [at, strength] of outside ? [[74, .55]] : [[34, 1], [92, .5]]) {
    // The score: a groove with a lit lip.
    g.fillStyle = `rgba(10,8,20,${.34 * strength})`; g.fillRect(at, 0, 4, 2048);
    g.fillStyle = `rgba(255,246,226,${.2 * strength})`; g.fillRect(at + 4, 0, 3, 2048);
    // Rubbed through in short lengths, more at the ends where it is handled.
    for (let y = 0; y < 2048;) {
      const ends = Math.abs(y / 1024 - 1) ** 3, long = 6 + random() * 60;
      if (random() < .42 + ends * .5) { g.fillStyle = `rgba(255,244,220,${(.25 + random() * .55) * strength})`; g.fillRect(at - 1 + random() * 4, y, 1 + random() * 2.6, long); }
      y += long + random() * 26;
    }
    // Fine cracks running off it.
    g.lineWidth = 1.1;
    for (let i = 0; i < 230 * strength; i++) {
      let x = at + random() * 4, y = random() * 2048;
      const way = random() < .5 ? -1 : 1;
      g.strokeStyle = `rgba(255,244,220,${.12 + random() * .36})`;
      g.beginPath(); g.moveTo(x, y);
      for (let n = 0; n < 3; n++) g.lineTo(x += way * (2 + random() * 8), y += (random() - .5) * 11);
      g.stroke();
    }
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// Lays the worn strips on the two covers and returns what bends it all.
export function crease(lid: T.Mesh, base: T.Mesh) {
  const inside = wear(false), outside = wear(true);
  const parts: { p: T.BufferAttribute; n: T.BufferAttribute; at: Float32Array; side: 1 | -1; box: boolean; back: boolean }[] = [];
  const track = (mesh: T.Mesh, side: 1 | -1, box: boolean, back = false) => {
    const p = mesh.geometry.attributes.position as T.BufferAttribute, n = mesh.geometry.attributes.normal as T.BufferAttribute;
    parts.push({ p, n, at: (p.array as Float32Array).slice(), side, box, back });
  };
  const strip = (cover: T.Mesh, side: 1 | -1, z: number, map: T.Texture) => {
    const g = new T.PlaneGeometry(STRIP, SLEEVE, 20, 1), back = z < 0;
    g.translate(STRIP / 2 - SLEEVE / 2, 0, z);
    if (back) {
      // Seen from the other side, so its triangles wind the other way.
      const index = g.index!;
      for (let i = 0; i < index.count; i += 3) { const a = index.getX(i); index.setX(i, index.getX(i + 1)); index.setX(i + 1, a); }
      for (let i = 0; i < g.attributes.normal.count; i++) g.attributes.normal.setZ(i, -1);
    }
    const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: .85, envMapIntensity: .8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
    mesh.receiveShadow = true;
    cover.add(mesh);
    track(mesh, side, false, back);
  };
  track(lid, 1, true); track(base, -1, true);
  strip(lid, 1, -.0145, inside); strip(base, -1, .0265, inside); strip(lid, 1, .0145, outside);
  let was = 0, had = 0;
  return (angle: number, full: number) => {
    if (Math.abs(angle - was) + Math.abs(full - had) < 1e-4) return;
    was = angle; had = full;
    for (const { p, n, at, side, box, back } of parts) {
      for (let i = 0; i < p.count; i++) {
        const { off, slope } = bend(at[i * 3] + SLEEVE / 2, angle, side, full);
        p.setZ(i, at[i * 3 + 2] + off);
        // Only the two big faces of a box turn towards the light.
        if (box && Math.abs(n.getZ(i)) < .5) continue;
        const way = (box ? n.getZ(i) < 0 : back) ? -1 : 1, long = Math.hypot(1, slope);
        n.setXYZ(i, -slope * way / long, 0, way / long);
      }
      p.needsUpdate = n.needsUpdate = true;
    }
  };
}
