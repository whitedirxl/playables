# Playables

Three HTML5 playable ads in the style of Playrix's marketing. Each game builds to **one self-contained HTML file** (~40 KB, no external requests), which is the format ad networks want. The repo deploys to **Vercel** as a review site.

| Game | Files | Mechanic | Inspired by |
|---|---|---|---|
| **Frog Alchemist** | `alchemy-match.game.js` + `.config.json` | Match-3 where a match is a number SEQUENCE (1-2-3, 1-2-3-4, 1-2-3-4-5) in any row or column, either direction. Cleared runes become gold in the frog's cauldron. | Gardenscapes / Homescapes match-3 + makeover |
| **Hungry Vampire** | `vampire-feast.game.js` + `.config.json` | Rotate pipes so sausages reach the plate and beer reaches the mug. The two routes must cross, so bridge pieces carry one over the other. Hunger timer. | Fishdom "save the fish" pipe mini-games |
| **Alien Makeover** | `alien-style.game.js` + `.config.json` | Teleport around the Earth Mall putting clothes on in the right order (undies before pants, socks before shoes, shirt, tie, jacket). Wrong item ends up on its head. | Fishdom eat-to-grow ads (order puzzle) |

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
- `/alchemy-match/`, `/vampire-feast/` and `/alien-style/` are the playables
- `/downloads/<slug>.html` is the single file to upload to an ad network

## Run locally (optional)

With Node 18+: `npm run dev`, then open http://localhost:5173.

## Before running real ads

- In each `<slug>.config.json`, replace `iosUrl` and `androidUrl` with your real store links.
- Test on a real iPhone and Android phone, in portrait and landscape.
- Run each file through the ad network's own preview tool. The kit already handles MRAID (`mraid.open`), Meta (`FbPlayableAd.onCTAClick`) and Google (`ExitApi.exit`). Meta's limit is 2 MB; most networks allow 5 MB.

## Add a game or variant

Copy a pair, for example `alien-style.game.js` → `alien-style-v2.game.js` and `alien-style.config.json` → `alien-style-v2.config.json`. Edit them and commit. The new game appears on the site automatically.

- Alien Makeover: the `LEVELS`, `REQ` (what must go on first) and `FAIL_MSG` tables at the top of the file.
- Frog Alchemist: `GOAL`, `MOVES` and `WEIGHTS` (how common each number is) at the top.
- Hungry Vampire: `HUNGER_SECONDS` and the source/dish columns at the top.
- Cheap variants worth A/B testing: the hook text, the time limit, the end-card copy, and the colours.
