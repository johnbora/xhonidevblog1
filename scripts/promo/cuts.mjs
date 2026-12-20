// The films made from the homepage scene. Times are scene seconds from the
// moment the opening pour starts.
//
// Scene timeline (from SplashRingsPortal, measured in capture): the opening
// pour runs 2.56 s into the bead, the bead bursts and the six planets are
// born, the glass turns over in 1.8 s (some sand runs while it turns, so the
// pour clock starts at about 3.67 s), then the pour runs to about 124.3 s with
// a burst every 6.7 s. The glass waits 0.9 s, turns over again (about 125.2 s
// to 127 s), and the next pour starts.

export const CUTS = {
  // About 30 s with the fade-out: the burst and the birth of the planets at full speed, the pour
  // sped up twelve times, then the end of the pour, the turn-over and the
  // planets chiming at full speed again.
  promo: {
    kind: 'ramp',
    // Seconds of the first frame before anything moves.
    hold: 0.5,
    // [scene second, speed], eased between points.
    speed: [
      [0, 1],
      [7.2, 1],
      [9.6, 16],
      [113, 16],
      [117.5, 1],
    ],
    end: 130,
    // Chimes only where the film runs at or near real speed; sped up they
    // would run together into a buzz.
    chimesUpTo: 1.6,
  },
  // A seamless loop of two pulses mid-pour at real speed. The film ends on
  // the instant of a burst and starts on that same instant; the first second
  // is a cross-fade under the burst's nebula, so the cut cannot be seen.
  loop: {
    kind: 'loop',
    // Start on the 7th burst of the visit: the opening bang, then the burst
    // that opens pulse 6 of the first pour (mid-pour). The scene reports each
    // burst, so the loop lands on it to the frame.
    burst: 7,
    length: 6.7 * 2,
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
