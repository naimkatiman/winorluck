// node research/run.js: tests every rule in rules.md. Writes all figures to research/results.json
// and the few that the website shows to data/rules.json.
import { writeFileSync } from 'node:fs'
import { load, runAll, plans, marketOnly, oldOk, rules, simulate, siteMixes, inMarket } from './engine.js'
import { perYear, worstDrop, lead, luckTest } from '../lib/stats.js'
import { sharpe, sharpeTest, criticalOf } from './luck.js'
const d = await load(), { data, long, sig } = d
const sd = x => { const m = x.reduce((a, b) => a + b, 0) / x.length; return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1) * 12) }
const R = (x, k = 2) => Number(x.toFixed(k)) + 0, pct = x => R(100 * x)
const excess = (r, c) => r.map((x, i) => x - c[i])
function measure(list, market, cash, extra = []) {
  const mk = excess(market, cash), sm = sharpe(mk), vm = sd(market)
  const leads = list.map(s => lead(s.r, market)), lt = luckTest(leads), xs = list.map(s => excess(s.r, cash)), st = sharpeTest(xs, mk)
  const wide = extra.length ? { a: luckTest([...leads, ...extra.map(s => lead(s.r, market))]), b: sharpeTest([...xs, ...extra.map(s => excess(s.r, cash))], mk) } : null
  const crit = criticalOf(leads)
  return {
    market: { perYear: pct(perYear(market)), volatility: pct(vm), sharpe: R(sm, 3), worstDrop: pct(worstDrop(market)) },
    critical: { returnLead: R(crit), equalVol: R(st.critical) },
    rules: list.map((s, k) => ({
      id: s.id, perYear: pct(perYear(s.r)), volatility: pct(sd(s.r)), sharpe: R(sharpe(xs[k]), 3), worstDrop: pct(worstDrop(s.r)),
      lead: pct(perYear(s.r) - perYear(market)), sharpeDiff: R(st.rules[k].diff, 3), equalVolLead: pct(st.rules[k].diff * vm),
      chanceReturn: R(lt[k].chance, 4), aloneReturn: R(lt[k].alone, 4), chanceEqualVol: R(st.rules[k].chance, 4), aloneEqualVol: R(st.rules[k].alone, 4),
      ...(wide && { chanceReturn54: R(wide.a[k].chance, 4), chanceEqualVol54: R(wide.b.rules[k].chance, 4) }),
      found80: { returnLeadPerYear: pct((crit + 0.8416) * lt[k].spread), equalVolLeadPerYear: pct((st.critical + 0.8416) * st.rules[k].spread * vm), sharpeDiff: R((st.critical + 0.8416) * st.rules[k].spread, 3) }
    }))
  }
}
const out = { made: '2026-12-23', through: data.months.at(-1), plans: {} }
const mixes30 = siteMixes(data)
for (const [name, plan] of Object.entries(plans)) {
  const all = runAll(d, plan), box = out.plans[name] = { windows: {}, activity: all.map(s => ({ id: s.id, averageExposure: R(s.exposure), tradedPerYear: R(s.traded) })) }
  for (const from of [196307, 199401, 201001]) {
    const i = data.months.indexOf(from), cut = l => l.map(s => ({ id: s.id, r: s.r.slice(i) }))
    box.windows[from] = { months: data.months.length - i, ...measure(cut(all), data.market.slice(i), data.cash.slice(i), cut(mixes30)) }
  }
  const [w, l] = [box.windows[196307].rules, box.windows[199401].rules]
  const say = (v, c, v2, c2) => v <= 0 ? 'behind' : c > 0.05 ? 'could be luck' : v2 > 0 && c2 <= 0.05 ? 'WON' : 'unproven'
  box.verdicts = w.map((r, k) => ({ id: r.id, returnLead: say(r.lead, r.chanceReturn, l[k].lead, l[k].chanceReturn), equalVol: say(r.equalVolLead, r.chanceEqualVol, l[k].equalVolLead, l[k].chanceEqualVol) }))
}
// Older history: July 1932 to June 1963.
{ const a = long.months.indexOf(193207), b = long.months.indexOf(196306) + 1, ms = long.months.slice(a, b), mk = long.market.slice(a, b), c = long.cash.slice(a, b)
  const list = rules.filter(oldOk).map(r => ({ id: r.id, ...simulate(r, ms, c, (k, i) => mk[i], sig, plans.real) }))
  out.older = { from: 193207, to: 196306, months: ms.length, ...measure(list, mk, c) } }
