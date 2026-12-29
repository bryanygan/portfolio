import sharp from 'sharp';

// Every cover of a crate on one small sheet, so it never shows a bare sleeve
// while the full-size art is on its way. crate.ts reads it 14 across.
export async function contactSheet(files, out, cell = 96, across = 14) {
  const cells = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(cell, cell, { fit: 'cover' }).toBuffer(), left: i % across * cell, top: Math.floor(i / across) * cell })));
  await sharp({ create: { width: across * cell, height: Math.ceil(files.length / across) * cell, channels: 3, background: '#222' } }).composite(cells).webp({ quality: 66, effort: 6 }).toFile(out);
}
