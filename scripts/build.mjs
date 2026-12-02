// Builds the GitHub Pages site in _site/:
//   - copies photos/ and brand/
//   - shrinks oversized photos (e.g. phone shots uploaded in the browser) without changing their URL
//   - writes manifest.json, which the Main site's photo picker reads
//   - adds the gallery page (site/index.html)
//
// Runs in GitHub Actions on every push. Locally: npm run build, then open _site/index.html
// through any static server (e.g. npx serve _site).

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, '_site');
const DIRS = ['photos', 'brand'];
const IMAGE_RE = /\.(webp|jpe?g|png|gif|avif|svg)$/i;
const RESIZABLE_RE = /\.(webp|jpe?g|png|avif)$/i;
const MAX_SIDE = 2400;
const MAX_BYTES = 1.5 * 1024 * 1024;
const QUALITY = 82;

const inCI = Boolean(process.env.GITHUB_ACTIONS);
function warn(path, msg) {
  console.warn(inCI ? `::warning file=${path}::${msg}` : `warning: ${path}: ${msg}`);
}

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name.startsWith('.')) return [];
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

// When each file was first committed (newest add wins if a path was deleted and re-added).
function addedDates() {
  const dates = new Map();
  let out = '';
  try {
    out = execFileSync(
      'git',
      ['-c', 'core.quotePath=false', 'log', '--no-renames', '--diff-filter=A', '--name-only',
        '--format=%x01%aI', '--', ...DIRS],
      { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] },
    );
  } catch {
    return dates; // not a git checkout, or no commits yet
  }
  let date = '';
  for (const line of out.split('\n')) {
    if (line.startsWith('\x01')) date = new Date(line.slice(1)).toISOString();
    else if (line && !dates.has(line)) dates.set(line, date);
  }
  return dates;
}

// Copies the file to dest, shrinking it if it's too large. Returns the served image's size.
async function publish(src, dest, path) {
  const meta = await sharp(src).metadata();
  const rotated = (meta.orientation ?? 1) >= 5;
  let width = rotated ? meta.height : meta.width;
  let height = rotated ? meta.width : meta.height;

  const tooBig = Math.max(width, height) > MAX_SIDE || statSync(src).size > MAX_BYTES;
  const animated = (meta.pages ?? 1) > 1;
  const isPhoto = path.startsWith('photos/') && RESIZABLE_RE.test(path) && !animated;
  if (!tooBig || !isPhoto) {
    copyFileSync(src, dest);
    return { width, height };
  }

  const format = meta.format === 'heif' ? 'avif' : meta.format; // sharp reports AVIF as heif
  const pipeline = sharp(src)
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true });
  if (format === 'jpeg') pipeline.jpeg({ quality: QUALITY, mozjpeg: true });
  else if (format === 'png') pipeline.png({ compressionLevel: 9 });
  else if (format === 'webp') pipeline.webp({ quality: QUALITY });
  else if (format === 'avif') pipeline.avif({ quality: QUALITY - 30 });
  const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });

  if (data.length >= statSync(src).size) {
    copyFileSync(src, dest); // re-encoding didn't help; serve the original
    return { width, height };
  }
  writeFileSync(dest, data);
  console.log(`shrunk ${path}: ${width}x${height} -> ${info.width}x${info.height}`);
  return { width: info.width, height: info.height };
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const dates = addedDates();
const items = [];
for (const dir of DIRS) {
  for (const file of walk(join(ROOT, dir))) {
    const path = relative(ROOT, file).split(sep).join('/');
    if (!IMAGE_RE.test(path)) {
      warn(path, `not a web image (${extname(path) || 'no extension'}), not published`);
      continue;
    }
    const dest = join(OUT, path);
    mkdirSync(dirname(dest), { recursive: true });

    const item = { path, addedAt: dates.get(path) || statSync(file).mtime.toISOString() };
    if (path.toLowerCase().endsWith('.svg')) {
      copyFileSync(file, dest);
    } else {
      try {
        Object.assign(item, await publish(file, dest, path));
      } catch (err) {
        warn(path, `unreadable image, not published (${err.message})`);
        continue;
      }
    }
    items.push(item);
  }
}

// newest first, brand assets last
items.sort((a, b) => {
  const brandA = a.path.startsWith('brand/');
  const brandB = b.path.startsWith('brand/');
  if (brandA !== brandB) return brandA ? 1 : -1;
  return b.addedAt.localeCompare(a.addedAt) || a.path.localeCompare(b.path);
});

writeFileSync(join(OUT, 'manifest.json'), `${JSON.stringify({ items }, null, 2)}\n`);
copyFileSync(join(ROOT, 'site', 'index.html'), join(OUT, 'index.html'));
console.log(`_site/: ${items.length} images`);
