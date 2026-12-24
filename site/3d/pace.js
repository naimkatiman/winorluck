/** Watches the time between pictures. Steps down soon when it gets slow and up again when there has been time to spare. */
export function pace(start, last, change) {
  let at = start, list = [], sum = 0, long = 0, calm = 0, hold = 0, wait = 5, fixed = false, beat = 16.7
  return {
    get at() { return at },
    /** Loading and scene changes are not the device's fault. */
    rest(n = 40) { hold = Math.max(hold, n); list.length = 0; sum = long = 0 },
    hold(n) { fixed = true; if (n !== at) { at = n; change(n) } },
    tick(ms) {
      if (fixed) return
      // The pause is meant in time: 40 pictures take a second on a fast device, but half a minute on a very slow one.
      if (hold > 0) { hold -= Math.max(1, ms / 40); return }
      // One long picture is a hiccup. Four in a row are a device that cannot keep up: straight to the plainest picture.
      if (ms > 250) { if (++long >= 4 && at < last) { at = last; long = 0; list.length = 0; sum = 0; calm = 0; wait = 240; change(at); hold = 50 } return }
      long = 0; list.push(ms); sum += ms; if (list.length < 45 && !(sum > 2500 && list.length > 9)) return
      list.sort((a, b) => a - b); const middle = list[list.length >> 1], slow = list[Math.floor(list.length * 0.85)]; list.length = 0; sum = 0
      if (middle < beat * 0.8) beat = Math.max(16.7, middle)
      if (middle > beat * 1.26 || slow > beat * 2.04 && middle > beat * 1.08) {
        // Even the plainest picture comes at the same slow, steady beat: then the browser is saving power, and the picture is not to blame.
        if (at === last && middle < 36 && slow < middle * 1.06) { beat = middle; at = start; calm = 0; change(at); hold = 50; return }
        calm = 0; if (at < last) { at += middle > 40 && at < last - 1 ? 2 : 1; wait = Math.min(240, wait * 2); change(at); hold = 50 }
      } else if (middle < beat * 1.055 && slow < beat * 1.14 && at > (beat > 20 ? start : 0)) { if (++calm >= wait) { calm = 0; at--; change(at); hold = 50 } } else calm = 0
    }
  }
}
