# Seedling (working title)

A portrait idle game for phones. Grow a single seed into a world: the tree on screen *is* your progress.
No ads, no purchases, no timers to pay off. Time away counts fully.

## Run

```powershell
npm install
npm run dev          # http://localhost:5173 (use a phone-sized viewport)
npm run dev -- --host  # open from a phone on the same Wi-Fi
```

## Scripts

| Command | What it does |
|---|---|
| `npm test` | Unit tests (economy, prestige, save/migration, offline, formatting) |
| `npm run sim` | Balance simulator: a greedy bot plays Era 1 (opening every forest gift) and prints pacing, including how long each species took. Args: `npm run sim -- <prestigeFactor> <checkInSeconds> [--nights]`; `--nights` is a player who sleeps from midnight to 8 am |
| `npm run build` | Typecheck and production build with PWA service worker into `dist/` |
| `npm run preview` | Serve the production build |
| `npm run icons` | Regenerate the app icons in `public/icons/` |

## Layout

- `src/core/`: pure game logic, with no DOM. `content/era1.ts` holds all producers, upgrades and traits as data.
- `src/render/`: canvas world. `visuals.ts` maps game state to what you see; `tree.ts` generates the branching tree and roots; `scene.ts` draws sky, meadow, soil with roots and groundwater, the tree, weather and particles. `content/events.ts` and `events.ts` hold the random events.
- `src/ui/`: DOM bottom sheet (tabs Grow / Upgrades / Genome / Look / Stats / Settings) and modals.
- `tools/`: balance simulator and icon generator.

In dev builds (and in the built or installed game once developer mode is on: tap "About" in Settings 7 times; it can be turned off in the Developer card), `window.game.state` is exposed, and Settings has buttons to skip 1h/8h (offline progress) to start a rain, heatwave, bee or ant event, to add a forest gift, jump to the next season or finish every forest friend, plus toggles for infinite gifts, highlighting the best-value purchase, and auto-buying it whenever it's affordable. Best value is the purchase that has paid for itself soonest, counting the time to save up for it, so it only saves up when that's worth it.

## Status

Era 1 ("The Sapling") is complete: a lone sapling in a wild meadow, with the soil cut open below to show roots and groundwater.

