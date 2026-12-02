// Compresses images to WebP and files them under photos/YYYY/MM/.
// Push afterwards; GitHub Actions publishes them and updates the picker's manifest.
//
// Usage:
//   npm run add -- ~/Desktop/cover.jpg ~/Desktop/inside.png
//   npm run add -- --folder 2026/12/student-council ./shots/*.jpg
//   npm run add -- --max 1600 --quality 80 photo.jpg
//   npm run add -- --keep logo.png          (copy as-is, no conversion)

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BASE_URL = 'https://theautonomist.github.io/Storage/';

const args = process.argv.slice(2);
const opts = { folder: '', max: 2400, quality: 82, keep: false };
const files = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--folder') opts.folder = args[++i];
  else if (a === '--max') opts.max = Number(args[++i]);
  else if (a === '--quality') opts.quality = Number(args[++i]);
  else if (a === '--keep') opts.keep = true;
  else files.push(a);
}

if (!files.length) {
  console.error('Usage: npm run add -- [--folder YYYY/MM/name] [--max 2400] [--quality 82] [--keep] <files...>');
  process.exit(1);
}

const now = new Date();
const folder = (opts.folder || `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`)
  .replace(/^\/+|\/+$/g, '')
  .replace(/^photos\//, '');
if (!folder || folder.split('/').some((p) => !p || p === '..' || p.startsWith('.'))) {
  console.error(`Bad --folder: ${opts.folder}`);
  process.exit(1);
}
const outDir = join(ROOT, 'photos', folder);
mkdirSync(outDir, { recursive: true });

function slug(name) {
  // keeps letters in any script (封面-照片), drops accents and punctuation
  const s = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return s || 'img';
}

const added = [];
let failed = 0;
for (const file of files) {
  if (!existsSync(file)) {
    console.error(`skip (not found): ${file}`);
    failed++;
    continue;
  }
  const buf = readFileSync(file);
  const hash = createHash('sha1').update(buf).digest('hex').slice(0, 6);
  const ext = extname(file);
  const base = `${slug(basename(file, ext))}-${hash}`;

  let outName;
  try {
    if (opts.keep || /\.(svg|gif)$/i.test(ext)) {
      outName = `${base}${ext.toLowerCase()}`;
      copyFileSync(file, join(outDir, outName));
    } else {
      outName = `${base}.webp`;
      await sharp(buf)
        .rotate()
        .resize({ width: opts.max, height: opts.max, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: opts.quality })
        .toFile(join(outDir, outName));
    }
  } catch (err) {
    // e.g. HEIC from an iPhone: export as JPEG first (Photos → File → Export)
    console.error(`skip (can't read image): ${file} — ${err.message}`);
    failed++;
    continue;
  }
  added.push(`photos/${folder}/${outName}`);
}

if (added.length) {
  console.log('\nAdded (live about a minute after you push):');
  for (const p of added) console.log(`  ${BASE_URL}${p}`);
  console.log('\nNext: git add photos && git commit -m "Add photos" && git push');
}
if (failed) process.exitCode = 1;
