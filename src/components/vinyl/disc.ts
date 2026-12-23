import * as T from 'three';
import type { Kind, Pressing, Release } from './types';
import { discRadius } from './grooves';

const kinds: Kind[] = ['solid', 'splatter', 'smoke', 'marble', 'split', 'smash', 'burst', 'swirl', 'galaxy', 'glitter', 'picture'];

const noise = /* glsl */`
  float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<5;i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 7.3; a *= .5; } return s; }
  // Droplets flung outwards: cells in polar space, stretched along the radius.
  float drops(vec2 polar, float spokes, float rows, float density, float salt){
    float hit = 0.;
    vec2 g = vec2(polar.x*spokes, polar.y*rows);
    for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
      vec2 c = floor(g) + vec2(i,j);
      vec2 id = vec2(mod(c.x, spokes), c.y) + salt;
      if(h1(id) > density) continue;
      vec2 o = c + .5 + .7*(vec2(h1(id+3.1), h1(id+9.7)) - .5) - g;
      float size = .12 + .38*pow(h1(id+5.3), 2.);
      float reach = 1. + 2.4*h1(id+1.7);
      o.x *= polar.y * 1.7;
      hit = max(hit, 1. - smoothstep(size*.75, size, length(vec2(o.x, o.y/reach))));
    }
    return hit;
  }`;

const pattern = /* glsl */`
  vec3 pressing(vec2 p, out float sparkle){
    sparkle = 0.;
    vec3 ink = c0;
    float r = length(p), a = atan(p.y, p.x) / 6.2831853 + .5;
    vec2 q = p + seed;
    if(kind == 1){
      vec3 c = mix(c0, c0*.86, fbm(q*3.));
      c = mix(c, c1, drops(vec2(a,r), 58., 5., .5, seed));
      c = mix(c, c2, drops(vec2(a,r), 84., 8., .42, seed+20.));
      c = mix(c, c3, drops(vec2(a,r), 120., 11., .34, seed+40.));
      ink = c;
    }
    if(kind == 2){
      vec2 w = vec2(fbm(q*2.2), fbm(q*2.2+4.));
      float f = fbm(q*3. + w*3.2);
      vec3 c = mix(c0, c2, .5*smoothstep(.45,.75,fbm(q*2.+w*2.)));
      ink = mix(c, c1, smoothstep(.5,.72,f)*.86);
    }
    if(kind == 3){
      vec2 w = vec2(fbm(q*2.6), fbm(q*2.6+9.));
      float f = fbm(vec2(r*4., a*3.) + q*2.4 + w*4.), g = fbm(q*7. + w*6.);
      ink = mix(mix(c0, c1, smoothstep(.35,.68,f)), c2, smoothstep(.52,.74,g)*.65);
    }
    if(kind == 4){
      float edge = p.x + .05*(fbm(vec2(p.y*7., seed)) - .5) + .02*(vn(p*40.) - .5);
      ink = mix(c0, c1, smoothstep(-.03,.03,edge));
    }
    if(kind == 5){
      float edge = .68 + .22*(fbm(vec2(cos(a*6.283), sin(a*6.283))*3.4 + seed) - .5) + .1*(fbm(p*13.) - .5);
      float ring = smoothstep(edge-.02, edge+.05, r);
      float lace = smoothstep(.5,.58, fbm(p*9. + seed)) * smoothstep(.12,.0,abs(r-edge-.07));
      ink = mix(c0, c1, clamp(ring - lace*.8, 0., 1.));
    }
    if(kind == 6){
      float ray = fbm(vec2(cos(a*6.283), sin(a*6.283))*17. + seed);
      float reach = .38 + ray*.62;
      vec3 base = mix(c0, c2, smoothstep(.42,.62,fbm(q*2.2 + 3.)));
      vec3 c = mix(c1, base, smoothstep(reach-.05, reach+.06, r));
      ink = mix(c, c1, drops(vec2(a,r), 90., 6., .2, seed)*.9);
    }
    if(kind == 7){
      float t = a*3. + .5*fbm(q*2.4) + .35*r;
      float s = fract(t); float n = mod(floor(t), 3.);
      vec3 x = n < .5 ? c0 : n < 1.5 ? c1 : c2;
      vec3 y = n < .5 ? c1 : n < 1.5 ? c2 : c0;
      ink = mix(x, y, smoothstep(.55, 1., s + .35*(fbm(vec2(r*22., a*9.)+seed)-.5)));
    }
    if(kind == 8){
      vec2 w = vec2(fbm(q*3.), fbm(q*3.+5.));
      float f = fbm(vec2(cos(a*6.283), sin(a*6.283))*7. + w*3.4 + r*1.4);
      vec3 c = mix(c0, c1, smoothstep(.44,.66,f));
      ink = mix(c, c2, smoothstep(.6,.76,fbm(q*6.+w*7.))*.8);
    }
    if(kind == 9){
      vec2 g = p*62.; vec2 id = floor(g); float n = h1(id);
      float d = length(fract(g) - .5 - .5*(vec2(h1(id+2.),h1(id+4.))-.5));
      sparkle = step(.58, n) * (1. - smoothstep(.08,.2,d)) * (.35 + .65*h1(id+8.));
      ink = mix(c0, c1, sparkle*.75);
    }
    if(kind == 10) ink = texture2D(picture, vec2(p.x, p.y)*.5 + .5).rgb;
    return ink;
  }`;

