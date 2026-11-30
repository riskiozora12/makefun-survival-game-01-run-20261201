[![make.fun · makefun-survival-game-01-run-20261201](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/riskiozora12/makefun-survival-game-01-run-20261201/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/riskiozora12/makefun-survival-game-01-run-20261201/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# Ashenvale — Survive the Long Night

A complete original top-down 2D survival game that plays offline in a desktop browser from static files. You wake in a meadow valley at dawn with nothing but a straw hat and a backpack. Gather wood, stone, fiber and food by day, build a campfire before dark, and live through three nights while wolves hunt in the dark and a boar roams the meadow.

## The game

- **A living valley** — a seeded meadow/forest with trees, rocks, berry bushes, mushrooms, grass tufts and a pond, wrapped in a ring of pines, with a camera that follows you.
- **Day and night** — a ~3-minute cycle from dawn through dusk to a starlit night, with darkness, a vignette, and campfire light that pushes the dark back.
- **Health and hunger** — hunger drains over minutes; berries and mushrooms stave it off, and a meal cooked at a campfire restores far more. Health regrows while you are well fed, and the cold bites at night away from fire or shelter.
- **Gathering and crafting** — chop trees, mine rocks, pick berries and mushrooms, gather fiber. Craft a stone axe, a torch, a campfire, wooden walls and a lean-to shelter. Cook raw meat at the fire.
- **Threats** — wolves spawn at night and chase you, but will not step into campfire light; killing one drops meat. A boar charges if you get too close by day.
- **Win or lose** — survive 3 nights to win; die and the valley keeps your tally.

All art is flat-colour canvas drawing made for this game, and all sound is synthesised with WebAudio (chop, pickup, eat, wolf growl, fire crackle) — no audio files, no network requests, nothing loaded from outside `game/`.

## Controls

| Key | Action |
| --- | --- |
| WASD / Arrows | Move |
| Mouse click | Chop, mine, or fight toward the cursor |
| E | Gather the nearest resource |
| F | Eat the selected food |
| C | Cook at a campfire (meat or mushrooms → meal) |
| B | Build & craft menu |
| 1–5 | Craft (axe, torch, campfire, wall, shelter) |
| Q / Tab | Cycle the hotbar |
| Esc | Pause |
| R | Restart after game over or victory |

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no dependencies, no network.

## Screenshots

The four shots in `screenshots/` are real renders of the game's own code (`?shot=...&seed=1`): day 1 morning, gathering, night at the campfire with wolves at the edge of the light, and a day-2 camp with walls and shelter.

---

Built for the [make.fun best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200) — play more entries at https://make.fun/?ref=wt28nn7m
