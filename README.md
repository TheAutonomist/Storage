# The A

Image library for [TheAutonomist/Main](https://github.com/TheAutonomist/Main), served from GitHub Pages at
**https://theautonomist.github.io/Storage/**.

- **Gallery:** https://theautonomist.github.io/Storage/ (search, click a photo to copy its URL)
- **Manifest:** https://theautonomist.github.io/Storage/manifest.json (read by the site's photo picker)

Every push to `main` republishes the library. A new photo shows up in the gallery and the picker about a minute later.

## Add photos

**From the browser (phone or computer)**

1. Open [photos/](https://github.com/TheAutonomist/Storage/tree/main/photos) → **Add file → Upload files**.
   To file them in a subfolder, open that folder first, or drag a whole folder (e.g. `2026-12-election/`) onto the page.
2. Commit. That's it. Copy the photo's URL from the [gallery](https://theautonomist.github.io/Storage/) once it appears.

Large photos (over 2400 px or 1.5 MB) are shrunk when they're published, so phone photos are fine
as they are. The original stays in the repo. Use JPG, PNG, WebP, AVIF, GIF or SVG. iPhone HEIC files
aren't supported, so export them as JPG first.

**From a computer (compresses to WebP before upload, removes location data)**

```bash
npm install                     # first time only
npm run add -- ~/Desktop/cover.jpg ~/Desktop/photo2.png
git add photos && git commit -m "Add photos" && git push
```

Files land in `photos/YYYY/MM/<name>-<hash>.webp` (max 2400 px, quality 82).
Options: `--folder 2026/12/event-name`, `--max 1600`, `--quality 80`, `--keep` (no conversion).

> The repo is public. Photos uploaded straight from a phone can carry the location they were taken
> in their metadata. `npm run add` strips it; browser uploads keep it in the repo's copy.

## Remove or rename a photo

Delete or move the file on GitHub and commit. Any article that still uses the old URL will show a
broken image, so check before removing anything that's been published.

## Layout

```
photos/          article images (any subfolders, e.g. YYYY/MM/)
brand/           logo / banner (never resized)
site/index.html  the gallery page
scripts/         add.mjs (local upload helper), build.mjs (builds the Pages site)
```

`manifest.json` isn't committed. It's built on every deploy. Each photo's `addedAt` is the date of the
commit that added it. To preview locally: `npm run build`, then `npx serve _site`.

## Limits

GitHub Pages serves sites up to 1 GB, with a soft limit of 100 GB of traffic a month.
At about 300–500 KB per photo, that's room for a few thousand photos.

## One-time setup

1. Push this repo to `TheAutonomist/Storage` (public).
2. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
3. Run the **Publish photos** workflow once (Actions tab → Publish photos → Run workflow), or just push.