function heartShape(r: number) {
  const s = new T.Shape();
  for (let i = 0; i <= 120; i++) {
    const t = i / 120 * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    s[i ? 'lineTo' : 'moveTo'](x / 16.2 * r, (y + 1.5) / 15.2 * r);
  }
  return s;
}

const flat = new T.Texture();

// A turned cross-section with a real lip, lead-in and label recess. The
// circular uv makes the anisotropic highlight follow the grooves.
export function createDisc() {
  const group = new T.Group();
  const R = discRadius, h = .014;
  const top = [[.036, h], [.5, h], [.52, h - .003], [.56, h - .004], [1.44, h - .004], [1.465, h + .002], [1.49, h + .001], [R, 0]];
  const profile = [...top, ...top.slice(0, -1).reverse().map(([r, y]) => [r, -y]), top[0]].map(([r, y]) => new T.Vector2(r, y));
  const round = new T.LatheGeometry(profile, 200);
  const heart = new T.ExtrudeGeometry(heartShape(1.62), { depth: .016, bevelEnabled: true, bevelSize: .012, bevelThickness: .006, bevelSegments: 2, curveSegments: 80 })
    .translate(0, 0, -.008).rotateX(-Math.PI / 2);

  const uniforms = {
    kind: { value: 0 }, seed: { value: 1 }, bands: { value: 3 }, shaped: { value: 0 },
    c0: { value: new T.Color() }, c1: { value: new T.Color() }, c2: { value: new T.Color() }, c3: { value: new T.Color() },
    picture: { value: flat as T.Texture },
  };
  const material = new T.MeshPhysicalMaterial({
    roughness: .34, metalness: 0, clearcoat: .45, clearcoatRoughness: .16, anisotropy: .86,
    side: T.FrontSide, transparent: true, specularIntensity: 1, ior: 1.62,
  });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDisc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDisc = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vDisc;
        uniform int kind; uniform float seed, bands, shaped; uniform vec3 c0, c1, c2, c3; uniform sampler2D picture;
        ${noise}${pattern}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // The underside is the other cut of the same compound, seen in mirror.
        vec2 dp = vec2(vDisc.x, vDisc.y < 0. ? vDisc.z : -vDisc.z) / ${R.toFixed(2)};
        float dr = length(dp) * ${R.toFixed(2)}, spark;
        diffuseColor.rgb = pressing(dp, spark);
        // Lead-in, gaps between tracks, and the run-out are left smooth.
        float cut = step(.62, dr) * step(dr, 1.42);
        float phase = fract((1.42 - dr) * bands / .8);
        float gap = 1. - smoothstep(0., .011, min(phase, 1. - phase) * .8 / bands);
        float grooved = cut * (1. - gap);
        float fine = 1. - smoothstep(.0025, .012, fwidth(dr));
        float ripple = .5 + .5 * sin(dr * 520.);
        float loud = vn(vec2(dr * 34., seed));
        diffuseColor.rgb *= 1. - grooved * (.07 + .09 * ripple * fine + .06 * loud);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(.16, .3 + .1 * loud, grooved);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(spark * .22);`);
  };
  const body = new T.Mesh<T.BufferGeometry, T.Material>(round, material);
  body.castShadow = body.receiveShadow = true;
  const labels = [1, -1].map(side => {
    const m = new T.MeshStandardMaterial({ roughness: .75 });
    const mesh = new T.Mesh(new T.RingGeometry(.036, .5, 96), m);
    mesh.rotation.x = -side * Math.PI / 2;
    mesh.position.y = side * (h + .0012);
    mesh.receiveShadow = true;
    return mesh;
  });
  group.add(body, ...labels);
  let current = '';

  return {
    group,
    // Labels: a circular crop of the cover, or type for my own records.
    dress(record: Release, side: number, picture: T.Texture | null) {
      const id = record.id + side + (picture ? 1 : 0);
      if (id === current) return;
      current = id;
      const p: Pressing = record.pressing;
      const colors = [0, 1, 2, 3].map(i => p.colors[i] ?? p.colors[1] ?? p.colors[0]);
      (['c0', 'c1', 'c2', 'c3'] as const).forEach((k, i) => uniforms[k].value.set(colors[i]));
      uniforms.kind.value = p.kind === 'picture' && !picture ? 0 : kinds.indexOf(p.kind);
      uniforms.seed.value = [...record.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 97, 7) * .37 + side * 2.1;
      uniforms.bands.value = record.sides[side].tracks.length;
      uniforms.picture.value = picture ?? flat;
      material.opacity = p.opacity;
      material.depthWrite = p.opacity > .6;
      body.geometry = record.heart ? heart : round;
      // Wide-hole centre on sevens, so the label covers more of the disc.
      labels.forEach(l => { l.scale.setScalar(record.size === 7 ? 1.55 : 1); l.visible = p.kind !== 'picture'; });
      group.scale.setScalar(record.size / 12);
    },
    label(map: T.Texture | null, side: 0 | 1 = 0) {
      const m = labels[side].material;
      if (m.map === map) return;
      const fresh = !!m.map !== !!map;
      m.map = map;
      if (fresh) m.needsUpdate = true;
    },
    dispose() { round.dispose(); heart.dispose(); },
  };
}

export function labelArt(record: Release, side: number, cover?: CanvasImageSource) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  const own = record.crate !== 'shelf';
  if (own || !cover) {
    const paper = own ? record.paper! : '#e9e4d6', ink = own ? record.ink! : '#1c1b18';
    g.fillStyle = paper;
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = g.strokeStyle = ink;
    g.lineWidth = 2;
    g.beginPath(); g.arc(256, 256, 236, 0, 7); g.stroke();
    g.textAlign = 'center';
    g.font = `italic bold ${Math.min(58, 760 / record.title.length)}px Georgia`;
    g.fillText(record.title, 256, 150);
    g.font = 'bold 20px "Courier New"';
    g.fillText('BRYAN GAN', 256, 190);
    g.fillText(record.id === 'desk' ? 'BG–001' : record.years ?? '', 112, 263);
    g.fillText('33⅓ RPM', 402, 263);
    g.font = 'bold 74px Arial';
    g.fillText(record.sides[side].name, 256, 376);
  } else {
    g.drawImage(cover, 0, 0, 512, 512);
    g.fillStyle = '#0003';
    g.fillRect(0, 0, 512, 512);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
