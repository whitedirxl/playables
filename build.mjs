// Builds every game into ONE self-contained HTML file (the format ad networks require).
//
// FLAT LAYOUT: every source file sits at the top level of the repo, so it can be
// uploaded through GitHub's web page (which drops folders). A game is a pair:
//   <slug>.game.js      the game code
//   <slug>.config.json  title, hook text, CTA, store URLs, time limit
// Shared files: kit.js, kit.css, template.html, landing.html
//
// Output:
//   dist/index.html                 landing page (play all games in phone frames)
//   dist/<slug>/index.html          the playable (served at /<slug>/)
//   dist/downloads/<slug>.html      same file, named for uploading to ad networks
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(root, 'dist');

// Ad-network size limits (bytes). The strictest common one is ~2 MB (Meta); most allow 5 MB.
const LIMIT_WARN = 2 * 1024 * 1024;
const LIMIT_FAIL = 5 * 1024 * 1024;
const REQUIRED = ['kit.js', 'kit.css', 'template.html', 'landing.html'];

const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// String.replace with a function avoids `$&`-style surprises in inlined code.
const put = (html, key, value) => html.replace(key, () => value);

export function build({ quiet = false } = {}) {
  const missing = REQUIRED.filter((f) => !fs.existsSync(path.join(root, f)));
  if (missing.length) {
    console.error(`✖ Missing required file(s) at the top level of the repo: ${missing.join(', ')}`);
    process.exitCode = 1;
    return [];
  }

  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(path.join(dist, 'downloads'), { recursive: true });

  const template = read('template.html');
  const kit = read('kit.js');
  const css = read('kit.css');

  // Only exact "<slug>.game.js" names count, so stray uploads like "game (1).js" are ignored.
  const slugs = fs.readdirSync(root)
    .map((f) => /^([a-z0-9-]+)\.game\.js$/.exec(f))
    .filter(Boolean)
    .map((m) => m[1])
    .sort();

  const manifest = [];
  let failed = false;

  for (const slug of slugs) {
    if (!fs.existsSync(path.join(root, `${slug}.config.json`))) {
      console.error(`✖ ${slug}.game.js has no matching ${slug}.config.json`);
      failed = true;
      continue;
    }
    const cfg = JSON.parse(read(`${slug}.config.json`));
    cfg.slug = slug;
    const code = read(`${slug}.game.js`);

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

  if (!manifest.length) { console.error('✖ No games found. Expected files like power-climb.game.js + power-climb.config.json'); failed = true; }

  const landing = put(read('landing.html'), '{{GAMES_JSON}}', JSON.stringify(manifest));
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
