import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { art } from './art';
import { ACROSS, createCrate, SLEEVE } from './crate';
import { card, crease } from './crease';
import { desk as own, liveSheet } from './catalog';
import { createDisc, labelArt } from './disc';
import { settle, SHEET, TILT } from './gesture';
import { etching } from './etching';
import { armYaw, grooveRadius, labelRadius, lockedRadius, nearestGroove } from './grooves';
import { Glide, PoseGlide, pose, span, type Pose } from './motion';
import { retry } from './retry';
import { percent, strobe, tempo, turns, type Control, type Motor } from './motor';
import { durations, type Deck } from './transport';
import type { Release, View } from './types';

export interface StageState {
  view: View; open: boolean; flipped: boolean;
  crate: 'live' | 'shelf'; index: number; pulled: boolean;
  live: Release[]; shelf: Release[]; desk: Release;
  deck: Deck; motor: Motor;
  // The needle is in the locked groove, and the run-out has been read.
  locked: boolean; etched: boolean;
}
export type StageEvent =
  | { type: 'open' } | { type: 'insert' } | { type: 'desk' }
  | { type: 'browse'; index: number } | { type: 'nudge'; by: number } | { type: 'pull' } | { type: 'putback' } | { type: 'play' }
  | { type: 'progress'; value: number } | { type: 'arrived'; what: 'crates' | 'deck' } | { type: 'failed'; what: 'crates' | 'deck' }
  | { type: 'cue'; track: number } | { type: 'hover'; track: number | null }
  | { type: 'power' } | { type: 'rpm'; rpm: 33 | 45 } | { type: 'tempo'; tempo: number }
  | { type: 'handled' } | { type: 'again' } | { type: 'flip'; on: boolean } | { type: 'turn' } | { type: 'etching' };
interface Page { el: HTMLElement; name: string; object: T.Object3D; back?: boolean; z: number }
type Station = 'home' | 'live' | 'shelf' | 'deck';

const DECK_Y = .78, SPIN = { x: -.5, z: -.02 }, DISC_Y = DECK_Y + .239;
const ORDER: Station[] = ['home', 'live', 'shelf', 'deck'];
// Height at which a held sleeve clears the crate and everything leaning in it.
const CLEAR = 5.1;
// How far a disc slides to be all the way out of a 12 inch sleeve.
const EDGE = 3.3;
// Nearer in than this, the insert and the disc are out of sight in their pocket.
const TUCKED = .075;
// Where a hand can work the turntable, as x and z on its top plate, and how far
// the fader slides for one percent.
const KEYS = [['power', -2.02, 1.52, .23], [33, -1.66, 1.665, .12], [45, -1.42, 1.665, .12]] as const;
const FADER = { x: 1.93, z: .5, step: .078 };
const FOV = 26;

