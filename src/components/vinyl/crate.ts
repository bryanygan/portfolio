import * as T from 'three';
import type { Release } from './types';
import { Glide } from './motion';

export const SLEEVE = 3.15;
const NEAR = 8, POOL = NEAR + 2, FRONT = 1.95, WALL = 2.02;
// Leaning sleeves fan from a line above their top edges, so none of them cross.
const FAN = 4.4, REACH = 2.22;

// Sleeves are one instanced mesh, all printed from a small sheet of covers.
// The few you can see up close get a full-size print on top once it loads.
export const ACROSS = 14;
export function createCrate(shell: T.Object3D, load: (url: string, fetch: boolean) => T.Texture | null) {
  const group = new T.Group();
  group.add(shell);
  const pos = new Glide(0, .085);
  let list: Release[] = [], boxes: T.InstancedMesh | null = null;
  const faces = Array.from({ length: POOL }, () => {
    const face = new T.Mesh(new T.PlaneGeometry(SLEEVE, SLEEVE), new T.MeshStandardMaterial({ roughness: .62 }));
    face.matrixAutoUpdate = false;
    face.receiveShadow = true;
    group.add(face);
    return face;
  });
  const uniforms = { sheet: { value: null as T.Texture | null }, rows: { value: 1 }, printed: { value: 0 } };
  const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), s = new T.Vector3();
  // How far each sleeve is nudged up under the pointer.
  const nudged = new Map<number, Glide>();
  const pitchOf = () => Math.min(.26, 3.75 / Math.max(1, list.length));

  // The list starts at the back, so the first record never hides the rest.
  const depthOf = (i: number) => FRONT - Math.max(0, list.length - 1 - i) * pitchOf();

  function matrix(i: number) {
    const d = i - pos.value, turn = T.MathUtils.smootherstep(d, 0, 1);
    const z = depthOf(i) - .12 + turn * .06 - (1 - turn) * .1;
    const back = Math.min(.2, Math.atan(Math.max(0, z + WALL) / FAN)), front = Math.min(.46, Math.atan((REACH - z) / FAN));
    const angle = -back + turn * (back + front);
    const near = Math.max(0, 1 - Math.abs(d));
    const small = list[i].size === 7 ? .6 : 1;
    const lift = (nudged.get(i)?.value ?? 0) + 1.02 * near * near * (3 - 2 * near) + (d < 0 && d > -5 ? .05 * (5 + d) * (1 - near) : 0);
    e.set(angle, 0, 0);
    q.setFromEuler(e);
    s.set(small, small, 1);
    // Rise within the sleeve's own plane, so it slides past its neighbours.
    v.set(0, SLEEVE * small / 2 + lift + (1 - small) * 1.1, 0).applyQuaternion(q);
    v.y += .1;
    v.z += z;
    return m.compose(v, q, s);
  }

  return {
    group, pos,
    get list() { return list; },
    get boxes() { return boxes; },
    get thick() { return Math.min(.045, pitchOf() * .82); },
    print(sheet: T.Texture) { uniforms.sheet.value = sheet; uniforms.printed.value = 1; },
    fill(next: Release[]) {
      if (next === list) return;
      list = next;
      nudged.clear();
      if (boxes) { group.remove(boxes); boxes.geometry.dispose(); (boxes.material as T.Material).dispose(); boxes.dispose(); }
      const thick = Math.min(.045, pitchOf() * .82);
      const box = new T.BoxGeometry(SLEEVE, SLEEVE, thick), paper = new T.MeshStandardMaterial({ roughness: .66 });
      box.setAttribute('cell', new T.InstancedBufferAttribute(new Float32Array(list.map(r => r.cell ?? 0)), 1));
      uniforms.rows.value = Math.ceil(list.length / ACROSS);
      paper.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float cell; uniform float rows; varying vec3 vPrint;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            vPrint = vec3((mod(cell, ${ACROSS}.) + .01 + uv.x * .98) / ${ACROSS}., 1. - (floor(cell / ${ACROSS}.) + .99 - uv.y * .98) / rows, normal.z);`);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D sheet; uniform float printed; varying vec3 vPrint;')
          .replace('#include <color_fragment>', '#include <color_fragment>\nif (printed > .5 && vPrint.z > .5) diffuseColor.rgb = texture2D(sheet, vPrint.xy).rgb;');
      };
      boxes = new T.InstancedMesh(box, paper, list.length);
      boxes.castShadow = boxes.receiveShadow = true;
      boxes.frustumCulled = false;
      const c = new T.Color();
      list.forEach((r, i) => boxes!.setColorAt(i, c.set(r.edge)));
      group.add(boxes);
    },
    // The one under the pointer rises a little, only it, and settles back after.
    nudge(over: number, dt: number) {
      let moving = false;
      if (list[over] && !nudged.has(over)) nudged.set(over, new Glide(0, .045));
      for (const [i, up] of nudged) if (up.step(i === over ? .13 : 0, dt)) moving = true; else if (i !== over) nudged.delete(i);
      return moving;
    },
    // Look at the stack as if nothing were nudged, so a sleeve can't slip out from
    // under the pointer, nor hide the ones behind it.
    atRest<R>(look: () => R) {
      const saved = [...nudged].map(([i, up]) => [i, up, up.value] as const).filter(([i]) => { boxes?.getMatrixAt(i, m); return m.elements[0] > .01; });
      const set = (on: boolean) => { for (const [i, up, value] of saved) { up.value = on ? value : 0; boxes?.setMatrixAt(i, matrix(i)); } };
      set(false);
      const seen = look();
      set(true);
      return seen;
    },
    // `gone` are the records currently out of the crate.
    step(target: number, dt: number, gone: number[]) {
      const moving = pos.step(target, dt);
      if (!boxes) return moving;
      const thick = (boxes.geometry as T.BoxGeometry).parameters.depth;
      for (let i = 0; i < list.length; i++) {
        matrix(i);
        if (gone.includes(i)) m.scale(s.set(1e-4, 1e-4, 1e-4));
        boxes.setMatrixAt(i, m);
      }
      boxes.instanceMatrix.needsUpdate = true;
      boxes.computeBoundingSphere();
      const first = Math.max(0, Math.floor(pos.value) - 1);
      // Racing past records shouldn't download every one of them.
      const settling = Math.abs(target - pos.value) < 3;
      for (let n = 0; n < POOL; n++) {
        // Stable slot per record, so textures don't hop between faces. The last
        // two are for the front of the crate, which stays in view when you have
        // flipped past it.
        const front = n >= NEAR, i = front ? list.length - 1 - n + NEAR : first + ((n - first) % NEAR + NEAR) % NEAR, face = faces[n];
        const map = i >= 0 && i < list.length && !gone.includes(i) && !(front && i < first + NEAR) ? load(list[i].cover, settling) : null;
        face.visible = !!map;
        if (!map) continue;
        if (face.material.map !== map) {
          const fresh = !face.material.map;
          face.material.map = map;
          if (fresh) face.material.needsUpdate = true;
        }
        face.matrix.copy(matrix(i)).multiply(new T.Matrix4().makeTranslation(0, 0, thick / 2 + .002));
      }
      return moving;
    },
    focusZ() { return depthOf(pos.value); },
    poseOf(i: number) {
      // Relative to the crate, like everything else that belongs to it.
      const p = new T.Vector3(), r = new T.Quaternion();
      matrix(i).decompose(p, r, s);
      return { p, q: r };
    },
  };
}
