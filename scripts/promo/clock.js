// Stepped clock for filming the homepage scene. Runs in the page before any
// of its own scripts (Playwright addInitScript).
//
// performance.now, Date.now and requestAnimationFrame stop following the wall
// clock. Time moves only when the film script calls __xbCapture.step(ms), and
// each step runs the queued animation frames once at the new time. A frame
// that takes two seconds to draw is still drawn at exactly its moment.
// Math.random is seeded, so every take of the film is the same.
(seed) => {
  let now = 0;
  const dateBase = Date.UTC(2026, 0, 1);
  performance.now = () => now;
  Date.now = () => dateBase + Math.floor(now);

  let queue = [];
  let nextId = 1;
  window.requestAnimationFrame = (cb) => {
    const id = nextId++;
    queue.push([id, cb]);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    queue = queue.filter((q) => q[0] !== id);
  };

  // mulberry32
  let s = seed >>> 0;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const host = (window.__xbCapture = window.__xbCapture || {});
  host.skipDraw = false;
  host.strikes = [];
  host.bursts = [];
  host.now = () => now;
  /** Move time on by ms and run one animation frame. */
  host.step = (ms) => {
    now += ms;
    const due = queue;
    queue = [];
    for (const [, cb] of due) {
      try {
        cb(now);
      } catch (e) {
        console.error(e);
      }
    }
    return due.length;
  };
};
