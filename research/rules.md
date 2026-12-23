# 24 more rules (23 December 2026)

Rules fixed before any result was computed. The results are in [results.json](results.json). Run `node research/run.js` to repeat the test.

**Result: none wins.** The definition of a win is at the end of this file: at most a 5% chance of luck from 1963 AND from 1994.

- **`T10L` came closest.** From 1994 it passes: a 3% chance, or 2% with cheap index-fund trading. Counting the site's 30 mixes as tries too, that is 5% and 3%.
  From 1963 it fails (21% and 17%). With a loan at bills + 3% it also fails from 1994 (15% and 10%).
- **`THIRDS` had the best lead at equal risk**, but at 65% that could easily be luck. From 1932 to 1963 it earned 4.3 points a year less than the market,
  and its worst drop was 43% against 49%.
- **A separate calculation** gave the same verdicts. It found the four rules with bonds up to 0.09 points a year too generous here. In simulated histories without
  any edge, the test since 1994 named a false winner about 4% to 8% of the time. Those two checks are not in this repository.
- The 10-month exit was not new to us: 15 of the site's 30 mixes already used it.

Honest limit: these rules are written before THIS test was run, but the person writing them knows the published
literature, which used much of the same history. So "pre-specified" does not mean "blind".

## Common definitions
- Months: July 1963 to October 2026. Decide at the close of month t-1 with data up to then, earn month t.
- market, bills: Kenneth French monthly file. Daily market: Kenneth French daily file (excess returns).
- vol21 / vol126: annualised root-mean-square of the last 21 / 126 daily excess returns up to the month's last trading day (x sqrt 252).
- "15% target": exposure = 15% / vol, capped at 1 (no loan) or 1.5 (loan). 15% is a fixed round number near the market's long-run volatility.
- Loan cost: bills + 1% a year on the borrowed part. Idle money earns bills.
- Trend10: market total-return index at month end above the average of its last ten month-ends (same code as the site).
- Trend12: market's last 12 month-ends' return above the bills' return over the same 12 months.
- Trading band: exposure drifts with returns; trade back to the wanted exposure only if it is more than 10 points away
  (a move to or from zero is always made).
- Trading cost: cost rate x value traded, for stocks and for bonds. Rates per trade: 1% to April 1975, 0.6% to Dec 1990, 0.25% after.
  Second plan ("fund"): the same, but 0.05% from January 2000 for rules that hold only the market or bonds.
  Stock ideas also pay the site's own monthly turnover cost, times exposure.
- Bond: 10-year US Treasury built from FRED DGS10 (Fed H.15, "Public Domain: Citation Requested"). Month-end yield y0, next month-end y1.
  Buy a 10-year par bond with coupon y0; a month later price it at y1 with 9 years 11 months left (semi-annual compounding);
  return = y0/12 + price - 1. Daily version for volatility: the same formula with 1/252 of a year.
- Benchmark: hold the market, no costs, no tax.

## The 24 rules
Volatility targeting of the market
1.  VT21      15%/vol21, max 1. Reason: volatility persists, returns do not follow it one for one (Moreira & Muir 2017).
2.  VT126     15%/vol126, max 1. Reason: same with a slower signal and fewer trades.
3.  VT21L     15%/vol21, max 1.5.
4.  VT126L    15%/vol126, max 1.5.
5.  VARL      (15%/vol21)^2, max 1.5. Reason: the variance form of Moreira & Muir.
Trend exits
6.  T10       market if Trend10, else bills (Faber 2007).
7.  T12       market if Trend12, else bills (Moskowitz, Ooi & Pedersen 2012; Antonacci).
8.  T10L      1.5x market if Trend10, else 1x market. Reason: never leave, borrow only when the trend is up.
Both
9.  T10+VT21     rule 1 if Trend10, else bills.
10. T10+VT21L    rule 3 if Trend10, else bills.
11. T12+VT126L   rule 4 if Trend12, else bills.
Blends of holding and trend
12. HALF      half held, half T10.
13. THIRDS    a third held, a third T10, a third T12.
Four stock ideas (equal mix of rising, cheap, profitable, calm; the market's volatility is the signal)
14. FOUR+VT126     rule 2's exposure.
15. FOUR+VT126L    rule 4's exposure.
16. FOUR+T10+VT21L rule 10's exposure.
17. CALM1.5        the calm idea at a constant 1.5x. Reason: low-risk stocks are said to be underpriced because many cannot borrow (Black 1972; Frazzini & Pedersen 2014).
Plain-rule regimes, after an online post about an AI "regime desk". Stormy: vol21 above the 80th percentile of its last 120 month-end values. Otherwise calm+rising if the
market's daily index is above its 200-day average; otherwise choppy.
18. REG        calm+rising 100%, choppy 50%, stormy 0%.
19. REGL       calm+rising 150%, choppy 100%, stormy 50%.
20. REGSLEEVE  calm+rising: the rising idea; choppy: the calm idea; stormy: bills. Reason: closest to the post's idea of a different strategy per regime.
Stocks and bonds
21. 60/40        60% market, 40% bond.
22. 90/60        the same at 1.5x. Reason: Asness 1996, "Why not 100% equities".
23. PARITY1.5    weights by 1/vol126 of each, total 150%.
24. 90/60T       90% market if Trend10 and 60% bond if the bond index is above its own ten-month average; the rest in bills.

## Measures
Yearly compound return, volatility, Sharpe, worst drop (month-end), lead in yearly return, difference in Sharpe,
lead at equal volatility = difference in Sharpe x the market's volatility (assumes free scaling at the bill rate, so it is generous).
Windows: 1963-07, 1994-01 and 2010-01 to 2026-10.

## Luck test (family = all 24 rules)
- Return lead: the site's own luckTest (monthly log leads, circular 12-month blocks, 10,000 rounds, scaled, one-sided).
- Equal volatility: same blocks; the Sharpe difference is recomputed in every round (volatilities re-estimated), centred, scaled; best of 24.
- Reported too: the family widened to 24 + the site's 30 earlier mixes, because those were tries as well.

## What counts as a win, fixed now
"Won" = positive with family-wise chance <= 5% over 1963-now AND 1994-now. "Unproven" = only over 1963-now. Otherwise "could be luck" or "behind".
Applied separately to the return lead and to the equal-volatility lead.

## Fixed secondary checks
- Rules 1-13, 18, 19 on July 1932 to June 1963 (1% cost per trade): older data, needs only the market. (Starts 1932 so that REG's volatility history has at least 5 years.)
- Power: true edge found 80% of the time, from the test's own spread and critical value, checked by simulation. False-alarm rate by simulation.
- Any parameter variation done after seeing results is labelled "after the fact".