export async function mount(canvas: HTMLCanvasElement, emit: (e: StageEvent) => void) {
  const root = canvas.closest<HTMLElement>('.pressing')!;
  if (!canvas.getContext('webgl2', { alpha: true, antialias: true })) throw new Error('WebGL 2 is unavailable');
  const gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
  const sharp = Math.min(devicePixelRatio, 1.75), phone = matchMedia('(max-width: 860px), (max-height: 520px)').matches;
  gl.setPixelRatio(sharp);
  gl.toneMapping = T.NeutralToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(FOV, 1, .5, 90);

  // --- Light: a soft room with two strip boxes, which is what makes grooves read.
  const studio = new T.Scene();
  studio.background = new T.Color(.62, .6, .57);
  const box = (w: number, h: number, power: number, x: number, y: number, z: number) => {
    const b = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(power, power * .97, power * .92), side: T.DoubleSide }));
    b.position.set(x, y, z);
    b.lookAt(0, 0, 0);
    studio.add(b);
  };
  box(9, 3, 6, -6, 8, 2); box(2, 9, 5, 9, 4, 3); box(12, 2, 2.4, 0, 5, -10); box(8, 8, .12, 0, 2, 12); box(30, 30, .3, 0, -8, 0);
  const pmrem = new T.PMREMGenerator(gl);
  const environment = pmrem.fromScene(studio, .02);
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = .95;
  // Flat fill keeps the printed sleeves close to their real colours, without
  // the specular glare a front light puts on upright vinyl.
  scene.add(new T.AmbientLight(0xffffff, 1.35));
  const sun = new T.DirectionalLight(0xfff3e2, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 7, bottom: -7, near: 1, far: 34 });
  sun.shadow.normalBias = .02;
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  const floor = new T.Mesh(new T.PlaneGeometry(90, 40), new T.ShadowMaterial({ color: 0x2a1c0c, opacity: .26, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Each station has its own space. Whichever one you go to next is set down
  // right beside the one you are leaving, so no trip passes a third.
  const roots = Object.fromEntries(ORDER.map(name => [name, new T.Group()])) as Record<Station, T.Group>;
  scene.add(...Object.values(roots));
  const spot = (name: Station) => roots[name].position.x;
  const onstage = new Set<Station>(['home']);
  let here: Station = 'home', hereShot = { dist: 14, ox: 0 }, leftFrom = 0;

  // --- Textures: covers load on demand and the oldest are dropped.
  const loader = new T.TextureLoader();
  const covers = new Map<string, { map: T.Texture; ready: boolean }>();
  function prepare(map: T.Texture) {
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  }
  function cover(url: string, fetch = true) {
    if (url === own.cover) return front;
    let hit = covers.get(url);
    if (hit) { covers.delete(url); covers.set(url, hit); return hit.ready ? hit.map : null; }
    if (!fetch) return null;
    const entry = { ready: false, map: prepare(loader.load(url, async map => {
      // Unpack the picture before the next frame needs it.
      await (map.image as HTMLImageElement).decode?.().catch(() => {});
      entry.ready = true;
      wake();
    }, undefined, () => window.setTimeout(() => { if (covers.get(url) === entry) covers.delete(url); wake(); }, 3000))) };
    covers.set(url, entry);
    if (covers.size > (phone ? 36 : 70)) {
      const [old, { map }] = covers.entries().next().value!;
      covers.delete(old);
      map.dispose();
    }
    return null;
  }
  // The jacket only needs its cover. The rest is brought in by `supplies`.
  const front = prepare(await retry(() => loader.loadAsync(phone ? art('/vinyl/cover-small.webp') : own.cover)));

  // The small sheets of covers stand in for any print still on its way.
  const sheets: Partial<Record<Release['crate'], { map: T.Texture; rows: number }>> = {}, stamps = new Map<string, T.Texture>();
  function stamp(r: Release) {
    const sheet = sheets[r.crate], old = stamps.get(r.id);
    if (!sheet || r.cell === undefined || old) return old ?? null;
    const map = sheet.map.clone();
    map.repeat.set(1 / ACROSS, 1 / sheet.rows);
    map.offset.set(r.cell % ACROSS / ACROSS, 1 - (Math.floor(r.cell / ACROSS) + 1) / sheet.rows);
    stamps.set(r.id, map);
    return map;
  }

  // --- The gatefold jacket.
  const paper = (color: T.ColorRepresentation, map?: T.Texture) => new T.MeshStandardMaterial({ color, map: map ?? null, roughness: .72, envMapIntensity: .8 });
  const edge = paper('#22307c'), cream = paper('#fff1ce'), navy = paper('#122e72');
  const board = (parent: T.Object3D, faces: T.Material[], size = SLEEVE, depth = .026) => {
    const b = new T.Mesh(new T.BoxGeometry(size, size, depth), faces);
    b.castShadow = b.receiveShadow = true;
    parent.add(b);
    return b;
  };
  const jacket = new T.Group(), hinge = new T.Group(), insert = new T.Group();
  // Thick enough to hold the disc and insert inside it, like a real pocket.
  const innerRight = paper('#d9cdb4'), innerLeft = paper('#d9cdb4');
  const backBoard = board(jacket, [edge, edge, edge, edge, innerRight, cream], SLEEVE, .05);
  backBoard.geometry = card(.05);
  backBoard.position.z = -.036;
  hinge.position.set(-SLEEVE / 2, 0, .004);
  const lid = board(hinge, [edge, edge, edge, edge, paper('#fff', front), innerLeft]);
  lid.geometry = card(.026);
  lid.position.x = SLEEVE / 2;
  const flex = crease(lid, backBoard);
  const spine = new T.Mesh(new RoundedBoxGeometry(.03, SLEEVE, .08, 2, .012), edge);
  spine.position.set(-SLEEVE / 2 - .008, 0, -.022);
  spine.castShadow = true;
  jacket.add(hinge, spine);
  const sheetFace = cream.clone();
  board(insert, [sheetFace, sheetFace, sheetFace, sheetFace, sheetFace, navy], SHEET, .008).renderOrder = 1;
  const ownDisc = createDisc();
  roots.home.add(jacket, insert, ownDisc.group);

  // The open side of a sleeve: a dark slot between two covers.
  const slotted = document.createElement('canvas');
  slotted.width = 32; slotted.height = 1;
  const ink = slotted.getContext('2d')!;
  ink.fillStyle = '#fff'; ink.fillRect(0, 0, 32, 1);
  ink.fillStyle = '#15110d'; ink.fillRect(7, 0, 18, 1);
  const opening = prepare(new T.CanvasTexture(slotted));
  (backBoard.material as T.Material[])[0] = paper('#22307c', opening);

  // --- The record that is out of the crate, and the one on the deck.
  function createPackage(parent: T.Object3D) {
    const sleeve = new T.Group();
    const spineMat = paper('#999'), mouth = paper('#999', opening), face = paper('#fff'), rear = paper('#999');
    board(sleeve, [mouth, spineMat, spineMat, spineMat, face, rear], SLEEVE, .06);
    const disc = createDisc();
    parent.add(sleeve, disc.group);
    let shown: Release | null = null, side = -1, art = '';
    return {
      sleeve, disc,
      get record() { return shown; },
      dress(record: Release, s: number) {
        const map = cover(record.cover);
        const picture = record.pressing.image ? cover(record.pressing.image) : null;
        disc.dress(record, s, picture);
        const print = map ?? stamp(record), key = record.id + s + !!map + !!print;
        if (key === art) return;
        art = key; shown = record; side = s;
        if (!face.map !== !print) face.needsUpdate = true;
        face.map = print;
        face.color.set(print ? '#fff' : record.edge);
        spineMat.color.set(record.edge);
        mouth.color.set(record.edge);
        rear.color.set(record.edge);
        sleeve.scale.setScalar(record.size === 7 ? .6 : 1);
        for (const n of [0, 1] as const) {
          const old = (disc.group.children[n + 1] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>).material.map;
          const label = labelArt(record, Math.min(record.sides.length - 1, (side & ~1) + n), map?.image as CanvasImageSource | undefined);
          disc.label(label, n);
          old?.dispose();
        }
      },
      hide() { sleeve.visible = disc.group.visible = false; },
      // Waiting far overhead, it would leave a shadow on the wall with nothing to cast it.
      shade() { sleeve.children[0].castShadow = sleeve.position.y < 9.5; },
    };
  }
  const held = createPackage(roots.live), now = createPackage(roots.deck);
  held.hide(); now.hide();

  // --- Blender models.
  const arrived: Record<Station, boolean> = { home: true, live: false, shelf: false, deck: false };
  let gone = false;
  let platter = new T.Object3D(), arm = new T.Object3D(), lift = new T.Object3D(), lamp: T.MeshStandardMaterial | null = null;
  // The strobe dots on the platter's rim, and how far round they look to be.
  let dots: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> | null = null, crept = 0;
  // The parts of the deck that move under a finger.
  const knobs = new Map<Control, { part: T.Object3D; paint: T.MeshStandardMaterial[]; press: Glide; glow: Glide; until: number }>();
  const lights = new Map<33 | 45, T.MeshStandardMaterial>();
  const ring = new T.Mesh(new T.RingGeometry(.992, 1, 160), new T.MeshBasicMaterial({ color: 0xff7a3c, transparent: true, opacity: .9, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(SPIN.x, DISC_Y + .02, SPIN.z);
  roots.deck.add(ring);
  const crates = {} as Record<'live' | 'shelf', ReturnType<typeof createCrate>>;
  for (const id of ['shelf', 'live'] as const) {
    crates[id] = createCrate(new T.Group(), cover);
    roots[id].add(crates[id].group);
  }

  // Everything past the jacket, fetched once that is on screen. Each part comes
  // on its own, so one that fails leaves the rest standing and can be sent for again.
  function supplies() {
    const gltf = new GLTFLoader();
    const total = 1450e3;
    let had = 0, said = 0;
    const count = (bytes: number) => {
      had += bytes;
      const value = Math.min(99, Math.round(had / total * 100));
      if (value > said && !gone) emit({ type: 'progress', value: said = value });
    };
    const bytes = (url: string) => retry(async () => {
      const res = await fetch(url);
      if (!res.ok || !res.body) throw new Error(url + ' ' + res.status);
      const parts: BlobPart[] = [], reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return new Blob(parts);
        parts.push(value as BlobPart);
        count(value.length);
      }
    });
    const model = async (name: string) => {
      const packed = await bytes(art(`/vinyl/models/${name}.bin`));
      const [a, b] = new Uint8Array(await packed.slice(0, 2).arrayBuffer());
      // Some servers unpack it on the way.
      const body = a === 0x1f && b === 0x8b ? new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))) : packed;
      return (await gltf.parseAsync(await body.arrayBuffer(), '')).scene;
    };
    const picture = async (url: string, size: number) => { const map = await retry(() => loader.loadAsync(url)); count(size); return map; };
    const settle = async (o: T.Object3D) => { await gl.compileAsync(o, camera, scene); };

    const bringCrates = async () => {
      const [shell, wood, live, shelf] = await Promise.all([model('crate'), picture(art('/vinyl/models/crate.webp'), 170e3), picture(liveSheet, 16e3), picture(art('/vinyl/covers.webp'), 250e3)]);
      if (gone) return;
      prepare(wood).flipY = false;
      wood.wrapS = wood.wrapT = T.RepeatWrapping;
      shell.traverse(o => {
        o.castShadow = o.receiveShadow = true;
        if (o instanceof T.Mesh && o.material.userData.printed) { o.material.map = wood; o.material.needsUpdate = true; }
      });
      for (const [id, sheet] of [['live', live], ['shelf', shelf]] as const) {
        const own = shell.clone();
        own.getObjectByName(id === 'live' ? 'StencilShelf' : 'StencilLive')!.visible = false;
        crates[id].group.add(own);
        crates[id].print(prepare(sheet));
        sheets[id] = { map: sheet, rows: Math.round((sheet.image as HTMLImageElement).height / 96) };
      }
      await settle(roots.live);
      if (gone) return;
      arrived.live = arrived.shelf = true;
      emit({ type: 'arrived', what: 'crates' });
      wake();
    };
    const bringDeck = async () => {
      const [deck, ao] = await Promise.all([model('turntable'), picture(art('/vinyl/models/turntable-ao.webp'), 79e3)]);
      if (gone) return;
      const part = (name: string) => deck.getObjectByName(name)!, body = part('Body');
      deck.position.y = DECK_Y;
      ao.flipY = false;
      deck.traverse(o => {
        if (!(o instanceof T.Mesh)) return;
        o.castShadow = o.receiveShadow = true;
        if (o === body || o.parent === body) {
          ao.channel = o.geometry.attributes.uv1 ? 1 : 0;
          o.material.aoMap = ao;
          o.material.aoMapIntensity = .9;
        }
      });
      platter = part('Platter'); arm = part('ArmYaw'); lift = part('ArmLift');
      part('Rim').traverse(o => {
        if (!(o instanceof T.Mesh) || o.material.name !== 'Chrome') return;
        dots = o;
        o.material = o.material.clone();
        o.material.emissive.set('#ff8a5c');
      });
      for (const [name, control] of [['StartStop', 'power'], ['Key33', 33], ['Key45', 45], ['Fader', 'tempo']] as const) {
        const paint: T.MeshStandardMaterial[] = [];
        part(name).traverse(o => {
          if (!(o instanceof T.Mesh)) return;
          o.material = o.material.clone();
          o.material.emissive.set('#fff1d8');
          o.material.emissiveIntensity = 0;
          paint.push(o.material);
        });
        knobs.set(control, { part: part(name), paint, press: new Glide(0, .035), glow: new Glide(0, .07), until: 0 });
      }
      for (const n of [33, 45] as const) {
        const led = part('Led' + n) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
        lights.set(n, led.material = led.material.clone());
        led.material.color.set('#3a0d06');
      }
      lamp = (part('Lamp') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>).material;
      roots.deck.add(deck);
      await settle(roots.deck);
      if (gone) return;
      arrived.deck = true;
      phaseAt = performance.now();
      emit({ type: 'arrived', what: 'deck' });
      wake();
    };
    const bringInside = async () => {
      const inside = prepare(await picture(art(phone ? '/vinyl/inside-small.webp' : '/vinyl/inside.webp'), 254e3));
      if (gone) return;
      for (const [face, offset] of [[innerRight, .5], [innerLeft, 0]] as const) {
        face.map = inside.clone();
        face.map.repeat.x = .5;
        face.map.offset.x = offset;
        face.map.needsUpdate = true;
        face.color.set('#fff');
        face.needsUpdate = true;
      }
      wake();
    };
    // The gatefold art can be late without holding up the rest.
    bringInside().catch(error => console.warn(error));
    return (what: 'crates' | 'deck') => {
      (what === 'crates' ? bringCrates : bringDeck)().catch(error => { if (!gone) { console.warn(error); emit({ type: 'failed', what }); } });
    };
  }

  // --- State and followers.
  let state: StageState | null = null, phaseAt = 0, last = 0, frame = 0, until = 0, cruising = false, shaded = 0;
  let width = 0, height = 0, slow = 0;
  let hoverTrack: number | null = null, spin = 0, playedFor = 0;
  // Where the record being loaded was last seen, in world space.
  // `roll` is how far the disc has turned for each unit it slid out.
  let origin: { sleeve: Pose; slip: number; roll: number; z: number } | null = null, taken = false;
  let start = { slip: 0, roll: 0, z: 0 }, carriedIn = false, thin = 1, same = false, recalled = false;
  // Where the disc was, as its sleeve sees it, when it was last handed over
  // mid-air, and whether it had already left the sleeve.
  let handed: Pose & { at: number; loose: boolean } | null = null;
  let heldAt: Station = 'live', risen = false, sinking = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const cam = { x: new Glide(0, .16), y: new Glide(1.7, .19), z: new Glide(0, .19), yaw: new Glide(0, .19), pitch: new Glide(.1, .19), dist: new Glide(14, .19), ox: new Glide(0, .19), oy: new Glide(0, .19) };
  const orbit = { yaw: new Glide(0, .07), pitch: new Glide(0, .07), toYaw: 0, toPitch: 0 };
  const jacketGlide = new PoseGlide(jacket, pose(0, 1.7, 0, -.05, -.3), .17);
  const heldSleeve = new PoseGlide(held.sleeve, pose(0, 0, 0), .1), heldSlip = new Glide(0, .12);
  const nowSleeve = new PoseGlide(now.sleeve, pose(0, 0, 0), .15);
  const cover1 = new Glide(0, .19), yaw = new Glide(0, .13), raise = new Glide(0, .08), speed = new Glide(0, .3), fader = new Glide(0, .04), slip = new Glide(.42, .13);
  const drawn = new Glide(0, .2), peek = new Glide(.66, .13), turned = new Glide(0, .15), pull = new Glide(0, .12), swing = new Glide(0, .06);
  let started = false;

  // The record lives in a pocket inside the right-hand half, so it only shows
  // where it sticks out. The insert is in there too, just in front of it.
  const POCKET = -.036;
  // Hover: what the mouse is over, by name, and which sleeve if it is one.
  let hover = '', over = -1, mouse: { clientX: number; clientY: number; target: EventTarget | null } | null = null, calm = false, stale = true;
  const tip = root.querySelector<HTMLElement>('.tip')!;
  const near = { cover: new Glide(0, .07), held: new Glide(0, .07), sheet: new Glide(0, .07) };

  // The insert or the jacket in the hand. `faces` counts half turns, so it can go on turning
  // the same way for ever, and `spun` is how far a drag has it off its rest.
  let grab: { id: number; x: number; y: number; moved: boolean; last: number; lastX: number; speed: number } | null = null;
  let faces = 0, way: 1 | -1 = 1, dragged = false, spun = 0, toTilt = 0, perPixel = .006;
  const tilt = new Glide(0, .07);
  // The turntable's fader or key under the finger.
  let slide: { id: number; off: number } | null = null, pressing: Control | null = null;

  const facing = new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2, 0, 0));
  // Place something on the plane of a sleeve, `out` along its own axes.
  const beside = (o: T.Object3D, x: number, y: number, z: number, roll = 0): Pose => ({
    p: new T.Vector3(x, y, z).applyQuaternion(o.quaternion).add(o.position),
    q: o.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), roll)).multiply(facing),
  });

  // Carry the disc on from where it was handed over, rather than jump.
  // It moves along with the sleeve, so it never cuts through a cover.
  const handOver = (disc: T.Object3D, sleeve: T.Object3D, dz: number, time: number) => {
    const back = sleeve.quaternion.clone().invert(), p = disc.position.clone().sub(sleeve.position).applyQuaternion(back);
    p.z += dz;
    handed = { p, q: back.multiply(disc.quaternion), at: time, loose: Math.abs(p.z) > .1 || Math.abs(p.y) > .1 || p.x > EDGE };
    // One that is outside goes back in by the open edge.
    return handed.loose ? EDGE : Math.max(0, p.x);
  };
  const carryOn = (disc: T.Object3D, sleeve: T.Object3D, time: number) => {
    if (!handed) return;
    const k = span(time, handed.at, handed.at + 450);
    if (k >= 1 || reduced.matches) { handed = null; return; }
    disc.position.lerp(handed.p.clone().applyQuaternion(sleeve.quaternion).add(sleeve.position), 1 - k);
    disc.quaternion.slerp(sleeve.quaternion.clone().multiply(handed.q), 1 - k);
  };
  const put = (o: T.Object3D, to: Pose) => { o.position.copy(to.p); o.quaternion.copy(to.q); };
  const world = (o: T.Object3D, root: Station): Pose => ({ p: o.position.clone().setX(o.position.x + spot(root)), q: o.quaternion.clone() });
  // Straight up out of the stack, without leaving the sleeve's own plane.
  const raised = (from: Pose): Pose => {
    const up = new T.Vector3(0, 1, 0).applyQuaternion(from.q);
    return { p: from.p.clone().addScaledVector(up, Math.max(0, CLEAR - from.p.y) / up.y), q: from.q };
  };
  function takeOut(record: Release, id: 'live' | 'shelf', i: number) {
    for (const o of [held.sleeve, held.disc.group]) { roots[id].add(o); o.visible = true; }
    heldAt = id; risen = sinking = false;
    held.dress(record, 0);
    heldSleeve.jump(crates[id].poseOf(i));
    heldSlip.jump(0);
  }

  // Fit a w×h subject into the free part of the window.
  function aim(free: DOMRect, bounds: DOMRect, x: number, y: number, z: number, w: number, h: number, pitch: number, turn = 0) {
    const t = Math.tan(FOV * Math.PI / 360);
    const fw = Math.max(.2, free.width / bounds.width), fh = Math.max(.2, free.height / bounds.height);
    const dist = Math.max(h / (2 * t * fh), w / (2 * t * (bounds.width / bounds.height) * fw));
    return {
      x, y, z, pitch, yaw: turn, dist,
      ox: (free.left + free.width / 2 - bounds.left) / bounds.width - .5,
      oy: (free.top + free.height / 2 - bounds.top) / bounds.height - .5,
    };
  }

  const pages: Page[] = [];
  function placePages() {
    const vp = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const screen = new T.Matrix4().set(width / 2, 0, 0, width / 2, 0, -height / 2, 0, height / 2, 0, 0, 1, 0, 0, 0, 0, 1);
    for (const { el, name, object, back, z } of pages) {
      const spread = name === 'inside' || name === 'leaf';
      let covered = false;
      if (spread) {
        // Out of reach of the mouse and the keyboard until it has come to rest.
        const wait = !calm || cover1.value > -2.9;
        el.toggleAttribute('data-wait', wait);
        for (const b of el.querySelectorAll<HTMLElement>(':scope > button')) b.inert = wait;
        // Each half can be hidden by the other, up to its far edge as seen from here.
        const eye = object.worldToLocal(camera.position.clone()), left = name === 'leaf', other = left ? backBoard : lid;
        const behind = jacket.worldToLocal(camera.position.clone()).z < 0, face = left ? -z : z;
        const [a, b] = [1, -1].map(y => {
          const p = object.worldToLocal(other.localToWorld(new T.Vector3(SLEEVE / 2, y * SLEEVE / 2, left ? -.025 : -.013))).sub(eye);
          p.multiplyScalar((face - eye.z) / (eye.z < 0 ? Math.max(.1, p.z) : Math.min(-.1, p.z))).add(eye);
          return { x: ((left ? -p.x : p.x) / SLEEVE + .5) * 1000, y: (.5 - p.y / SLEEVE) * 1000 };
        });
        const along = (y: number) => a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y);
        covered = left ? behind && Math.max(a.x, b.x) < 5 : behind || Math.min(a.x, b.x) > 995;
        const side = left ? -500 : 1500, clear = left ? !behind || Math.min(a.x, b.x) > 1060 : Math.max(a.x, b.x) < -60;
        el.style.clipPath = clear ? '' : `polygon(${along(-400)}px -400px, ${side}px -400px, ${side}px 1400px, ${along(1400)}px 1400px)`;
      }
      if (object === insert) {
        // Only what sticks out of the sleeve: a strip along the top, and
        // whatever has slid past its right edge.
        const part = (v: number) => (Math.max(0, Math.min(1, v / 3)) * 100).toFixed(2) + '%';
        const x = part(3.095 - 3.35 * span(drawn.value, 0, .5)), y = part(peek.value - .085);
        el.style.clipPath = `polygon(0 0, 100% 0, 100% 100%, ${x} 100%, ${x} ${y}, 0 ${y})`;
      }
      const size = object === insert ? 3 : SLEEVE, k = size / 1000;
      const local = new T.Matrix4().makeRotationY(back ? Math.PI : 0)
        .multiply(new T.Matrix4().makeTranslation(-size / 2, size / 2, z)).multiply(new T.Matrix4().makeScale(k, -k, k));
      const world = new T.Matrix4().multiplyMatrices(object.matrixWorld, local);
      const n = new T.Vector3().setFromMatrixColumn(world, 2), c = new T.Vector3().setFromMatrixPosition(object.matrixWorld);
      const seen = !covered && jacket.visible && object.visible && roots.home.visible && n.dot(c.sub(camera.position)) < 0;
      el.style.visibility = seen ? 'visible' : 'hidden';
      if (!seen) continue;
      const e = screen.clone().multiply(vp).multiply(world).elements;
      const w = e[15];
      el.style.transform = `matrix3d(${[...e].map((v, i) => (i === 2 || i === 6 || i === 14 ? 0 : i === 10 ? 1 : v / w).toFixed(8)).join(',')})`;
    }
  }

  function draw(time: number) {
    // With only the record going round, 60 frames a second is plenty.
    if (cruising && time >= until && time - last < 10) { frame = requestAnimationFrame(draw); return; }
    frame = 0;
    const s = state;
    const bounds = canvas.getBoundingClientRect();
    if (!s || !bounds.width || !bounds.height) return;
    if (!arrived.deck) phaseAt = time;
    if (width !== bounds.width || height !== bounds.height) {
      width = bounds.width; height = bounds.height;
      gl.setSize(width, height, false);
      camera.aspect = width / height;
    }
    const gap = time - last;
    last = time;
    // Drop resolution, not frames, on slower GPUs.
    slow = gap > 40 && gap < 400 ? slow + 1 : Math.max(0, slow - .25);
    if (slow > 8 && gl.getPixelRatio() > .8) { gl.setPixelRatio(Math.max(.8, gl.getPixelRatio() - .3)); slow = 0; }
    const dt = reduced.matches || !started ? 9 : Math.min(.06, Math.max(0, gap / 1000));
    started = true;
    let busy = false, spinning = false, landed = false;
    const go = (b: boolean) => { busy = b || busy; };

    const { view, deck } = s;
    const free = root.querySelector('.free')!.getBoundingClientRect();
    const phase = deck.phase;
    const length = durations[phase];
    let t = !length ? 1 : reduced.matches ? 1 : Math.min(1, (time - phaseAt) / length);
    if (length && t < 1) busy = true;

    // Where to look, and which station that is.
    crates.live.fill(s.live); crates.shelf.fill(s.shelf);
    const c = crates[s.crate], list = s[s.crate], picked = list[s.index];
    const pulled = view === 'Crates' && s.pulled && picked;
    const station: Station = view === 'Crates' ? s.crate : view === 'Turntable' ? 'deck' : 'home';
    const stand = { x: -.1, y: 5, z: c.focusZ() * .4 + 1.6 };
    const shot = view === 'Jacket' ? aim(free, bounds, .02, 1.98, 0, 5.2, 4.35, .1)
      : view === 'Gatefold' ? aim(free, bounds, 0, 1.68, 0, 6.75, 3.5, .04)
      : view === 'Tracklist' || view === 'Insert' ? aim(free, bounds, 0, 1.72, .5, 3.3, 3.3, 0)
      : view === 'Crates' ? pulled ? aim(free, bounds, stand.x + .08, stand.y, stand.z, 5.5, 3.9, .3)
        // Further off for the back of the crate, so its front still fits.
        : aim(free, bounds, 0, 2.35, c.focusZ() * .4 + .485, 4.7, 5.1 + Math.max(0, .9 - c.focusZ()) * .35, .68)
      : aim(free, bounds, 0, 1.45, -.75, 5.2, 6.3, .8);
    if (station !== here) {
      if (!onstage.has(station)) {
        // Just far enough that neither intrudes on the other's framing.
        const way = Math.sign(ORDER.indexOf(station) - ORDER.indexOf(here));
        const wide = 2 * Math.tan(FOV * Math.PI / 360) * width / height;
        const gapFor = (w: number) => 5 + Math.max(4, wide * hereShot.dist * (.5 - w * hereShot.ox), wide * shot.dist * (.5 + w * shot.ox));
        // The jacket is on the deck and back home at once, so keep the two far
        // enough apart that both are never in shot.
        const twin = here === 'deck' && station === 'home' && s.deck.record?.crate === 'desk' ? 5 : 0;
        const w = [way, -way].find(w => [...onstage].every(o => o === here || Math.abs(spot(o) - spot(here) - w * (gapFor(w) + twin)) > 6)) ?? way;
        roots[station].position.x = spot(here) + w * (gapFor(w) + twin);
        onstage.add(station);
      }
      here = station;
      leftFrom = cam.x.value;
    }
    hereShot = shot;
    const lookX = spot(station) + shot.x;

    // Jacket, insert and disc.
    const home = view === 'Jacket', out = home && s.open;
    // Called back while it was still in the air: it turns round where it is.
    if (station === 'home' && taken && now.record?.id === 'desk' && deck.phase === 'loading') {
      const at = beside(now.sleeve, 0, 0, .023);
      jacketGlide.jump({ p: at.p.setX(at.p.x + spot('deck') - spot('home')), q: now.sleeve.quaternion });
      slip.jump(handOver(now.disc.group, now.sleeve, -.023, time));
      recalled = true;
      now.hide();
    }
    if (station === 'home') taken = false;
    else if (recalled && station === 'deck') {
      const middle = beside(jacket, 0, 0, -.023).p;
      const out = handOver(ownDisc.group, jacket, .023, time);
      origin = { sleeve: { p: middle.setX(middle.x + spot('home')), q: jacket.quaternion.clone() }, slip: out, roll: -.45, z: POCKET + .023 };
      taken = onstage.has('home');
      recalled = false;
      // The trip to the deck starts over, from wherever it got to.
      if (phase === 'loading' && !reduced.matches) { phaseAt = time; t = 0; emit({ type: 'again' }); }
    }
    if (recalled && !onstage.has('deck')) recalled = false;
    const reading = view === 'Insert' || (taken && drawn.value > .3);
    // One thing at a time: the insert goes back before the jacket turns or opens.
    const waiting = !reading && drawn.value > .05;
    const J = view === 'Insert' ? pose(-4.6, 1.6, -3.4, -.05, .5)
      : view === 'Tracklist' && !waiting ? pose(0, 1.72, .4, 0, Math.PI) : view === 'Gatefold' && !waiting ? pose(SLEEVE / 2, 1.68, 0, -.05, 0)
      : pose(-.62, SLEEVE / 2 + .1, 0, -.07, -.2, .035);
    // Turned by hand it follows closely, about its middle.
    if (view === 'Jacket' || view === 'Tracklist') {
      J.q = pose(0, 0, 0, toTilt).q.multiply(pose(0, 0, 0, 0, spun).q).multiply(J.q);
      perPixel = Math.PI * 2 * Math.tan(FOV * Math.PI / 360) * shot.dist / height / SLEEVE;
    }
    jacketGlide.tau = grab?.moved && view !== 'Insert' ? .035 : .17;
    go(jacketGlide.step(J, dt));
    const stir = (name: string, by: number) => hover === name && !reduced.matches ? by : 0;
    for (const name of ['cover', 'held', 'sheet'] as const) go(near[name].step(stir(name, 1), dt));
    go(cover1.step(view === 'Gatefold' && !waiting ? -Math.PI * .985 : out ? -.05 : 0, dt));
    hinge.rotation.y = cover1.value - .09 * near.cover.value;
    flex(-hinge.rotation.y, Math.max(span(peek.value, 0, TUCKED), span(slip.value, 0, TUCKED)));
    // The spine sinks to the bottom of the gutter as the covers lie flat.
    spine.position.z = -.022 - .075 * T.MathUtils.smoothstep(-hinge.rotation.y, Math.PI * .5, Math.PI * .97);
    const ready = Math.abs(cover1.value) < .2 && new T.Vector3(0, 0, 1).applyQuaternion(jacket.quaternion).z > .75;
    go(drawn.step(reading && (drawn.value > .01 || ready) ? 1 : 0, dt));
    go(peek.step(home ? (out ? 1 : .66) + stir('insert', .13) : 0, dt));
    if (view === 'Insert') perPixel = Math.PI * 2 * Math.tan(FOV * Math.PI / 360) * (shot.dist - .7) / height / SHEET;
    turned.tau = grab?.moved ? .03 : .15;
    go(turned.step(faces * Math.PI + (view === 'Insert' ? spun : 0), dt));
    go(tilt.step(view === 'Insert' ? toTilt : 0, dt));
    // Out through the open edge first, then round to the front.
    const slot = beside(jacket, 3.35 * span(drawn.value, 0, .5), peek.value, POCKET + .0205);
    slot.q = jacket.quaternion.clone();
    const front = pose(0, 1.72, .7 + .12 * near.sheet.value, 0, turned.value + .07 * near.sheet.value);
    front.q.premultiply(pose(0, 0, 0, tilt.value).q);
    const round = span(drawn.value, .42, 1);
    slot.p.lerp(front.p, round).z += Math.sin(Math.PI * round) * .7;
    slot.q.slerp(front.q, round);
    put(insert, slot);
    // Held low it dips below the floor, so it is drawn after the floor's shadows.
    sheetFace.transparent = navy.transparent = drawn.value > .9;
    // Called back from outside, it reaches the open edge before it slides in.
    const entering = recalled && handed?.loose && time < handed.at + 380 && !reduced.matches;
    if (entering) busy = true;
    else go(slip.step(home ? (out ? 1.72 : 1.18) + stir('disc', .16) : 0, dt));
    put(ownDisc.group, beside(jacket, slip.value, home ? .02 : 0, POCKET, slip.value * -.45));
    if (recalled) carryOn(ownDisc.group, jacket, time);
    ownDisc.dress(s.desk, 0, null);
    ownDisc.group.scale.setScalar(.99);
    jacket.visible = !taken;
    // Right inside the pocket nothing shows, and the bent card has no room for them.
    const shut = -cover1.value < .3;
    ownDisc.group.visible = !taken && (shut || slip.value > TUCKED);
    insert.visible = (!taken || reading || (arrived.deck && peek.value > .02)) && (shut || peek.value > TUCKED || drawn.value > .04);

    // The pulled record rises clear of the crate before it comes forward, and
    // goes back the same way. The disc only leaves its sleeve once it is out.
    // Wait for the crate to finish flipping, and for the last one to go back.
    if (pulled && (!held.sleeve.visible || !onstage.has(heldAt)) && Math.abs(c.pos.value - s.index) < .03) takeOut(picked, s.crate, s.index);
    let gapAt = -1;
    if (held.sleeve.visible) {
      const r = held.record!, k = r.size === 7 ? .6 : 1;
      const showing = pulled && r.id === picked.id, carried = view === 'Turntable' && deck.want?.record.id === r.id;
      const from = heldAt === 'deck' ? null : crates[heldAt as 'live' | 'shelf'];
      gapAt = from ? from.list.findIndex(x => x.id === r.id) : -1;
      held.dress(r, 0);
      if (carried && risen && heldAt !== 'deck') {
        const dx = spot(heldAt) - spot('deck');
        roots.deck.add(held.sleeve, held.disc.group);
        heldAt = 'deck'; gapAt = -1;
        heldSleeve.shift(dx);
      }
      let to: Pose | null = null;
      if (heldAt === 'deck') to = carried ? pose(-.5, 12, -2.75, -.21) : null; // High enough to keep its shadow out of shot.
      else if (onstage.has(heldAt) && gapAt >= 0) {
        const home = from!.poseOf(gapAt), over = raised(home);
        if (held.sleeve.position.y > CLEAR - .5) risen = true;
        if (showing || carried) {
          sinking = false;
          to = risen && showing ? pose(stand.x - .85 * k, stand.y + .05 * near.held.value, stand.z + .16 * near.held.value, -.3, .1 - .07 * near.held.value) : over;
        } else {
          if (!risen || (heldSlip.value < .04 && held.sleeve.position.distanceTo(over.p) < .3)) sinking = true;
          to = sinking ? home : over;
          if (sinking && held.sleeve.position.distanceTo(home.p) < .03) to = null;
        }
      }
      if (!to) { held.hide(); gapAt = -1; busy = true; }
      else {
        // Someone is waiting for the next one, so put this one away briskly.
        go(heldSleeve.step(to, !showing && gapAt >= 0 && heldAt === s.crate && s.index !== gapAt ? dt * 1.6 : dt));
        // Only as thick as its slot until it is clear of its neighbours.
        const free = from && gapAt >= 0 ? span(held.sleeve.position.y, CLEAR - .45, CLEAR - .02) : 1;
        held.sleeve.scale.z = k * T.MathUtils.lerp((from?.thick ?? .06) / .06, 1, free);
        go(heldSlip.step(showing && held.sleeve.position.distanceTo(to.p) < .9 && risen ? 1.62 * k : 0, dt));
        put(held.disc.group, beside(held.sleeve, heldSlip.value, 0, 0, r.heart ? 0 : heldSlip.value / k * -.68));
        held.disc.group.visible = heldSlip.value > .07 * k; // Fully inside, and wider than a thin sleeve.
      }
    }
    for (const id of ['live', 'shelf'] as const) if (onstage.has(id))
      {
      // Whatever is out, in the hand or on the deck, leaves a gap behind.
      const gone = deck.record?.crate === id ? [s[id].findIndex(r => r.id === deck.record!.id)] : [];
      if (id === heldAt && gapAt >= 0) gone.push(gapAt);
      else if (heldAt === 'deck' && held.sleeve.visible) gone.push(s[id].findIndex(r => r.id === held.record!.id));
      // The rest of the stack holds still until the one that is out is back in.
      const target = id === heldAt && gapAt >= 0 && held.sleeve.visible ? gapAt : id === s.crate ? s.index : crates[id].pos.value;
      go(crates[id].nudge(hover === 'sleeve' && id === s.crate && !reduced.matches ? over : -1, dt));
      go(crates[id].step(target, dt, gone));
    }

    // Deck: sleeve on the stand, disc through the air, then arm and platter.
    const turning = ['aiming', 'lowering', 'playing', 'lifting', 'raised'].includes(phase);
    const atDeck = onstage.has('deck');
    if (deck.record && arrived.deck && !recalled) {
      const r = deck.record, k = r.size === 7 ? .6 : 1;
      if (!(now.sleeve.visible || now.disc.group.visible) || (phase === 'loading' && now.record?.id !== r.id)) {
        // With nowhere to come from, it is lowered in from above.
        const from = origin?.sleeve ?? pose(spot('deck') - .5, 7.8, -2.75, -.21);
        nowSleeve.jump({ p: from.p.clone().setX(from.p.x - spot('deck')), q: from.q });
        start = origin ?? { slip: 0, roll: 0, z: 0 };
        carriedIn = !!origin;
        same = false;
        now.sleeve.visible = now.disc.group.visible = true;
      }
      now.dress(r, deck.side);
      // Another disc from the same sleeve: the sleeve stays where it is.
      if (phase === 'unloading') same = deck.want?.record.id === r.id;
      else if (phase !== 'loading') same = false;
      // How far the disc is from its sleeve (0) to the platter (1).
      const u = phase === 'loading' ? same ? Math.min(1, t / .8) : Math.max(0, (t - .36) / .64) : phase === 'unloading' ? Math.max(0, 1 - t / (same ? 1 : .74)) : 1;
      const away = phase === 'unloading' && !same ? span(t, .7, 1) : 0;
      // It stands aside to give the disc room on the right.
      const aside = phase === 'unloading' ? .8 : phase === 'loading' && !(carriedIn && !same) && u < .62 ? .8 : 0;
      const rest = pose(-.5 - aside - away * 8, SLEEVE * k / 2 + .06, -2.75, -.21, 0);
      // Up and over, then down behind the deck, so it never cuts a corner.
      const off = Math.hypot(now.sleeve.position.x - rest.p.x, now.sleeve.position.z - rest.p.z);
      // The disc slides out and over to the platter while the sleeve makes its own
      // way to the stand. One that is still packed away has to clear the crate first.
      const loose = phase === 'loading' && carriedIn && !same, packed = start.slip < .3;
      if (phase === 'loading' && off > .2) {
        rest.p.y += taken && onstage.size < 3 ? 1.2 : off > 6.5 ? 3.4 : .3;
        if (t < .14 && now.sleeve.position.y < CLEAR - .5 && !(loose && !packed)) { rest.p.copy(now.sleeve.position).setY(CLEAR + .6); rest.q.copy(now.sleeve.quaternion); }
      }
      go(nowSleeve.step(rest, phase === 'unloading' && away ? dt * 2.4 : loose && !packed ? dt * .62 : dt));
      now.sleeve.scale.z = k * (loose && packed ? T.MathUtils.lerp(thin, 1, span(t, .1, .2)) : 1);
      // An open gatefold, or one turned to its back, is carried as it is and
      // closes on the way.
      const ajar = taken && onstage.has('home') && r.id === 'desk' && (Math.abs(cover1.value) > .02 || new T.Vector3(0, 0, 1).applyQuaternion(now.sleeve.quaternion).z < .8);
      now.sleeve.visible = !ajar;
      if (ajar) {
        jacket.visible = true;
        const middle = beside(now.sleeve, 0, 0, .023).p;
        jacket.position.copy(middle).setX(middle.x + spot('deck') - spot('home'));
        jacket.quaternion.copy(now.sleeve.quaternion);
      }
      const g = now.disc.group;
      const flat = new T.Quaternion().setFromEuler(new T.Euler(0, spin, 0));
      const side = deck.side % 2 ? new T.Quaternion().setFromEuler(new T.Euler(0, 0, Math.PI)) : new T.Quaternion();
      const onPlatter: Pose = { p: new T.Vector3(SPIN.x, DISC_Y, SPIN.z), q: flat.clone().multiply(side) };
      if (loose && t < 1) {
        const slid = start.slip + (3.3 * k - start.slip) * span(t, .18, .44);
        const from = beside(now.sleeve, slid, 0, start.z, r.heart ? 0 : slid * start.roll);
        g.position.copy(from.p).lerp(onPlatter.p, span(t, .38, .82));
        g.position.y = T.MathUtils.lerp(T.MathUtils.lerp(from.p.y, 3.3, span(t, .38, .6)), DISC_Y, span(t, .58, .95));
        g.quaternion.copy(from.q).multiply(side).slerp(onPlatter.q, span(t, .4, .76));
      } else if (u < 1) {
        // Out of the open side, then up over the back of the deck and the arm, and down.
        const slid = 3.25 * k * span(u, 0, .48), from = beside(now.sleeve, slid, 0, 0, r.heart ? 0 : slid * -.45);
        g.position.copy(from.p).lerp(onPlatter.p, span(u, .42, .9));
        g.position.y = T.MathUtils.lerp(T.MathUtils.lerp(from.p.y, 3.3, span(u, .36, .62)), DISC_Y, span(u, .6, .99));
        g.quaternion.copy(from.q).multiply(side).slerp(onPlatter.q, span(u, .42, .82));
      } else if (phase === 'flipping') {
        const h = span(t, 0, .4) - span(t, .6, 1);
        g.position.copy(onPlatter.p); g.position.y += 1.75 * h;
        // The previous side faces up until the turn begins.
        g.quaternion.copy(flat).multiply(new T.Quaternion().setFromEuler(new T.Euler(0, 0, (span(t, .22, .78) - 1) * Math.PI))).multiply(side);
      } else {
        g.position.copy(onPlatter.p); g.quaternion.copy(onPlatter.q);
      }
      if (phase === 'playing') playedFor += Math.min(.1, gap / 1000) * speed.value; else if (phase !== 'raised') playedFor = 0;
      const n = r.sides[deck.side].tracks.length;
      const drift = Math.min(.8, playedFor / 150);
      const groove = turning ? armYaw(s.locked ? lockedRadius(r.size) : grooveRadius(deck.track + .1 + drift, n, r.size)) : 0;
      // Following the groove inwards is too slow to count as a move.
      go(yaw.step(groove, phase === 'playing' ? Math.min(dt, .02) : dt) && (phase !== 'playing' || Math.abs(groove - yaw.value) > .002));
      if (!recalled) carryOn(g, now.sleeve, time);
      g.visible = !(loose && packed && t < .2);
    } else if (now.disc.group.visible || now.sleeve.visible) now.hide();
    // The insert drops back into the sleeve as it leaves.
    if (taken && !reading && (now.sleeve.visible || jacket.visible)) {
      const tucked = beside(now.sleeve, 0, peek.value, .005);
      put(insert, { p: tucked.p.setX(tucked.p.x + spot('deck') - spot('home')), q: now.sleeve.quaternion });
    }
    const airborne = ['aiming', 'lifting', 'raised'].includes(phase) || (phase === 'parking' && t < .72);
    go(raise.step(airborne ? 1 : 0, dt));
    arm.rotation.y = yaw.value;
    lift.rotation.x = -.115 * raise.value;
    // The platter gets up to speed, and coasts to a stop.
    const { motor } = s;
    speed.tau = motor.on ? .3 : .42;
    go(speed.step(turning ? turns(motor) / (100 / 3) : 0, dt));
    go(fader.step(motor.tempo * FADER.step, dt));
    for (const [name, k] of knobs) {
      go(k.press.step(name !== 'tempo' && (pressing === name || time < k.until) ? 1 : 0, dt));
      if (time < k.until) busy = true;
      go(k.glow.step(pressing === name || hover === 'knob' + name ? 1 : 0, dt));
      if (name === 'tempo') k.part.position.z = fader.value;
      else k.part.position.y = (name === 'power' ? -.028 : -.018) * k.press.value;
      for (const m of k.paint) m.emissiveIntensity = .16 * k.glow.value;
    }
    for (const [n, light] of lights) light.emissiveIntensity = motor.on && motor.rpm === n ? 1.4 : 0;
    if (!reduced.matches && speed.value > .001) { spin = (spin - dt * speed.value * (100 / 3) * Math.PI / 30) % (Math.PI * 2); spinning = atDeck; }
    platter.rotation.y = spin;
    if (dots) {
      if (!reduced.matches) crept = (crept - dt * strobe(speed.value * (100 / 3), motor) * Math.PI / 30) % (Math.PI * 2);
      dots.rotation.y = crept - spin;
      dots.material.emissiveIntensity = .55 * Math.min(1, speed.value);
    }
    if (lamp) lamp.emissiveIntensity = .15 + Math.min(1, speed.value) * 2.2;
    ring.visible = view === 'Turntable' && hoverTrack !== null && turning;
    if (ring.visible) ring.scale.setScalar(grooveRadius(hoverTrack!, deck.record!.sides[deck.side].tracks.length, deck.record!.size));

    // Camera.
    const names = ['y', 'z', 'yaw', 'pitch', 'dist', 'ox', 'oy'] as const;
    for (const n of names) go(cam[n].step(shot[n], dt));
    const moving = cam.x.step(lookX, dt);
    go(moving);
    if (!moving && onstage.size > 1) { onstage.clear(); onstage.add(station); }
    go(orbit.yaw.step(orbit.toYaw, dt)); go(orbit.pitch.step(orbit.toPitch, dt));
    // Nothing answers the mouse while it is still on its way somewhere.
    calm = !grab && !down && Math.abs(lookX - cam.x.value) < .05 && Math.abs(shot.dist - cam.dist.value) < .4 && Math.hypot(orbit.yaw.value, orbit.pitch.value) < .02 && (
      view === 'Crates' ? arrived[s.crate] && Math.abs(c.pos.value - s.index) < .05 && (pulled ? held.sleeve.visible && risen && heldSlip.value > .9 && held.record!.id === picked.id : !held.sleeve.visible)
      : view === 'Turntable' ? true
      : view === 'Insert' ? drawn.value > .9 && Math.abs(turned.value - faces * Math.PI) < .25
      : drawn.value < .02 && jacket.position.distanceTo(J.p) < .05 && jacket.quaternion.angleTo(J.q) < .05);
    if (calm && stale) { stale = false; landed = true; }
    // Lean back a little in the middle of a move between neighbours.
    const trip = Math.abs(lookX - leftFrom), part2 = trip > 4 ? Math.min(1, Math.abs(cam.x.value - leftFrom) / trip) : 0;
    go(pull.step(part2 * (1 - part2) * 6, dt));
    // Room for an open gatefold to turn over.
    const faced = new T.Vector3(0, 0, 1).applyQuaternion(jacket.quaternion).z;
    go(swing.step(station === 'home' ? 5 * (1 - faced * faced) * span(-cover1.value, .1, 1.2) : 0, dt));
    const pitch = T.MathUtils.clamp(cam.pitch.value + orbit.pitch.value, -.02, 1.45), turn = cam.yaw.value + orbit.yaw.value, dist = cam.dist.value + pull.value + swing.value;
    const look = new T.Vector3(cam.x.value, cam.y.value, cam.z.value);
    camera.position.set(Math.sin(turn) * Math.cos(pitch), Math.sin(pitch), Math.cos(turn) * Math.cos(pitch)).multiplyScalar(dist).add(look);
    camera.lookAt(look);
    camera.setViewOffset(width, height, -cam.ox.value * width, -cam.oy.value * height, width, height);
    camera.updateMatrixWorld();
    sun.position.set(look.x - 5, 13, 8.5);
    sun.target.position.set(look.x, 0, 0);
    floor.position.x = look.x;
    for (const name of ORDER) roots[name].visible = arrived[name] && onstage.has(name);
    scene.updateMatrixWorld();
    placePages();
    held.shade(); now.shade();
    // A round record casts the same shadow however far it has turned, so only
    // the arm needs a new one, and that hardly moves.
    cruising = spinning && !busy && time >= until;
    gl.shadowMap.autoUpdate = !cruising || !!deck.record?.heart;
    if (cruising && time - shaded > 500) gl.shadowMap.needsUpdate = true;
    if (gl.shadowMap.autoUpdate || gl.shadowMap.needsUpdate) shaded = time;
    gl.render(scene, camera);
    const still = !busy && !spinning;
    if (still && gl.getPixelRatio() !== sharp && time > until) { gl.setPixelRatio(sharp); gl.setSize(width, height, false); gl.render(scene, camera); }
    if (!still || time < until) frame = requestAnimationFrame(draw);
    root.dataset.settled = String(still);
    // Things have come to rest under a mouse that may not have moved.
    if ((landed || (calm && !stale && still && time >= until)) && mouse) point(mouse);
  }
  function wake(ms = 120) {
    until = Math.max(until, performance.now() + ms);
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(draw); }
  }

  // --- Pointer input. Clicks choose things; drags only look around.
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  function hit(e: { clientX: number; clientY: number }, objects: T.Object3D[]) {
    const b = canvas.getBoundingClientRect();
    ndc.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(objects.filter(o => o.visible), true)[0];
  }
  const within = (o: T.Object3D | null, parent: T.Object3D) => { while (o && o !== parent) o = o.parent; return !!o; };
  function grooveAt(e: { clientX: number; clientY: number }) {
    const d = state!.deck;
    if (state!.view !== 'Turntable' || !d.record || ['empty', 'loading', 'unloading', 'flipping'].includes(d.phase)) return null;
    hit(e, []);
    const p = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -(DISC_Y + .014)), new T.Vector3());
    if (!p) return null;
    const r = Math.hypot(p.x - spot('deck') - SPIN.x, p.z - SPIN.z), k = d.record.size / 12;
    return r > 1.5 * k || r < .5 * k ? null : nearestGroove(r, d.record.sides[d.side].tracks.length, d.record.size);
  }
  // Over the label of the record on the platter.
  function labelAt(e: { clientX: number; clientY: number }) {
    const d = state!.deck;
    if (state!.view !== 'Turntable' || !d.record || ['empty', 'loading', 'unloading', 'flipping'].includes(d.phase)) return false;
    hit(e, []);
    const p = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -(DISC_Y + .014)), new T.Vector3());
    return !!p && Math.hypot(p.x - spot('deck') - SPIN.x, p.z - SPIN.z) < labelRadius(d.record.size);
  }
  // Where the pointer is on the turntable's top plate.
  function onPlate(e: { clientX: number; clientY: number }) {
    hit(e, []);
    const p = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -(DECK_Y + .08)), new T.Vector3());
    return p && { x: p.x - spot('deck'), z: p.z };
  }
  // The key or fader there. Fingers get more room, since the keys are small.
  function knobAt(e: { clientX: number; clientY: number }, touch = false): Control | null {
    if (state?.view !== 'Turntable' || !arrived.deck) return null;
    const p = onPlate(e), pad = touch ? .14 : 0;
    if (!p) return null;
    if (Math.abs(p.x - FADER.x) < .19 + pad && Math.abs(p.z - FADER.z) < .78 + pad) return 'tempo';
    const near = KEYS.filter(([, x, z, r]) => Math.abs(p.x - x) < r + pad && Math.abs(p.z - z) < Math.max(r, .1) + pad);
    return near.sort((a, b) => Math.abs(p.x - a[1]) - Math.abs(p.x - b[1]))[0]?.[0] ?? null;
  }
  const onPaper = (e: { clientX: number; clientY: number }) => state?.view === 'Insert' && drawn.value > .9 && !!hit(e, [insert]);
  // The sleeve a click here would act on, and what the click does with it.
  function sleeveAt(e: { clientX: number; clientY: number }) {
    const c = crates[state!.crate], boxes = c.boxes, i = boxes ? c.atRest(() => hit(e, [boxes])?.instanceId) : undefined;
    if (i === undefined) return null;
    const { index } = state!, last = c.list.length - 1;
    // The front of the crate is one big sleeve, so a click there flips on by one.
    if (i === last && i !== index) return { i, act: 'browse', index: index + 1 } as const;
    // In a full crate the neighbours are a few pixels thick, so a click near the raised one means that one.
    return Math.abs(i - index) < (last > 40 ? 2 : 1) ? { i: index, act: 'pull', index } as const : { i, act: 'browse', index: i } as const;
  }
  const jacketAt = (e: { clientX: number; clientY: number }) => {
    const o = hit(e, [jacket, insert, ownDisc.group])?.object;
    return !o ? '' : within(o, ownDisc.group) ? 'disc' : within(o, insert) ? 'insert' : 'cover';
  };
  // Show what a click would do: the thing itself stirs, and a word by the cursor.
  function point(e: NonNullable<typeof mouse>) {
    const { view, open, deck } = state!;
    let next = '', which = -1, says = '', cursor = 'default', track: number | null = null;
    if (view === 'Jacket') {
      next = jacketAt(e);
      says = next && { disc: 'Play the record', insert: 'Read the credits', cover: open ? 'Tuck everything back in' : 'Slide everything out' }[next as 'disc'];
      cursor = next ? 'pointer' : 'grab';
    } else if (view === 'Crates' && state!.pulled) {
      // With a record in hand, a click anywhere else puts it back.
      cursor = 'pointer';
      if (hit(e, [held.sleeve, held.disc.group])) { next = 'held'; says = 'Play it'; }
      else says = 'Put it back';
    } else if (view === 'Crates') {
      const at = sleeveAt(e), r = at && state![state!.crate][at.index];
      cursor = at ? 'pointer' : 'grab';
      if (at && r) { next = 'sleeve'; which = at.index; says = r.id === deck.record?.id && at.act === 'pull' ? 'On the turntable' : at.act === 'pull' ? 'Pull it out' : at.i !== at.index ? 'Next record' : r.title; }
    } else if (view === 'Insert') {
      if (onPaper(e)) { next = 'sheet'; cursor = 'grab'; }
    } else if (view === 'Turntable') {
      const knob = knobAt(e), { motor } = state!;
      if (knob) {
        next = 'knob' + knob;
        cursor = knob === 'tempo' ? 'ns-resize' : 'pointer';
        says = knob === 'power' ? motor.on ? 'Stop the record' : 'Start the record' : knob === 'tempo' ? 'Tempo ' + percent(motor.tempo) : knob === 33 ? '33⅓ rpm' : '45 rpm';
      } else {
        track = grooveAt(e);
        cursor = track === null ? 'grab' : 'pointer';
        if (labelAt(e)) {
          track = null; next = 'label'; cursor = 'pointer';
          says = state!.etched ? etching(deck.record!, deck.side) : 'Read the run-out';
        } else if (track !== null) says = deck.record!.sides[deck.side].tracks[track].title;
      }
    } else if (view === 'Tracklist') cursor = 'grab';
    if (track !== hoverTrack) { emit({ type: 'hover', track: hoverTrack = track }); wake(); }
    if (next !== hover || which !== over) { hover = next; over = which; wake(); }
    canvas.style.cursor = cursor;
    tell(says, e);
  }
  function tell(says: string, e: { clientX: number; clientY: number }) {
    tip.toggleAttribute('data-on', !!says);
    if (!says) return;
    if (tip.textContent !== says) tip.textContent = says;
    // Beside the cursor, or on its other side where the window ends.
    const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, w = tip.offsetWidth;
    tip.style.transform = `translate(${Math.round(x + 16 + w > width - 8 ? x - w - 12 : x + 16)}px, ${Math.round(Math.max(8, e.clientY - b.top - 40))}px)`;
  }
  function unpoint() {
    tip.removeAttribute('data-on');
    if (hoverTrack !== null) emit({ type: 'hover', track: hoverTrack = null });
    if (hover) { hover = ''; over = -1; wake(); }
  }

  // --- The insert and the jacket, by hand: they turn with the drag, and over
  // to the other side once past half way.
  const holdSheet = (e: PointerEvent) => {
    if (state!.view !== 'Insert' || onPaper(e)) grab = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, last: e.timeStamp, lastX: e.clientX, speed: 0 };
  };
  const moveSheet = (e: PointerEvent) => {
    const g = grab!;
    if (e.pointerId !== g.id) return;
    // Another button joined in, or this one came up out of sight.
    if (e.buttons !== 1) return dropSheet();
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      g.moved = dragged = true;
      // Held still first, it only counts from when it set off.
      g.last = Math.max(g.last, e.timeStamp - 24);
      canvas.setPointerCapture(g.id);
      unpoint();
      canvas.style.cursor = 'grabbing';
      if (state!.view === 'Insert') emit({ type: 'handled' });
    }
    g.speed = g.speed * .4 + (e.clientX - g.lastX) / Math.max(1, e.timeStamp - g.last) * .6;
    g.last = e.timeStamp; g.lastX = e.clientX;
    spun = T.MathUtils.clamp(dx * perPixel, -Math.PI, Math.PI);
    toTilt = T.MathUtils.clamp(dy * .005, -TILT, TILT);
    wake();
  };
  // Let go. With no event it was interrupted, and swings back.
  function dropSheet(e?: PointerEvent) {
    const g = grab;
    if (!g || (e && e.pointerId !== g.id)) return;
    grab = null;
    if (canvas.hasPointerCapture(g.id)) canvas.releasePointerCapture(g.id);
    const over = e && g.moved ? settle(spun, e.timeStamp - g.last > 80 ? 0 : g.speed * perPixel) : 0;
    // The jacket keeps its turn until the view has changed with it.
    if (over && state!.view !== 'Insert') { toTilt = 0; emit({ type: 'turn' }); }
    else spun = toTilt = 0;
    wake();
    if (!g.moved) {
      const at = e && state!.view === 'Jacket' && jacketAt(e);
      if (at) emit({ type: at === 'disc' ? 'desk' : at === 'insert' ? 'insert' : 'open' });
      return;
    }
    canvas.style.cursor = 'grab';
    stale = true;
    if (over && state!.view === 'Insert') { faces += way = over; emit({ type: 'flip', on: !state!.flipped }); }
  }
  // --- The turntable's fader, by hand.
  const moveFader = (e: PointerEvent) => {
    const p = onPlate(e);
    if (!p) return;
    const v = tempo((p.z - slide!.off - FADER.z) / FADER.step);
    if (v !== state!.motor.tempo) emit({ type: 'tempo', tempo: v });
    tell('Tempo ' + percent(v), e);
    wake();
  };
  const dropFader = () => { slide = pressing = null; stale = true; unpoint(); wake(); };
  const drop = () => { dropSheet(); if (slide) dropFader(); if (pressing) { pressing = null; down = null; wake(); } };
  const onBlur = () => { drop(); mouse = null; unpoint(); };
  // Escape lets go of the sheet first, and only then leaves the view.
  const onEscape = (e: KeyboardEvent) => { if (grab?.moved && e.key === 'Escape') { e.stopPropagation(); drop(); } };
  let down: { x: number; y: number; moved: boolean; index: number; at: number; along: number; speed: number; across?: boolean } | null = null;
  const onDown = (e: PointerEvent) => {
    dragged = false;
    if (!state || !e.isPrimary || e.button) return;
    if (['Insert', 'Jacket', 'Tracklist'].includes(state.view)) return holdSheet(e);
    const knob = knobAt(e, e.pointerType === 'touch');
    if (knob) { pressing = knob; wake(); }
    if (knob === 'tempo') {
      // Taken by the cap it stays under the finger. Elsewhere on the scale it comes to it.
      const off = onPlate(e)!.z - FADER.z - state.motor.tempo * FADER.step;
      slide = { id: e.pointerId, off: Math.abs(off) < .13 ? off : 0 };
      canvas.setPointerCapture(e.pointerId);
      return moveFader(e);
    }
    down = { x: e.clientX, y: e.clientY, moved: false, index: state.index, at: e.timeStamp, along: 0, speed: 0 };
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!state) return;
    mouse = e.pointerType === 'touch' ? null : e;
    if (grab) return moveSheet(e);
    if (slide) return e.pointerId !== slide.id ? undefined : e.buttons === 1 ? moveFader(e) : dropFader();
    // Sliding off a key lets it up again.
    if (pressing) { if (knobAt(e, e.pointerType === 'touch') !== pressing) { pressing = null; down = null; wake(); } return; }
    if (down) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) < 6) return;
      if (!down.moved) { unpoint(); stale = true; if (state.view !== 'Gatefold') canvas.style.cursor = 'grabbing'; }
      down.moved = true;
      if (state.view === 'Crates' && !state.pulled) {
        // Whichever way the drag set off, so a diagonal one doesn't cancel out.
        down.across ??= Math.abs(dx) > Math.abs(dy);
        const along = down.across ? -dx : -dy, passed = Math.max(1, e.timeStamp - down.at);
        down.speed = down.speed * .6 + (along - down.along) / passed * .4;
        down.at = e.timeStamp; down.along = along;
        flip(down.index, along);
      } else if (state.view !== 'Gatefold') {
        orbit.toYaw = T.MathUtils.clamp(-dx * .006, -1.2, 1.2);
        orbit.toPitch = T.MathUtils.clamp(dy * .005, -.6, .6);
        wake();
      }
      return;
    }
    if (!mouse || e.buttons) return;
    if (calm && !stale) point(e); else unpoint();
  };
  const flip = (from: number, along: number) => {
    const size = state![state!.crate].length;
    emit({ type: 'browse', index: Math.max(0, Math.min(size - 1, from + Math.round(along / (size > 40 ? 11 : 38)))) });
  };
  const onUp = (e: PointerEvent) => {
    if (grab) return e.pointerId === grab.id ? dropSheet(e.type === 'pointerup' ? e : undefined) : undefined;
    if (slide) return e.pointerId === slide.id ? dropFader() : undefined;
    const d = down, key = pressing;
    down = pressing = null;
    if (!state || !d) return;
    // Let go and the view swings back.
    orbit.toYaw = orbit.toPitch = 0;
    wake();
    // A flick keeps going for a few more records.
    if (d.moved && e.type === 'pointerup' && state.view === 'Crates' && !state.pulled && e.timeStamp - d.at < 120 && Math.abs(d.speed) > .3) flip(d.index, d.along + d.speed * 170);
    if (d.moved || e.type === 'pointercancel') return;
    if (key) return emit(key === 'power' ? { type: 'power' } : { type: 'rpm', rpm: key as 33 | 45 });
    if (state.view === 'Crates') {
      if (state.pulled) {
        if (!hit(e, [held.sleeve, held.disc.group])) emit({ type: 'putback' });
        // Not on the second half of a double click, while it is still rising.
        else if (calm && !stale) emit({ type: 'play' });
        return;
      }
      const at = sleeveAt(e);
      if (at) emit(at.act === 'pull' ? { type: 'pull' } : { type: 'browse', index: at.index });
    } else if (labelAt(e)) emit({ type: 'etching' });
    else {
      const track = grooveAt(e);
      if (track !== null) emit({ type: 'cue', track });
    }
  };
  // Claim the swipe outright. Otherwise the browser keeps coasting on its own
  // after a flick and swallows the next tap.
  const onTouch = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
  let wheel = 0, wheelAt = 0, wheelWay = 0;
  const onWheel = (e: WheelEvent) => {
    if (state?.view !== 'Crates' || e.ctrlKey) return;
    e.preventDefault();
    const turned = (Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode ? 34 : 1);
    // One click of the wheel is one record, whatever size its step is: the browser
    // reports a click as a multiple of 120, and it lands as one sizeable step. Finer
    // scrolling adds up instead, and leftovers are dropped after a pause.
    const clicks = (e as WheelEvent & { wheelDelta?: number }).wheelDelta ?? 0;
    const fresh = e.timeStamp - wheelAt > 160 || turned * wheelWay < 0;
    if (fresh) wheel = 0;
    wheelAt = e.timeStamp;
    wheelWay = Math.sign(turned);
    wheel += turned;
    const click = Math.abs(turned) >= 40 && (fresh || (clicks !== 0 && clicks % 120 === 0));
    if (!turned || (!click && Math.abs(wheel) < 90)) return;
    wheel = 0;
    // Clicks in quick succession can arrive as one.
    emit({ type: 'nudge', by: Math.sign(turned) * (click ? Math.max(1, Math.round(Math.abs(clicks) / 120)) : 1) });
  };
  // The insert's own link lies over the canvas, but is still the insert.
  const papers: HTMLElement[] = [];
  const onLeave = (e: PointerEvent) => {
    const to = e.relatedTarget;
    if (to instanceof Node && (to === canvas || papers.some(el => el.contains(to)))) return;
    mouse = null;
    unpoint();
  };
  const listening = new AbortController(), { signal } = listening;
  canvas.addEventListener('lostpointercapture', e => { if (e.pointerId === grab?.id) drop(); }, { signal });
  window.addEventListener('pointerdown', e => { if (grab && e.pointerId !== grab.id) drop(); }, { signal, capture: true });
  window.addEventListener('keydown', onEscape, { signal, capture: true });
  window.addEventListener('blur', onBlur, { signal });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('touchmove', onTouch, { passive: false });
  const poke = () => wake(200);
  const resize = new ResizeObserver(poke);
  resize.observe(canvas);
  resize.observe(root.querySelector('.free')!);
  reduced.addEventListener('change', poke);
  for (const side of [0, 1] as const) ownDisc.label(labelArt(own, side), side);

  const bring = supplies();
  bring('crates'); bring('deck');

  // Building the shaders takes a second or two, so it is done off to the side
  // rather than in the first frame. A slow one can finish later instead.
  await Promise.race([gl.compileAsync(scene, camera), new Promise(done => window.setTimeout(done, 6000))]);

  return {
    bring,
    set(next: StageState) {
      if (state?.view !== next.view) { drop(); orbit.toYaw = orbit.toPitch = spun = toTilt = 0; }
      if (state && (['view', 'open', 'crate', 'index', 'pulled', 'flipped', 'etched'] as const).some(k => state![k] !== next[k])) { unpoint(); stale = true; }
      if (state?.deck.phase !== next.deck.phase || state?.motor !== next.motor) stale = true;
      // A key goes down when it is worked from the panel as well.
      if (state) for (const key of [state.motor.on !== next.motor.on && 'power', state.motor.rpm !== next.motor.rpm && next.motor.rpm] as const) {
        const k = key && knobs.get(key);
        if (k) k.until = performance.now() + 130;
      }
      // Turn on the way it last went, rather than unwind.
      if (!!(faces & 1) !== (next.view === 'Insert' && next.flipped)) faces += way;
      if (state?.deck.phase !== next.deck.phase || state?.deck.track !== next.deck.track || state?.deck.record !== next.deck.record) {
        phaseAt = performance.now();
        playedFor = 0;
      }
      if (state?.deck.phase !== next.deck.phase || state?.deck.want !== next.deck.want || state?.deck.record !== next.deck.record) {
        // Playing straight from the crate takes that sleeve out of the stack.
        const want = next.deck.want?.record;
        if (state?.view === 'Crates' && next.view === 'Turntable' && want && !(held.sleeve.visible && held.record?.id === want.id)) {
          const i = state[state.crate].findIndex(r => r.id === want.id);
          // Unless another one is still on its way back in.
          if (i >= 0 && Math.abs(crates[state.crate].pos.value - i) < 1 && !(held.sleeve.visible && onstage.has(heldAt))) takeOut(want, state.crate, i);
        }
        // Start from wherever this record was last seen.
        if (next.deck.phase === 'loading') {
          const id = next.deck.record?.id;
          origin = null;
          if (held.sleeve.visible && held.record?.id === id) {
            origin = { sleeve: world(held.sleeve, heldAt), slip: heldSlip.value, roll: -.68 / (held.record!.size === 7 ? .6 : 1), z: 0 };
            thin = heldAt === 'deck' ? 1 : crates[heldAt as 'live' | 'shelf'].thick / .06;
            held.hide();
          } else if (id === 'desk' && onstage.has('home') && jacket.visible) {
            const middle = beside(jacket, 0, 0, -.023).p;
            origin = { sleeve: { p: middle.setX(middle.x + spot('home')), q: jacket.quaternion.clone() }, slip: slip.value, roll: -.45, z: POCKET + .023 };
            taken = true;
          }
        }
      }
      state = next;
      wake(200);
    },
    page(el: HTMLElement, on: 'back' | 'inside' | 'leaf' | 'credits' | 'rotation') {
      const page = { el, name: on, object: on === 'inside' || on === 'back' ? jacket : on === 'leaf' ? lid : insert, back: on !== 'inside' && on !== 'credits', z: on === 'back' ? .063 : on === 'inside' ? -.008 : on === 'leaf' ? .015 : .006 };
      pages.push(page);
      if (page.object === insert || on === 'back') {
        // A press on a link may be the start of a drag, which then isn't a click.
        papers.push(el);
        el.addEventListener('pointerdown', onDown, { signal });
        el.addEventListener('pointermove', onMove, { signal });
        el.addEventListener('pointerup', onUp, { signal });
        el.addEventListener('pointercancel', onUp, { signal });
        el.addEventListener('pointerleave', onLeave, { signal });
        el.addEventListener('dragstart', e => e.preventDefault(), { signal });
        el.addEventListener('click', e => { if (dragged && e.detail) { e.preventDefault(); e.stopPropagation(); } }, { signal, capture: true });
      }
      wake();
    },
    dispose() {
      gone = true;
      listening.abort();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('touchmove', onTouch);
      reduced.removeEventListener('change', poke);
      resize.disconnect();
      cancelAnimationFrame(frame);
      frame = -1;
      scene.traverse(o => {
        if (!(o instanceof T.Mesh)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) {
          for (const v of Object.values(m)) if (v instanceof T.Texture) v.dispose();
          m.dispose();
        }
      });
      covers.forEach(({ map }) => map.dispose());
      stamps.forEach(map => map.dispose());
      sun.shadow.dispose();
      environment.dispose();
      gl.dispose();
    },
  };
}
export type Stage = Awaited<ReturnType<typeof mount>>;
