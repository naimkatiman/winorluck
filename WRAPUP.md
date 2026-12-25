# Wrap-up, 26 December 2026

Branch `100x/wrapup-20261226`, made from `main` at `116fa3d`.

## Works

**The path:** a visitor picks a mix, pulls the lever, sees how often luck did as well, picks the next mix at the end of the page and tests that.

**Run it** (Node.js 22 or newer, nothing to install):

```sh
npm run build
npx wrangler@4 dev   # http://127.0.0.1:8787
```

**Evidence, from a fresh checkout of commit `c0a8510`:**
- 76 of 76 tests pass, the build works, the README command starts the site.
- 35 of 35 checks in a real browser pass on the whole main page, including the lever, the verdict and the flight back.
- The flight back to the machine landed 3 times out of 3.
- Screenshots: `.100x/shots/wrapup/`. They show the version without 3D, because that browser has none.

**Also working,** tried on the same code before the checkout: the page `/check/` for your own backtest (28 of 28 checks, desktop and phone), less motion, no 3D, and sound.

## Cut

Nothing. No dead links and no half-finished parts are visible. The Gemini contest has not started, and the page already hides it until its first answer. It turns itself on.

## Known problems

- **`/check/` is not on the live site.** It is merged into `main` but was never published. The live site is v22, without the page and without links to it.
- **The Gemini contest missed December.** The repository secret `OPENROUTER_API_KEY` is not set. The next window opens on 20 January 2027.
- **The flight back is slow on an overloaded computer.** Planned: about 5 seconds. Measured here: 5, 9 and 13 seconds, when the whole computer stalled. One browser check with a 15 second limit failed twice because of this.
- **Two sounds share the name `lift`** in `site/3d/sound.js` (lines 40 and 83), so the second one replaces the first.
- On phones the top of the spiral is cut off at the end of the page.

## Left to do, in order

1. Publish `/check/`: `npm run build && npx wrangler@4 deploy`.
2. Merge this branch. It changes the README and adds this note, nothing else.
3. Set the secret `OPENROUTER_API_KEY` before 20 January, with a new key.
4. Give one of the two `lift` sounds its own name.
5. After each month of new data, run `scripts/tickets.cjs` as the README says.

## Time

Finished at 00:48, 12 minutes before the deadline of 01:01.
