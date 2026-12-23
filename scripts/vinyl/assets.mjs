// Shrinks what the 3D page has to download. Run it after exporting new models
// or importing new covers:
//   npm i --no-save @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions
//   node scripts/vinyl/assets.mjs [folder holding node_modules]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { contactSheet } from './sheet.mjs';

const need = createRequire(path.resolve(process.argv[2] ?? '.', 'x.js'));
const { NodeIO } = need('@gltf-transform/core'), { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const { dedup, weld, quantize, prune } = need('@gltf-transform/functions');
const home = 'public/vinyl', kb = n => Math.round(n / 1024) + ' KB';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const name of ['turntable', 'crate']) {
  const doc = await io.read(`models/${name}.glb`), root = doc.getRoot();
  // The live site's security policy refuses pictures packed inside a model, so
  // they ship beside it.
  for (const t of root.listTextures()) {
    await sharp(t.getImage()).webp({ quality: 80, effort: 6 }).toFile(`${home}/models/${name}.webp`);
    for (const m of root.listMaterials()) if (m.getBaseColorTexture() === t) m.setExtras({ printed: true });
    t.dispose();
  }
  // Only the painted parts need to know where a picture goes.
  for (const n of root.listNodes()) if (name === 'turntable' && n.getName() !== 'Body') for (const p of n.getMesh()?.listPrimitives() ?? []) for (const s of p.listSemantics()) if (/^TEXCOORD/.test(s)) p.setAttribute(s, null);
  // Positions stay full precision: rounding them would move the hinges.
  await doc.transform(dedup(), weld(), quantize({ pattern: /^(NORMAL|TANGENT|TEXCOORD_\d)$/, quantizeNormal: 8, quantizeTexcoord: 14 }), prune({ keepAttributes: true, keepLeaves: true }));
  const glb = gzipSync(await io.writeBinary(doc), { level: 9 });
  fs.writeFileSync(`${home}/models/${name}.bin`, glb);
  console.log(name, kb(fs.statSync(`models/${name}.glb`).size), 'to', kb(glb.length));
}
for (const name of ['cover', 'inside']) {
  const to = `${home}/${name}-small.webp`;
  await sharp(`${home}/${name}.webp`).resize({ width: name === 'inside' ? 1448 : 1024 }).webp({ quality: 80, effort: 6 }).toFile(to);
  console.log(name, 'for phones', kb(fs.statSync(to).size));
}
const rows = JSON.parse(fs.readFileSync(`${home}/collection.json`, 'utf8'));
await contactSheet(rows.map(r => `${home}/covers/${r.id}.webp`), `${home}/covers.webp`);
console.log('cover sheet', kb(fs.statSync(`${home}/covers.webp`).size));
