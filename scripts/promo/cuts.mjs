// The films made from the homepage scene. Times are scene seconds from the
// moment the scene goes live.
//
// The scene (src/lib/hourglass-scene.ts): an empty glass on the lines of a
// blackletter X between two tubes, a sun at the waist. Light sweeps round the
// tubes once every 2π / 0.3 = 20.94 s and the sun breathes once every
// 2π / 0.9 = 6.98 s, so the whole picture repeats every 20.94 s. A burst runs
// 2.7 s: a white flash with four spikes, then a shell of light past the edges.

/** One full turn of the light: the scene repeats after this many seconds. */
export const TURN = (2 * Math.PI) / 0.3;

export const CUTS = {
  // 15 s: the calm glass, the sun bursts, the light settles, a second burst,
  // then the film fades to black.
  promo: {
    kind: 'film',
    length: 15,
    bursts: [1.4, 8.4],
    fadeOut: 1.5,
  },
  // A seamless loop of one full turn of the light, with two bursts. It starts
  // on a burst and ends on the instant the next turn's first burst begins;
  // the first 0.6 s blends under that burst's flash, so the cut cannot be seen.
  loop: {
    kind: 'loop',
    start: 3,
    length: TURN,
    bursts: [0, TURN / 2],
    fade: 0.6,
  },
};

export const FORMATS = {
  // Instagram and Facebook Reels, Stories, TikTok, YouTube Shorts.
  reels: { w: 1080, h: 1920 },
  // Instagram and Facebook feed, 4:5.
  feed: { w: 1080, h: 1350 },
  // YouTube, Facebook in-feed landscape, X, LinkedIn.
  wide: { w: 1920, h: 1080 },
};
