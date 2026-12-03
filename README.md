# Playables

Three HTML5 playable ads in the style of Playrix's marketing: short, tactile, and built to end on a store button. Each game builds to **one self-contained HTML file** (no external requests, ~40 KB), which is the format ad networks want. The repo deploys to **Vercel** as a review site where you can play all three side by side.

| Game | Mechanic | Inspired by | What makes it grab attention |
|---|---|---|---|
| **Power Climb** (`power-climb`) | Beat weaker, grow stronger | Fishdom eat-smaller-fish-to-grow ads | Numbers climb fast. In level 2 the shiny x2 potion is the trap: drink it first and you can't beat the dragon. |
| **Bloom Valley** (`garden-match`) | Match-3 + makeover | Gardenscapes / Homescapes core loop | Every flower you match clears a weed and brings colour back to the garden. Includes rockets, bombs and combos. |
| **Reef Rescue** (`pipe-flow`) | Rotate the pipes | Fishdom "save the fish" mini-games | A draining oxygen meter and a gasping fish. A new solvable puzzle is generated on every load. |

> **Copying vs. inspiration:** game *mechanics* aren't protected, but Playrix's characters, art, names and logos are. All the art here is original and drawn in code. Keep it that way: no Austin the butler, no "-scapes" names. Also note that the UK ASA banned some Playrix ads in 2020 because they didn't represent the real game. If you run these as ads, the advertised mechanic should exist in the game you're promoting.

---

## 1. Run it locally

You need **Node 18 or newer** ([nodejs.org](https://nodejs.org)). There are no npm dependencies.

```bash
npm run dev        # builds, serves http://localhost:5173, rebuilds on save
npm run build      # one-off build into dist/
```

Open http://localhost:5173 to see all three games in phone frames, plus an event log showing what each game reports (`start`, `first_interaction`, `win`, `fail`, `end_card`, `cta_click`).

## 2. Project layout

```
src/
  kit/kit.js, kit.css      shared runtime: scaling, input, loop, MRAID/Meta/Google CTA,
                           tutorial hand, confetti, SFX, retry + end card, tracking
  template.html            single-file wrapper that everything is inlined into
  games/<slug>/game.js     the game
  games/<slug>/config.json title, hook text, CTA, store URLs, time limit
  landing/index.html       review page (the site root on Vercel)
scripts/build.mjs          inlines kit + game into dist/<slug>/index.html and checks size/external links
scripts/dev.mjs            local server with rebuild on save
vercel.json                tells Vercel: run `npm run build`, serve `dist/`
```

After building:

- `dist/<slug>/index.html` is the playable, served at `https://your-site.vercel.app/<slug>/`
- `dist/downloads/<slug>.html` is the same file with a friendly name, ready to upload to an ad network

## 3. Put it on GitHub

1. Go to https://github.com/new and create an **empty** repo (for example `playables`). Don't add a README, .gitignore or license, since this repo already has them.
2. In this folder, run:

```bash
git init                          # skip if the folder already has .git
git add .
git commit -m "Initial playables"
git branch -M main
git remote add origin https://github.com/<you>/playables.git
git push -u origin main
```

If you'd rather not use the terminal, open the folder in **GitHub Desktop**, choose "Publish repository", and you're done.

## 4. Deploy on Vercel

1. Sign in at https://vercel.com with your GitHub account.
2. Click **Add New → Project**, find the `playables` repo and click **Import**.
3. Set **Framework Preset** to **Other**. Leave Build Command, Output Directory and Install Command empty, because `vercel.json` already sets them.
4. Click **Deploy**. In about 30 seconds you'll get a URL like `playables-xyz.vercel.app`.

From then on, deploys happen automatically:

- A push to `main` updates the **production** URL.
- A push to any other branch, or a pull request, gets its own **preview URL**. Send that link to whoever reviews the creative.

## 5. Production workflow

1. **Branch per creative or variant:** `git checkout -b power-climb/harder-dragon`
2. Make the change and play it with `npm run dev`.
3. Push the branch and open a PR. Vercel adds a preview link to the PR. Test it on a real phone (iOS Safari and Android Chrome).
4. Merge to `main`. Production updates.
5. Download `/downloads/<slug>.html` from the site and upload it to the ad network.

### QA checklist (each playable, before upload)
- [ ] Plays in portrait **and** landscape (letterboxing works; nothing important gets cut off)
- [ ] The tutorial hand appears in the first second; the first tap does something satisfying
- [ ] Win path, fail path and the timeout (`maxSeconds`) all reach the end card
- [ ] The CTA opens the right store on iOS and on Android (set `iosUrl` / `androidUrl` in `config.json`)
- [ ] No console errors; the file is under the network's size limit (the build warns at 2 MB and fails at 5 MB)
- [ ] Tested in the network's own preview tool (they all have one)

### Ad-network notes
The kit already handles the common hooks:

- **MRAID** (AppLovin, Unity, ironSource, Mintegral, Vungle/Liftoff and others): waits for `ready` and viewability, pauses when the ad is hidden, and opens the store with `mraid.open()`.
- **Meta**: calls `FbPlayableAd.onCTAClick()` when it's present. Meta needs a single HTML file under 2 MB.
- **Google Ads**: calls `ExitApi.exit()` when it's present.

Each network has its own extras (for example, some need a specific wrapper, a `dapi` integration, or a zip). Check the current spec for each network before your first upload, because these change often.

## 6. Make a new game or variant

1. Copy a folder: `cp -r src/games/pipe-flow src/games/pipe-flow-hard`
2. Edit `config.json` (title, hook, store URLs) and adjust `game.js` (for example, raise `O2_SECONDS` difficulty or change the level layout).
3. `npm run build`. Any folder with a `config.json` and a `game.js` gets built and added to the landing page automatically.

Cheap variants worth A/B testing: the hook text, the time limit, the fail-first vs. win-first flow, the end-card copy, and the colour palette.

## 7. Where to take it next
- **Real art:** swap the canvas-drawn shapes for your game's sprites. Inline them as base64 or WebP data URIs so the file stays self-contained, and watch the size budget.
- **Analytics:** `PK.track()` already posts every event to the parent window. Wire it to your MMP or ad-network events.
- **Localisation:** move the `hook` / `endSub` / `cta` strings into per-language configs and build one file per language.
- **Levels:** Power Climb's levels are the `LEVELS` array at the top of `power-climb/game.js` (monsters, numbers, winning order), so a new tower is a quick edit.
