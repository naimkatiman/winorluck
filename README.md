# WinOrLuck

**[Open the website](https://winorluck.m-naim.workers.dev)**

**Which US stock strategies really beat the market, and which were just lucky?**

WinOrLuck tests 30 simple strategies on US stock returns since July 1963, after trading costs, and says plainly how each one did. Pick a mix on the website, or run it all yourself.

## What you can do on the website

Everything is drawn live in 3D, and every part also works by keyboard and without 3D.

- **Luck machine:** load coins, bet on skill or luck, pull the lever. 125 marbles show how often luck did as well. Then take your ticket.
- **The ride:** sit in the car from 1963 to today. The water is the market. The flag on your car shows how far ahead or behind you are. The track is slightly smoothed; the number on the flag is exact.
- **Guess:** which chart is a real strategy, and which is only coin flips?
- **All 30:** posts in a tank. Turn the wheel to cut the trading costs.
- **The answer:** four drop towers. Height is the return, the fall is the worst drop.
- **The vault:** two strategies, locked before their first month.
- **Your own pick:** lock the mix in the machine and see every month how it does against the market and the two in the vault. It stays in your browser and in its link.

How it is built is in [`site/3d/README.md`](site/3d/README.md).

## Is your own backtest just luck?

**[Check your own strategy](https://winorluck.m-naim.workers.dev/check/)**

Put in a strategy's lead over the market, or a list of trades, and say how many versions you tried. 125 marbles show how often the best of that many ideas with no edge would do as well, and the page says how long it would need to run to pass. Pasted results never leave your browser.

It uses a one-sided t-test, corrected for the number of tries as if they were separate ideas. Neighbouring results that move together count as less evidence. Systems that win small almost every time and rarely lose big can fool it, and the page says so. `npm run calibrate:check` measures how often it passes made-up results with no edge.

## What it finds

Data through October 2026, at realistic trading costs:

- **None of the 30 clearly beat the market**, at trading costs like those of the time. Eight came out ahead, by a margin that could be luck.
- **Costs decide a lot.** With today's 0.25% a trade all the way back to 1963, rising + cheap + profitable would have passed the long test. Nobody could trade that cheaply then.
- **Since 1994, none passes at any of the three cost levels.** By then the best-known of these ideas were public.
- **Leaving the market when it trends down** made the worst drop much smaller: 21% to 28%, against 43% to 62% without it. It cost return in all 15 mixes.

## The strategies

There are four ideas. Every mix of them makes 15 strategies, each with and without a safety exit.

| Idea | Buys | Replaced each month (our estimate) |
|---|---|---|
| Rising | Big stocks in the top 30%* for the past year's return, skipping the latest month | 25% |
| Cheap | Big stocks in the top 30%* for book value against price | 3% |
| Profitable | Big stocks in the top 30%* for operating profit against book value | 3% |
| Calm | The largest fifth of stocks that are also in the steadiest fifth of the market | 15% |

\* By New York Stock Exchange cut-offs.

The safety exit moves everything to Treasury bills when the market ends a month below its ten-month average. It only uses what was known at the end of the month before.

## Trading costs

Each buy and each sale costs 1% until April 1975, 0.6% until 1990 and 0.25% since. This follows [Jones (2002)](https://business.columbia.edu/sites/default/files-efs/pubfiles/4048/A%20century%20of%20Market%20Liquidity%20and%20Trading%20Costs.pdf), who finds at least 1% from 1953 to 1975 and below 0.5% since 1991. The steps after 1975 are our estimates. You can also choose 0.25% or 0.1% for every year.

## The luck test

Try 30 strategies and the best one will look good even if none of them works. So we reshuffle history 10,000 times, in blocks of 12 months, as if no strategy had an edge, and record the best of the 30 each time. A strategy passes when luck does as well in 5% of those histories or fewer. This is known as White's reality check.

`npm run calibrate` measures how often the test names a winner when there is none.

## Run it

You need Node.js 22 or newer. There is nothing to install.

```sh
npm run update   # download the data and recalculate
npm test
npm run build    # writes the website to dist/
npx wrangler@4 dev   # opens it at http://127.0.0.1:8787
```

The last command downloads Cloudflare's local server the first time.

`update` refuses to save anything if a file is damaged, a month is missing, a return looks impossible, or a result changed more than expected.

After new monthly data, `node scripts/tickets.cjs <playwright folder> <browser>` redraws the pictures for shared tickets. Until then a shared ticket shows the general picture.

## The live scoreboard

Two mixes were fixed on 23 December 2026, in [`data/scoreboard.json`](data/scoreboard.json). Every month from January 2027 is scored against the market. A saved score is never changed.

For visitors who lock their own pick, the same file also keeps the running lead of all 30 strategies, with one decimal. A pick counts from the first full month after it was locked. The date in a link can be edited, so a pick is a personal record and not proof.

## 24 more rules

We also tested 24 rules for when to buy, sell, borrow or hold bonds. They were fixed before the results. None passes the luck test. Partly moving to cash in downtrends made the worst drop smaller (26% against 50%), but earned less: 0.6 points a year since 1963 and 3 points a year since 2010. See [all rules and results](research).

## Can Gemini beat doing nothing?

A paper-money contest between Gemini 4 Hydrogen (through OpenRouter), a plain trend rule and holding the market. The rules are in [CONTEST.md](CONTEST.md).

It starts once the repository has a secret named `OPENROUTER_API_KEY`. To check the key, run the "Contest" workflow by hand: it makes one test call and saves nothing. Give the key a small monthly limit. One year should cost less than a dollar.

## How updates reach the website

A GitHub job looks for new data twice a week. If every check passes, it saves the results in this repository. The website reads them from here and shows them within about an hour. If GitHub can't be reached or the file is damaged, visitors see the last copy that was published with the site.

## Data

Returns come from the [Kenneth R. French Data Library](https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html). It allows charts and statistics, but not sharing the data itself. So this repository holds results only, and each run downloads the files again. The library's authors have no part in this project.

## Not investment advice

This project is for learning. Past results don't predict the future, and you can lose money in stocks.

MIT licence. The fonts, Outfit and Inter, use the SIL Open Font License.
