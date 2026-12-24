// "So what is the best way to win?" Four rides: the height is the return a year, the fall is the worst drop.
// Complete without 3D or JavaScript: a flat drawing of the towers, the table and the notes.
import more from '../../data/rules.json' with { type: 'json' }

const at = id => id ? more.rules.find(x => x.id === id) : more.market, less = Math.round(-at('THIRDS').lead2010)
// id, name, what it means, what is said after the drop, icon
const ways = [
  ['', 'Own the whole market', 'One broad, cheap index fund, no borrowing. The hard one to beat', 'Even the one to beat once lost half.', '<circle cx="12" cy="10.5" r="6.5"/><path d="M6 8.5c3 1.6 9 1.6 12 0M12 4c-3.4 4-3.4 9 0 13M12 4c3.4 4 3.4 9 0 13M12 17v4M8 21h8"/>'],
  ['THIRDS', 'Move partly to cash in downtrends', 'Smaller drops, but it earned less', `A smaller drop, but it earned less: about ${less} points a year less since 2010.`, '<path d="M3 12a9 9 0 0 1 18 0c-1.5-1.4-3-1.4-4.5 0-1.5-1.4-3-1.4-4.5 0-1.5-1.4-3-1.4-4.5 0C6 10.6 4.5 10.6 3 12zM12 3v-1M12 11v8.5a2 2 0 0 0 4 0"/>'],
  ['T10L', 'Borrow to buy more in uptrends', 'Paid for taking more risk. At equal risk, about the same', 'Paid for taking more risk. In a fall, a lender can force you to sell.', '<circle cx="8" cy="8" r="4.5"/><circle cx="16.5" cy="7" r="4"/><path d="M8 12.5c0 3 3 4 4 8.5M16.5 11c0 4-4 5-4.5 10"/>'],
  ['REG', 'Hold less when the market gets rough', 'It earned much less', 'A smaller drop, but it earned much less.', '<path d="M5 2v20M5 4l14 3v4L5 14M10 5v8M15 6v6"/>']
]
const drop = x => `−${Math.round(-x)}%`, rate = x => `${x.toFixed(1)}%`

const short = ['Whole market', 'Part cash', 'Borrow', 'Hold less']
/** The four towers as a flat drawing: orange is what the worst drop took. */
const towers = () => {
  const k = 20, floor = 282, bar = ([id], i) => {
    const w = at(id), x = 22 + i * 92, high = w.perYear * k, gone = high * -w.drop / 100
    return `<rect x="${x}" y="${(floor - high).toFixed(1)}" width="60" height="${high.toFixed(1)}" rx="8" class="kept"/><rect x="${x}" y="${(floor - high).toFixed(1)}" width="60" height="${gone.toFixed(1)}" rx="8" class="gone"/><text x="${x + 30}" y="${(floor - high - 10).toFixed(1)}">${rate(w.perYear)}</text><text x="${x + 30}" y="${(floor - high + gone / 2 + 7).toFixed(1)}" class="fell">${drop(w.drop)}</text><text x="${x + 30}" y="${floor + 32}" class="name">${short[i]}</text>`
  }
  return `<svg viewBox="0 0 380 320" class="flat" role="img" aria-label="Four towers. The height is the return a year. The orange part is the worst drop."><rect x="4" y="${floor}" width="372" height="12" rx="6" class="foot"/>${ways.map(bar).join('')}</svg>`
}

export const html = ({ site, view }) => `<section id="best" data-station="answer">
<div class="a-view">${towers()}<div data-stage="answer"></div></div>
<div class="a-side"><h2>So what is the best way to win?</h2>
<p class="a-truth">We found no proven way to beat the market.</p>
<table><caption>July ${Math.floor(more.from / 100)} to ${view.monthName(more.through)}<span class="unit">. Each light is 1 point of return a year.</span></caption><thead><tr><th scope="col"><span class="hide">Way</span></th><th scope="col">Return a year<small>Height</small></th><th scope="col">Worst drop<small>Fall</small></th></tr></thead><tbody>
${ways.map(([id, name, note, after, icon], i) => { const w = at(id); return `<tr data-return="${w.perYear}" data-drop="${w.drop}" data-after="${after}"><th scope="row"><label><input type="radio" name="way" value="${i}"${i ? '' : ' checked'}><svg viewBox="0 0 24 24" aria-hidden="true">${icon.replace(/(\.\d)00/g, '$1')}</svg><span>${name}<small>${note}</small></span></label></th><td>${rate(w.perYear)}</td><td class="fell">${drop(w.drop)}</td></tr>` }).join('\n')}
</tbody></table>
<div class="a-go"><button type="button" class="main">Drop</button><button type="button" class="all">Drop all four</button></div>
<p class="a-said" role="status"></p>
<p class="a-more">None of the ${more.rules.length} rules we tested passes the <a href="#how">luck test</a>. <a href="${site.repo}/tree/main/research#readme">See all ${more.rules.length}</a></p>
<details><summary>What the towers leave out</summary><ul>
<li>We fixed the ${more.rules.length} rules for when to buy, sell, borrow or hold bonds before we saw the results.</li>
<li>The rules pay trading costs as they were at the time, whatever you picked above. The market has no costs.</li>
<li>Drops are between month-ends. Inside a month they were deeper.</li>
<li>The loan costs 1 point a year more than Treasury bills. At 3 points more, the lead halves. In a fall, a lender can force you to sell.</li>
<li>Borrowing was paid for taking more risk. At equal risk, it earned about the same as the market.</li>
<li>Since 2010, moving partly to cash earned about ${less} points a year less than the market.</li>
<li>In 2025, <a href="https://investmentnews.com/equities/active-managers-stumble-again-in-2025-as-large-caps-dominate/265541">79% of US funds that pick big stocks</a> did worse than the S&amp;P 500.</li></ul></details></div></section>`
