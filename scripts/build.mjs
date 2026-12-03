// Builds every game in src/games/* into ONE self-contained HTML file
// (kit + css + game code + config inlined) — the format ad networks require.
// Output:
//   dist/index.html                 landing page (play all games in phone frames)
//   dist/<slug>/index.html          the playable (served at /<slug>)
//   dist/downloads/<slug>.html      same file, named for uploading to ad networks
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const dist = path.join(root, 'dist');

// Ad-network size limits (bytes). The strictest common one is ~2 MB (Meta); most allow 5 MB.
const LIMIT_WARN = 2 * 1024 * 1024;
const LIMIT_FAIL = 5 * 1024 * 1024;

const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// String.replace with a function avoids `$&`-style surprises in inlined code.
const put = (html, key, value) => html.replace(key, () => value);

export function build({ quiet = false } = {}) {
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(path.join(dist, 'downloads'), { recursive: true });

  const template = read('src/template.html');
  const kit = read('src/kit/kit.js');
  const css = read('src/kit/kit.css');
  const gamesDir = path.join(src, 'games');
  const slugs = fs.readdirSync(gamesDir)
    .filter((d) => fs.existsSync(path.join(gamesDir, d, 'config.json')) && fs.existsSync(path.join(gamesDir, d, 'game.js')))
    .sort();

  const manifest = [];
  let failed = false;

  for (const slug of slugs) {
    const cfg = JSON.parse(read(`src/games/${slug}/config.json`));
    cfg.slug = slug;
    const code = read(`src/games/${slug}/game.js`);

    let html = template;
    html = put(html, '{{TITLE}}', esc(cfg.title));
    html = put(html, '{{CSS}}', css);
    html = put(html, '{{CONFIG}}', JSON.stringify(cfg).replace(/</g, '\\u003c'));
    html = put(html, '{{KIT}}', kit);
    html = put(html, '{{GAME}}', code);

    // Playables must not load anything from the network.
    const external = html.match(/(?:src|href)\s*=\s*["']https?:\/\/[^"']+/gi) || [];
    if (external.length) { console.error(`✖ ${slug}: external resources found:`, external); failed = true; }

    const bytes = Buffer.byteLength(html);
    if (bytes > LIMIT_FAIL) { console.error(`✖ ${slug}: ${bytes} bytes exceeds 5 MB`); failed = true; }
    else if (bytes > LIMIT_WARN && !quiet) console.warn(`! ${slug}: ${bytes} bytes is over Meta's 2 MB limit`);

    fs.mkdirSync(path.join(dist, slug), { recursive: true });
    fs.writeFileSync(path.join(dist, slug, 'index.html'), html);
    fs.writeFileSync(path.join(dist, 'downloads', `${slug}.html`), html);
    manifest.push({ slug, title: cfg.title, tagline: cfg.tagline, inspiredBy: cfg.inspiredBy, bytes });
  }

  const landing = put(read('src/landing/index.html'), '{{GAMES_JSON}}', JSON.stringify(manifest));
  fs.writeFileSync(path.join(dist, 'index.html'), landing);

  if (!quiet) {
    console.log('\nBuilt playables:');
    for (const m of manifest) console.log(`  /${m.slug.padEnd(14)} ${(m.bytes / 1024).toFixed(1).padStart(7)} KB  ${m.title}`);
    console.log('');
  }
  if (failed) process.exitCode = 1;
  return manifest;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build();
