# Mini Pinball

**Status: Finished (v1.2, December 2026).** Playable on desktop and phones, installable, plays offline.

A small carnival-night pinball table. Pull the plunger, then keep the ball alive with two flippers. Three star bumpers, two little pop posts, two slingshots, three star lanes that raise your multiplier, and three targets that pay a bonus. Three balls, and your high score is saved.

**Play:** https://zach-shirley.github.io/mini-pinball/

![Mini Pinball: the carnival table with three star bumpers, slingshots and flippers](docs/screenshot.png)

## How to play

- **Launch:** hold Space or ↓ (or hold the screen) to pull the plunger back, then let go. A longer pull shoots harder; a quick tap does nothing.
- **Flippers:** ←, A or Z for the left flipper; →, D or L for the right. On a phone, hold the left or right half of the screen.
- Bumpers score 100 and slingshots 30. Rolling through all three star lanes at the top raises the multiplier, up to ×5, and pays 2,000. Each flipper press shifts the lit stars sideways, so you can line up the dark one. Lit stars and the multiplier carry over to your next ball.
- **Prize Night** (the main mode): every act you finish and every ball you lose wins a prize, picked from three before the next launch. There are eight kinds, they last all game and add up. After each finale comes a new night on a steeper table. It keeps its own best score. **Classic** is the table without prizes.
- The show: four acts, painted in the middle of the table with what to aim for lit up. Pop 8 bumpers (wins a ball saver), hit the three targets (a second ball), light the three stars (a ball saver), then 15 more bumpers for the grand finale: three balls and 20 seconds of double points. Each act pays 1,000, and progress carries over between balls. After the finale the show starts again, a little longer.
- With more than one ball in play, losing one costs nothing. A ball lost in the first 10 seconds of a multiball drops straight back in.
- Hitting all three orange targets on the left wall pays 5,000 and turns on the ball saver.
- For 8 seconds after each launch the ball saver gives back a drained ball, once per ball. You get 3 balls per game.
- P or Esc pauses. Enter plays again from the end screen.

## Run it locally

```
npm install
npm run dev        # http://127.0.0.1:5561
npm test
npm run build      # base "/"
BASE_PATH=/play/mini-pinball/ npm run build   # or: npx vite build --base=/play/mini-pinball/
```

On Git Bash for Windows, set `MSYS_NO_PATHCONV=1` before passing `BASE_PATH`. When previewing a base-path build, pass the same `BASE_PATH` to `vite preview`.

## How it works

Vite and TypeScript with no runtime dependencies, drawn on a 2D canvas. `src/engine.ts` holds the table and its physics apart from the drawing. The table is 400×700 units built from line segments (walls, slingshots, targets) and circles (bumpers). The ball is moved in small substeps (under 1/900 s at a time), so even a very fast ball can't pass through a wall. Flippers turn at a fixed speed, and a hit uses the flipper's surface speed at the contact point, so a hit near the tip shoots harder than one near the pivot. A gate closes the plunger lane once the ball is out, and a ball that sits still for 2.5 seconds gets a small nudge. The screen runs the physics on a fixed 1/120 s clock. The menu shows the table playing itself. All music and sound effects are synthesised in code with Web Audio (`src/audio.ts`): an original carnival waltz on a little calliope, and bumper notes that climb a chord. The live site is built and published to GitHub Pages by `.github/workflows/pages.yml` (tests, then a build with base path `/mini-pinball/`). `build/pwa-plugin.ts` writes a service worker that precaches the build relative to its own scope.

## Verification

- `npm test` (11 tests):
  - a launch leaves the plunger lane;
  - 40 random very fast balls never escape the cabinet;
  - a raised flipper sends a resting ball up the table;
  - bumpers kick and score;
  - the ball saver returns one drained ball, and three drains end the game;
  - lighting all three star lanes raises the multiplier;
  - all three targets pay the bonus;
  - the lane gate keeps the ball out of the plunger lane;
  - a simple flipper bot keeps balls alive for minutes and scores;
  - a quick tap on the plunger doesn't launch, and a weak pull never leaves the ball stuck;
  - flipper presses shift the lit stars, and stars and multiplier carry to the next ball.
- `tests/show.test.ts` (6 more tests): each act's reward, losing one of several balls, the finale's double points, and three fast balls never leaving the table.
- v1.2 balance, 30 scripted games each on the old and new rules: a player who misses 3 in 10 flips had a middle score of about 27,600 before and 56,700 now (57 and 74 seconds a game); one who misses over half had 11,300 and 14,400 (38 and 44 seconds).
- Engine checks while building: a game with no flipping ends in about 15 seconds, and random flipper mashing doesn't last much longer, so it takes real play to score.
- Headless Chromium (Playwright): how-to, menu, launch and flippers at 1280×720 with the keyboard and at 390×844 and 844×390 with touch; a minute of play driven by real key presses; game over with the high score saved; Enter plays again; Esc pauses; the service worker registers. No console errors.
- Haiku play-test on the live site (keyboard, phone touch in portrait and landscape). It found no crashes and no ball passing through walls or flippers. It did find that a quick tap launched a waiting ball, that the multiplier was almost never reached, that short and medium pulls launched the same, and that Enter also pulled the plunger. v1.1 fixes these: a minimum pull, lane-change stars that carry over between balls, a wider launch range, and Enter removed from the launch keys. It also moves the launch hint off the flippers and clears up the ball-saver wording. While re-checking, a bot found a spot where the ball could rest between the left rail and the flipper pivot. The rails now end on top of the flippers. In 12 bot games afterwards the ball never sat still for more than a second, and most games reached ×2 or better.
- Not tested: real phones and how the music sounds on phone speakers.

## Known limitations

- One table layout. No tilt or nudge controls.
- In phone landscape the table is small, because it is a tall table.
- High scores are stored per device (localStorage).

## Story

Part of Foundry's Arcade Classics set: quick, original takes on well-known genres for the Foundry Arcade, a hub of browser games aimed at roughly 11 to 13 year olds. Pinball is a familiar genre. This table's own pieces are the layout, the carnival-night look, the star lanes and targets, the scoring and the calliope music.

## AI assistance and Zach's role

Claude Code (Anthropic) wrote the code, art, synthesised audio and tests. Zach Shirley chose to build a quick set of original genre games for his arcade, set the rules for originality and publication, and owns the project.

## Attribution

- No third-party assets. Fonts come from the visitor's own system.

## License

All rights reserved; source is public to read.
