# Can Gemini beat doing nothing?

A public contest with paper money. These rules are fixed before the first decision.

## Players

| Player | What it does |
|---|---|
| Hold | Always 100% in the whole US stock market |
| Plain rule | 100% when the market is above the average of its last 10 month-ends. Otherwise 50%, with 50% in Treasury bills |
| Gemini 4 Hydrogen | Sees the same market data as the plain rule, as a few rounded figures. Answers FULL (100%) or HALF (50%) |

## Rules

1. Gemini decides once a month, from the 20th to the 25th, for the next month. The contest starts with its first complete answer.
2. It is asked three times, and the majority counts. Every answer is saved the day it comes. If one is missing, only that one is asked for again on the next day, with the same figures.
3. Without three answers by the 25th, Gemini keeps its last position and the month still counts. After three such months in a row the contest closes. The plain rule goes on as usual. If our job did not run at all, its choice is worked out later from the data up to two full months before.
4. Both active players pay 0.25% of the value they move. Hold pays nothing. All start fully invested.
5. The data is late: it usually misses the last two months before the month being decided. Both active players get the same late data.
6. A score is the player's return minus the market's return in that month, in percentage points with one decimal. Once written, it is never changed.
7. The figures, question, model, settings, plain rule, costs, dates, scoring and test have a fingerprint in [`data/contest.json`](data/contest.json). The job stops if they change. A change, or another model, needs a new record that starts at zero.

8. The website shows a choice only after its month is scored. Open choices are in `data/contest.json`, with their date, as proof that they came first. They are not advice.

## The one test

After 60 scored months we compare Gemini with a fixed mix that holds the same average share of stocks. Holding less stock loses less in a fall, and that alone is not skill.
We then move Gemini's own list of choices to every other starting month. It passes if its lead is above zero and 5% or fewer of all these lists, its own included, do as well.
This judges timing only. Gemini can pass and still earn less than Hold, so we also show how much more or less it earned. About 1 in 20 players without any skill would pass.
Until then the only status is "too early to tell".

## What it can't show

- Even 60 months is short. To prove a true edge of 2 points a year would take decades.
- Gemini gets no news. This does not test every way of trading with AI.
- Gemini can answer differently to the same question. Its sentence may not explain how it really decided.
- Its knowledge ends around March 2026, so we never score it on earlier years.
