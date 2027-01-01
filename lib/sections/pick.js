// The visitor's own pick, under the two that are locked in the vault. Hidden until its script runs: without one nothing could be kept.
export const html = () => `<section id="pick" hidden><div class="p-card">
<div class="p-say"><h2>Lock your own pick</h2><p>Think a mix will win from here? Lock it before anyone knows. Every month you can see how it did against the market and our two.</p></div>
<div class="p-body"><div id="pick-shared" hidden></div><div id="pick-mine" tabindex="-1" aria-live="polite"></div>
<div class="p-do p-kept" hidden><button type="button" data-do="copy">Copy link</button><button type="button" data-do="remind">Remind me every month</button><button type="button" class="plain" data-do="remove">Remove</button></div>
<div class="p-do"><p>In the machine now: <b id="pick-now"></b></p><button type="button" class="main" data-do="lock">Lock it today</button><a href="#try">Choose another mix</a></div>
<p class="p-note" role="status"></p>
<p class="p-small">Your pick stays in this browser and in its link. Anyone can edit the date in a link, so this is a personal record and not proof.</p></div></div></section>`
