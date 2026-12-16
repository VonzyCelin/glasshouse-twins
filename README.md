# The Glasshouse Twins

[![make.fun · best-spot-the-difference-game-20261216-0400](https://make.fun/badge/best-spot-the-difference-game-20261216-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/VonzyCelin/glasshouse-twins/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261216-0400/VonzyCelin/glasshouse-twins/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261216-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261216-0400)

**Two of every house. Twelve quiet changes in each.**

A spot-the-difference conservatory: ten hand-painted botanical glasshouses,
each shown twice — the original, and its twin, in which exactly twelve things
have been quietly rearranged. A songbird has flown off. The snail changed its
shell. The moon is no longer full. The setting sun grew a halo. Find them all.

Everything is drawn in code on canvas — no image assets, no fonts, no network.
Every sound is a tiny WebAudio chime. Open `game/index.html` in desktop Chrome
and play, online or off.

![Orchid House, mid-game](screenshots/1-orchid-house.jpg)

## The ten houses

| House | Light | Twelve changes include… |
|---|---|---|
| **Orchid House** | dawn | a magenta orchid turned white, a vanished glass orb, a snail with a new shell |
| **Fern Grotto** | green shade | a narrowed waterfall, a teal frog, a third mushroom, a flipped sign |
| **Cactus Dome** | desert noon | a cactus that grew an arm, a dropped lizard, a missing skull |
| **Koi Conservatory** | mirror water | a koi that changed colour, a surfaced turtle, a tipped bucket |
| **Butterfly Wing** | tropical noon | a blue monarch, a hatched chrysalis, a hummingbird visitor |
| **Herb Spiral** | morning | a moved sundial shadow, a vanished beehive, a cat that changed colour |
| **Palm Court** | golden hour | a parrot in new plumage, a dropped coconut, an uninvited monkey |
| **Night Bloom House** | moonlight | a crescent moon, an owl that opened its eyes, glowing mushrooms |
| **Sunset Succulent Dome** | desert sunset | a haloed sun, a blushing rosette, a hummingbird visitor, a tortoise |
| **Alpine Rockery** | snow light | a flag on the peak, melted icicles, a vanished robin, pink edelweiss |

120 differences in total. Each scene is a painter function; a seeded RNG is
reset before every paint, so the two panels are pixel-identical except where a
difference deliberately changes them — and composite props (hanging planters,
palms, beds, shelves) use their own local RNG streams, so a vanished planter
can never shift the rest of the scene.

## Modes

- **Relaxed** — no clock, 5 hints. For sipping tea.
- **Timed** — 3:00 on the clock; misclicks cost points *and* five seconds,
  leftover time pays a bonus.
- **Expert** — no hints, hit-zones shrunk to 62%, misclicks cost 120, and a
  300-point completion bonus if you survive it.
- **Daily Seed** — the date seeds one house and picks 8 of its 12 changes to
  be in play. Same house, same eight, for everyone, all day.

## Tools of the keeper

- **Blink-compare** — hold `B` (or the button) and the twin flashes back to
  the original; changes flicker. Release to return.
- **Magnifier** — `M` toggles a 2.3× brass lens that follows your cursor over
  either panel.
- **Hints** — `H` rings one unfound change, for 50 points.
- **Combo multiplier** — find changes in quick succession (under 8 s apart) to
  climb to ×4. A misclick or a hint resets it.
- **Keyboard spotting** — arrow keys move a crosshair over the twin, `Enter`
  spots. Shift for fine steps.
- **Score ledger & breakdown** — a live ledger under the panels (base, combo,
  hints, misclicks), and a full breakdown with stars and the list of
  everything you found at the end of each house.
- **Keeper's journal** — best score and stars per house, plus today's daily
  result, kept in `localStorage`. The scene wall shows your progress.
- **Sound** — mutable WebAudio chimes that rise with your combo. No assets.

## Self-verify

Append `?verify=1` to the page URL. The game paints every house both ways,
pixel-diffs the panels, and reports per difference: changed pixels inside its
hit circle, bounds, and separation from its neighbours.

```
VERIFY PASS 120/120 differences change pixels, in bounds, well separated
```

Screenshot states are deterministic too: `?shot=1` … `?shot=4` render the
exact mid-game scenes in `screenshots/`.

## Run it

```sh
# just play (static files, no build, no network):
open game/index.html            # or serve the folder with any static server

# make.fun dossier (Node 22+, standard library only):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# -> out/game/, out/screenshots/, out/dossier.json
```

## Layout

```
main.ts                  make.fun entry: copies game/ + screenshots/, writes dossier.json
vendor/makefun-game.ts   vendored make.fun dossier library (unchanged from the kit)
game/index.html          page shell: HUD, scene wall, panels, toolbar, overlay
game/style.css           botanical green / parchment / brass theme
game/game.js             everything else (~2,300 lines, no dependencies):
                           drawing helpers, glasshouse shell, 10 scene painters
                           × 12 differences, modes, blink/magnifier/hints,
                           combos, journal, audio, ?verify=1, ?shot=1..4
screenshots/             4 real renders (1280×717 JPEG)
LICENSE                  MIT
```

## Licence

MIT — see [LICENSE](LICENSE).