- 6 producers and 56 upgrades (35 for every tree plus 3 for each of the 7 species). Every option shows how much sunlight/s it adds (a "best value" highlight is a developer option).
- The Upgrades tab is an upgrade tree: the sun & seasons line is the trunk, and water, night, leaves, wood and blossom branch off it, with the growing species' own branch on the right. A node sits higher the more it costs and needs the one below it. Bought nodes take their branch's colour, affordable ones glow, others show a ring that fills as sunlight comes in, and the ones further up show "?" until you get there. The card at the top shows the chosen node and its Buy button; the tab opens at the next thing to buy.
- Species: every tree starts as an apple (the all-rounder). The Cherry Blossom, Weeping Willow, Spreading Oak, Pine Needles, Olive Branch and Sensitive Leaves traits unlock the cherry, willow, oak, pine, olive and mimosa, which can be chosen for the next tree when the fruit falls (a grown tree never changes species). Each has a passive with a trade-off, its own look (leaf shape, bark, blossom and fruit: apples, cherries, acorns, willow fluff, pine cones, olives, seed pods; the willow, and any tree with the Weeping trait, lets curtains of leafy twigs hang straight down from its crown; the olive has slender leaves that are silver underneath; the mimosa has feathery leaves that fold shut at night, and with Touch-Me-Not whenever you tap the tree, and pink powder-puff flowers), 3 signature upgrades (✦ in the tree, from ☀ 1e9 to 1e13), and its own forest friend. The second signature upgrade needs a third of that friend found, the third needs all of it, so each species takes about a day: a third of its friend comes with each gift. Signature upgrades of another species rest until that species grows again. Once bought, a signature upgrade's genome can be grown (🌰 20/60/180) and then counts for every tree of any species, never twice.
- Water: roots supply it and every part of the tree needs it. Too little and sunlight drops while leaves wilt. Too much and roots rot.
- Random events while the game is open (never while away): heavy rain (you can pay to dig drainage), heatwave (only in summer), a bee to tap, and an ant to tap: its colony buys for you for 5 minutes of open play: always the best value among what's affordable right now, never saving up for something bigger, so it keeps buying even late in a growth (a chip shows how many it bought and the time left; time away doesn't use it up).
- Day and night: a 12-minute cycle on game time (it keeps running while you're away). At night sunlight drops to 15%; night upgrades raise it to at most 80%.
- Seasons: each season lasts 3 days (36 minutes). Sunlight is ×1.1 in spring, ×1.3 in summer (the tree also needs 25% more water, but roots never rot from the change), ×0.85 in autumn and ×0.5 in winter. Each season shows its first change on its first day: blossoms open in spring, fruit sets in summer, leaves turn and fall in autumn, and branches are bare under snow in winter (unless the Look tab keeps leaves on). Spring Flush, Leaf Litter, Bud Scales and Antifreeze Sap boost their own season; Evergreen doubles winter. The hedgehog hibernates and butterflies leave until spring.
- Water upgrades (Mycorrhiza, Taproot, the hedgehog) raise the rot limit as much as they raise supply.
- Forest gifts: one every 8 hours of real time (up to 3 wait). Each holds puzzle pieces and some sunlight. Fourteen animals to assemble on the Animals screen: seven meadow animals from 4 pieces (ladybug) to 30 (bat), and one friend per species (mouse for the apple, bullfinch for the cherry, stag beetle for the oak, frog for the willow, woodpecker for the pine, ring dove for the olive, hummingbird for the mimosa). Each gift holds meadow pieces and, on top, a third of the growing species' friend, so a friend is complete after 3 gifts (a day) of growing its species. Meadow pieces are random, but the first meadow animal still missing pieces is 4 times as likely as the others; meadow gifts grow as the collection fills up (about 35 gifts in all). When only other species' friends are missing pieces, gifts wait unopened until one of those species grows. The board has no outlines or preview, and an animal's picture is only revealed once it's finished. A finished animal gives a lasting bonus and lives in the tree.
- Prestige ("Let the fruit fall") with 13 genome traits, plus the inherited ones. After the fruit falls, a planting screen opens: spend seeds on traits (locked species have their own Grow button there), choose the next tree's species, and plant the seed. If the game is closed before planting, the screen opens again on the next start. This is the only place to grow traits; the Genome tab lists the ones you have. "Scatter Seeds" ends the era; it needs all three signature upgrades of every species (21 in all, so about a day per species can't be skipped) and a genome inherited from each. Seeds from a growth are the cube root of the sunlight gathered (÷1.5e7), so leaving one tree to grow for a day yields few. The old tree steps back into the meadow, so past trees (up to 8) stand behind the new sprout, the start of the grove. Each keeps the look it had when left behind; only the seasons change it.
- 12 elder upgrades need seeds earned over all growths (4 to 65) and signature upgrades found over all species (1 to 21), so a first tree can never reach them and new species have to be explored. The Upgrades tab shows the next one, locked, once fruit can fall; a locked node shows 🌰, ✦ or 🎁 for what it still waits for. Most feed the blossoms from the rest of the tree (e.g. +1% blossoms per twig; these add up with each other). Each has its own look: larger leaves, thicker trunk, wider branches, moss, northern lights, golden motes.
- Pacing: the simulator stays with a species until its three signature upgrades are found (Scatter Seeds needs them all), then plants the next one. A player who checks in every 30 minutes and sleeps 8 hours a night spends about a day on each species (apple 31 h, including learning the game; the others 17½ to 24 h) and finishes Era 1 in about 8 days with 25 prestiges. Checking in every hour gives about 8½ days, and constant play (every 15 s, no sleep) about 7½ days, as the friends' gifts set the pace either way.
- The bottom panel can be dragged by its grab bar or tab bar: up for a tall panel, down to fold it away so only the tabs show and the tree fills the screen. It snaps to these three heights and remembers the choice. Tapping the grab bar folds it away or brings it back, and so does tapping a tab while it is folded. While the panel moves, the picture holds still (the panel slides over it) and redraws once at the new size, so it never flickers.
- Sound effects, synthesized with Web Audio (no audio files): a pluck for growth, bells for upgrades and traits, a rustle and sparkle when a gift opens, a click per puzzle piece, a fanfare when an animal is finished, a chirp for catching the bee or ant, a soft call when an event starts, and a falling whistle and plop when the fruit falls. Settings can turn them off. Vibration has a strength choice in Settings (Light 80 ms to Very strong 260 ms per purchase; bigger moments vibrate up to 2.5× longer), as many phones ignore short pulses; each choice vibrates once when tapped. Sound starts after the first touch (browsers require it) and is silent while the game is in the background.
- Look tab: "Natural" (the default for everything) is the species' own look; traits unlock other looks (tree form, needles, leaf colour, leaves in winter, blossom and fruit colour) that override it, and fruit can show all year or only in summer and autumn. A new trait shows its look at once (species traits don't: growing as that species does); changing it back never removes the bonus.

## Saving and offline play

- The game runs entirely on the device and saves to browser storage every 10 seconds and when it goes to the background. Nothing is ever sent anywhere.
- Built and served over `https` (or `localhost`), a service worker stores the whole game, so it starts without a connection. The dev server over the LAN (`http://192.168…`) has no service worker: the page keeps working only while the tab stays open.
- Updates download in the background and wait: a "✨ New version · Reload" chip appears (checked when the game comes back to the front, and hourly). There is never a reload in the middle of play.
- A save from a newer version is never overwritten. An old tab or cached copy that finds one says so, offers to reload, and stops saving.
- Once there is progress, the game asks the browser to keep its data (Chrome decides silently; Firefox may ask). Settings shows whether it agreed.
- Backups: Settings → "Save backup" opens the phone's share sheet (or downloads on a computer) with `seedling-backup-YYYY-MM-DD.txt`; "Load backup" reads one back. "Copy as text"/"Paste text" still work. After the fruit falls, the game suggests a backup at most once a week, and only if there was none that week.

To test offline play and updates: `npm run build && npm run preview`, open http://localhost:4173, stop the server and reload.

Next: Era 2 (Grove), Era 3 (Island), Era 4 (Planet), ending.