writeFileSync(new URL('./results.json', import.meta.url), JSON.stringify(out, null, 1))
{ const w = out.plans.real.windows[196307]
  writeFileSync(new URL('../data/rules.json', import.meta.url), JSON.stringify({ from: 196307, through: out.through, market: { perYear: w.market.perYear, drop: w.market.worstDrop },
    rules: w.rules.map(r => ({ id: r.id, perYear: r.perYear, lead: r.lead, drop: r.worstDrop, chance: r.chanceReturn, equalLead: r.equalVolLead, equalChance: r.chanceEqualVol, lead2010: out.plans.real.windows[201001].rules.find(x => x.id === r.id).lead })) }).replaceAll('{"id"', '\n{"id"') + '\n') }
{ const names = {"VT21": "Less stock when last month was wild", "VT126": "Less stock when the last six months were wild", "VT21L": "Less stock when last month was wild, a loan when quiet", "VT126L": "Less stock when the last six months were wild, a loan when quiet", "VARL": "Much less stock when last month was wild, a loan when quiet", "T10": "All in cash below the 10-month average", "T12": "All in cash when cash beat stocks over 12 months", "T10L": "A 50% loan above the 10-month average", "T10+VT21": "10-month exit and less stock when wild", "T10+VT21L": "10-month exit, less stock when wild, a loan when quiet", "T12+VT126L": "12-month exit, less stock when wild, with a loan", "HALF": "Half held, half on the 10-month exit", "THIRDS": "A third held, a third on each exit", "FOUR+VT126": "The four stock ideas, less when wild", "FOUR+VT126L": "The four stock ideas, less when wild, a loan when quiet", "FOUR+T10+VT21L": "The four ideas, exit, less when wild, with a loan", "CALM1.5": "Calm stocks with a 50% loan", "REG": "100%, 50% or 0% by market mood", "REGL": "150%, 100% or 50% by market mood", "REGSLEEVE": "Rising stocks, calm stocks or cash by market mood", "60/40": "60% stocks, 40% bonds", "90/60": "60% stocks, 40% bonds, with a 50% loan", "PARITY1.5": "Stocks and bonds at equal risk, with a loan", "90/60T": "Stocks and bonds, each with a trend exit"}
  const box = out.plans.real, w = box.windows[196307], late = box.windows[201001].rules, f = x => x.toFixed(1).replace('-', '−'), chance = x => x > 0.995 ? 'over 99%' : `${Math.round(x * 100)}%`
  const lines = [...w.rules.keys()].sort((a, b) => w.rules[b].lead - w.rules[a].lead).map(k => { const r = w.rules[k]; return `| \`${r.id}\` | ${names[r.id]} | ${f(r.perYear)}% | ${f(r.worstDrop)}% | ${chance(r.chanceReturn)} | ${f(r.equalVolLead)} | ${chance(r.chanceEqualVol)} | ${f(late[k].lead)} |` })
  writeFileSync(new URL('./README.md', import.meta.url), `# 24 more rules, and how they did

July 1963 to October 2026, after the trading costs of the time. **None passes the luck test.**

| Rule | What it does | Return a year | Worst drop | Chance of luck | Lead at equal risk | Chance of luck at equal risk | Lead since 2010 |
|---|---|---:|---:|---:|---:|---:|---:|
| | Own the whole market | ${f(w.market.perYear)}% | ${f(w.market.worstDrop)}% | | | | |
${lines.join('\n')}

Leads are in percentage points a year. The chance of luck is how often the best of 24 rules without any edge would look at least this good. A rule passes at 5% or less.
Drops are between month-ends.

- [rules.md](rules.md): the exact rules, how they were tested, and the limits.
- [results.json](results.json): every figure, also since 1994, since 2010, and from 1932 to 1963.
- Repeat the test: \`node research/run.js\`. This page is written by that script.
`) }
const show = (t, w) => { console.log('\n' + t, JSON.stringify(w.market), 'crit', JSON.stringify(w.critical)); console.log('id              ret   vol   SR    drop   lead  dSR    M2   pRet  pEq  | alone r/e | wide54 r/e | found80 ret/eq')
  for (const r of w.rules) console.log(r.id.padEnd(15), [r.perYear, r.volatility, r.sharpe, r.worstDrop, r.lead, r.sharpeDiff, r.equalVolLead, r.chanceReturn.toFixed(3), r.chanceEqualVol.toFixed(3), '|', r.aloneReturn.toFixed(3), r.aloneEqualVol.toFixed(3), '|', r.chanceReturn54?.toFixed(3), r.chanceEqualVol54?.toFixed(3), '|', r.found80.returnLeadPerYear, r.found80.equalVolLeadPerYear].join(' ')) }
for (const p of ['real', 'fund']) { for (const [k, w] of Object.entries(out.plans[p].windows)) show(p + ' ' + k, w); console.log(out.plans[p].verdicts.filter(v => /WON|unproven/.test(v.returnLead + v.equalVol))) }
show('OLDER', out.older); console.log(out.plans.real.activity.map(a => `${a.id} ${a.averageExposure} ${a.tradedPerYear}`).join('; '))
