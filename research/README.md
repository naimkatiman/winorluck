# 24 more rules, and how they did

July 1963 to October 2026, after the trading costs of the time. **None passes the luck test.**

| Rule | What it does | Return a year | Worst drop | Chance of luck | Lead at equal risk | Chance of luck at equal risk | Lead since 2010 |
|---|---|---:|---:|---:|---:|---:|---:|
| | Own the whole market | 10.8% | −50.3% | | | | |
| `T10L` | A 50% loan above the 10-month average | 12.3% | −53.6% | 21% | 0.1 | 88% | 2.9 |
| `REGL` | 150%, 100% or 50% by market mood | 10.5% | −39.8% | 99% | −0.7 | 99% | 2.3 |
| `90/60` | 60% stocks, 40% bonds, with a 50% loan | 10.5% | −47.4% | over 99% | −0.2 | 97% | −1.2 |
| `FOUR+VT126L` | The four stock ideas, less when wild, a loan when quiet | 10.4% | −44.2% | over 99% | −0.4 | 98% | −2.8 |
| `HALF` | Half held, half on the 10-month exit | 10.3% | −29.8% | over 99% | 0.6 | 67% | −2.6 |
| `THIRDS` | A third held, a third on each exit | 10.2% | −26.3% | over 99% | 0.8 | 65% | −3.0 |
| `VT21` | Less stock when last month was wild | 10.0% | −42.1% | over 99% | −0.1 | 95% | −2.0 |
| `VT21L` | Less stock when last month was wild, a loan when quiet | 10.0% | −47.5% | over 99% | −1.0 | over 99% | −1.2 |
| `VT126L` | Less stock when the last six months were wild, a loan when quiet | 10.0% | −50.6% | over 99% | −0.9 | over 99% | −2.5 |
| `FOUR+VT126` | The four stock ideas, less when wild | 9.9% | −38.3% | over 99% | 0.2 | 86% | −3.2 |
| `VT126` | Less stock when the last six months were wild | 9.8% | −43.1% | over 99% | −0.4 | 99% | −2.9 |
| `T12` | All in cash when cash beat stocks over 12 months | 9.8% | −24.5% | over 99% | 0.3 | 89% | −4.1 |
| `T12+VT126L` | 12-month exit, less stock when wild, with a loan | 9.5% | −32.1% | over 99% | −0.7 | 98% | −5.7 |
| `T10` | All in cash below the 10-month average | 9.4% | −25.4% | over 99% | 0.0 | 93% | −5.2 |
| `VARL` | Much less stock when last month was wild, a loan when quiet | 9.4% | −50.8% | over 99% | −1.6 | over 99% | −1.8 |
| `60/40` | 60% stocks, 40% bonds | 9.3% | −29.3% | over 99% | 0.5 | 68% | −4.3 |
| `FOUR+T10+VT21L` | The four ideas, exit, less when wild, with a loan | 9.0% | −28.9% | over 99% | −1.2 | 99% | −5.0 |
| `T10+VT21` | 10-month exit and less stock when wild | 9.0% | −24.9% | over 99% | −0.3 | 96% | −5.4 |
| `T10+VT21L` | 10-month exit, less stock when wild, a loan when quiet | 8.9% | −32.0% | over 99% | −1.4 | over 99% | −4.6 |
| `90/60T` | Stocks and bonds, each with a trend exit | 8.8% | −23.3% | over 99% | −0.7 | 98% | −5.8 |
| `CALM1.5` | Calm stocks with a 50% loan | 8.6% | −62.5% | over 99% | −2.4 | over 99% | 0.1 |
| `PARITY1.5` | Stocks and bonds at equal risk, with a loan | 8.1% | −29.5% | over 99% | −1.5 | over 99% | −7.0 |
| `REG` | 100%, 50% or 0% by market mood | 8.0% | −27.3% | over 99% | −1.6 | over 99% | −3.4 |
| `REGSLEEVE` | Rising stocks, calm stocks or cash by market mood | 6.8% | −40.3% | over 99% | −3.5 | over 99% | −5.3 |

Leads are in percentage points a year. The chance of luck is how often the best of 24 rules without any edge would look at least this good. A rule passes at 5% or less.
Drops are between month-ends.

- [rules.md](rules.md): the exact rules, how they were tested, and the limits.
- [results.json](results.json): every figure, also since 1994, since 2010, and from 1932 to 1963.
- Repeat the test: `node research/run.js`. This page is written by that script.
