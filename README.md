# Playables

Three HTML5 playable ads in the style of Playrix's marketing. Each game builds to **one self-contained HTML file** (~40 KB, no external requests), which is the format ad networks want. The repo deploys to **Vercel** as a review site.

| Game | Files | Mechanic | Inspired by |
|---|---|---|---|
| **Power Climb** | `power-climb.game.js` + `.config.json` | Beat weaker monsters, grow stronger. In level 2 the x2 potion is a trap. | Fishdom eat-smaller-fish-to-grow ads |
| **Bloom Valley** | `garden-match.game.js` + `.config.json` | Match-3 that restores a garden as you play | Gardenscapes / Homescapes core loop |
| **Reef Rescue** | `pipe-flow.game.js` + `.config.json` | Rotate pipes before the fish runs out of oxygen | Fishdom "save the fish" mini-games |

All art is original and drawn in code. Keep Playrix's characters, names and logos out of it.

## Flat layout (no folders)

Every file sits at the top level, so the whole project can be uploaded through GitHub's web page, which drops folders.

```
build.mjs        builds every game into dist/
dev.mjs          local server with rebuild on save
kit.js, kit.css  shared runtime (scaling, input, CTA/MRAID, tutorial hand, end card, tracking)
template.html    single-file wrapper everything is inlined into
landing.html     review page (the site root on Vercel)
<slug>.game.js   a game
<slug>.config.json  its title, hook text, CTA, store URLs, time limit
package.json, vercel.json
```

The build only picks up files named exactly `<slug>.game.js`. Stray files such as `game (1).js` or `config (2).json` are ignored, and you can delete them whenever you like.

## Deploy

1. **GitHub:** in the repo click **Add file → Upload files**, select every file in this folder, drag them in, and click **Commit changes**. Files with the same name (such as `package.json`) are replaced.
2. **Vercel:** **Add New → Project**, import the repo, set Framework Preset to **Other**, and click **Deploy**. `vercel.json` sets the build for you (`npm run build` → `dist/`).
3. Every later commit redeploys automatically.

After a deploy:

- `/` shows all games side by side, with an event log
- `/power-climb/`, `/garden-match/` and `/pipe-flow/` are the playables
- `/downloads/<slug>.html` is the single file to upload to an ad network

## Run locally (optional)

With Node 18+: `npm run dev`, then open http://localhost:5173.

## Before running real ads

- In each `<slug>.config.json`, replace `iosUrl` and `androidUrl` with your real store links.
- Test on a real iPhone and Android phone, in portrait and landscape.
- Run each file through the ad network's own preview tool. The kit already handles MRAID (`mraid.open`), Meta (`FbPlayableAd.onCTAClick`) and Google (`ExitApi.exit`). Meta's limit is 2 MB; most networks allow 5 MB.

## Add a game or variant

Copy a pair, for example `power-climb.game.js` → `power-climb-hard.game.js` and `power-climb.config.json` → `power-climb-hard.config.json`. Edit them and commit. The new game appears on the site automatically.

- In Power Climb, the levels are the `LEVELS` array at the top of the file: monsters, numbers and the winning order.
- Cheap variants worth A/B testing: the hook text, the time limit, the end-card copy, and the colours.
