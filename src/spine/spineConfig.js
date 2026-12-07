// Spine animations for symbol wins (public/assets/spines, Spine 4.3).
// Every symbol spine has one animation per symbol size: box1 .. box6, the same
// sizes as the art (box1 = 2 rows on the reel, box6 = 7 rows).
//
//   dir / file  folder and file name (without extension) under assets/spines
//   win(n)      the win animation for size n (the files don't all use the same names)
//   cover       "all":  the spine draws its own card, so the symbol's card and art hide
//               "art":  only the art hides; the blue card frame stays behind the spine
//               "none": the symbol stays as it is and the spine plays on top (the art
//                       has its own coloured card, and these spines don't)
//   scale       extra scale, if a spine is drawn bigger or smaller than the art
//   hideAdditive  hides the spine's additive-blend layers (light rays "Glow",
//               sparkles, the red "shadow" glow). On the elephants they add up
//               to plain white over the light cards for most of the animation.

export const SPINES = {
  elephantBig: { dir: "elephant big", file: "elephant big", win: (n) => `box${n}_win`, cover: "art", hideAdditive: true },
  elephantKid1: { dir: "elephant kid1", file: "elephant kid1", win: (n) => `box${n}`, cover: "art", hideAdditive: true },
  elephantKid2: { dir: "elephant kid2", file: "elephant kid2", win: (n) => `box${n}_win${n}`, cover: "art", hideAdditive: true },
  bell: { dir: "bell", file: "bell", win: (n) => `box${n}_win`, cover: "art" },
  flower: { dir: "flower", file: "flower", win: (n) => `box${n}_win`, cover: "art" },
  peanut: { dir: "Peanut Pods", file: "Peanut Pods", win: (n) => `box${n}_win`, cover: "art" },
  leaf: { dir: "leaf", file: "leaf", win: (n) => `box${n}_ win`, cover: "art" },   // sic: "box1_ win"
  A: { dir: "A", file: "A", win: (n) => `box${n}_win`, cover: "art" },
  K: { dir: "K", file: "K", win: (n) => `box${n}_win`, cover: "art" },
  Q: { dir: "Q", file: "q", win: (n) => `box${n}_win`, cover: "art" },
  J: { dir: "J", file: "j", win: (n) => `box${n}_win`, cover: "art" },
  ten: { dir: "10", file: "10", win: (n) => `box${n}_win`, cover: "art" },
  // not symbols:
  // the full-screen transition into / out of free spins (game.js)
  featureIntro: { dir: "feature_animation", file: "Screen_Change_Animation" },
  // big wins (ui/bigWin.js): nice_ / mega_ / superb_ / sensational_ Start, Loop, End
  bigWin: { dir: "Winnings_spine", file: "Elephant-kingom_Win" },
  // the jackpot title: one animation, "jackpot" (1 s)
  jackpot: { dir: "Winnings_spine", file: "jackpot" },
  // scatter anticipation: the light pillar over a reel ("level_up", 3 s)
  levelUp: { dir: "Level_Up_spine", file: "Level_Up_spine" },
  // coins bursting around a big win ("all_animations", 2 s)
  coin: { dir: "coin", file: "Coin" },
};

// featureIntro animations, by orientation: "in" = into free spins, "out" = back
export const FEATURE_TRANSITION = {
  landscape: { in: "Desktop", out: "Desktop2" },
  portrait: { in: "Port", out: "Port2" },
  overlayAlpha: 0.55,   // the black layer behind it: the game still shows through (1 = solid black)
};

// symbol art (reelConfig SYMBOLS[id].art) -> spine. Matched by the character:
// Elephant_2 is the kid spraying water (spine "elephant kid2"), Elephant_3 the
// kid with the flower (spine "elephant kid1"). Their spine cards are the other
// colour than the art's cards (pink / purple swapped).
export const ART_SPINE = {
  Elephant_1: "elephantBig",
  Elephant_2: "elephantKid2",
  Elephant_3: "elephantKid1",
  Bell_1: "bell",
  "Lotus wild_1": "flower",
  Penuts_1: "peanut",
  Plant_1: "leaf",
  "symbol-A1": "A",
  "symbol-K1": "K",
  "symbol-Q1": "Q",
  "symbol-J1": "J",
  "symbol-10": "ten",
};

// Where each spine sits on its symbol, per size (box1..box6): offset x / y and
// scale s, so the animation lines up with the still symbol. The spines' box
// animations each place the card somewhere different, so these were measured:
//   elephants: their card layer ("Elephant_1 Frame N") matched to the card frame
//   letters:   the letter matched to the still letter (fits inside it)
//   bell / lotus / peanut / leaf: the object centred on the card, scale 1
export const SPINE_FIT = {
  elephantBig: { 1: { x: 13.2, y: 39.8, s: 1.014 }, 2: { x: 14.3, y: -19.5, s: 1.022 }, 3: { x: 12.3, y: -49.9, s: 1.023 }, 4: { x: 12.8, y: -65.9, s: 1.021 }, 5: { x: 12.8, y: -79.8, s: 1.008 }, 6: { x: 13, y: -88.2, s: 1.041 } },
  elephantKid2: { 1: { x: 14.3, y: 40.6, s: 1.023 }, 2: { x: 14.3, y: -19.4, s: 1.031 }, 3: { x: 16.7, y: -45.9, s: 1.017 }, 4: { x: 13.8, y: -64.2, s: 1.021 }, 5: { x: 14.3, y: -73.7, s: 1.017 }, 6: { x: 14.8, y: -83.7, s: 1.031 } },
  elephantKid1: { 1: { x: 14.2, y: 41.4, s: 1.023 }, 2: { x: 14.2, y: -18.1, s: 1.022 }, 3: { x: 15.3, y: -49.6, s: 1.023 }, 4: { x: 13.6, y: -64.6, s: 1.014 }, 5: { x: 14.6, y: -76.8, s: 1.017 }, 6: { x: 15, y: -89.5, s: 1.041 } },
  bell: { 1: { x: 3.2, y: 0.9, s: 1 }, 2: { x: 3.3, y: 0.5, s: 1 }, 3: { x: 3.3, y: 1.1, s: 1 }, 4: { x: 2.7, y: 0.9, s: 1 }, 5: { x: 3.3, y: 0.7, s: 1 }, 6: { x: 2.8, y: 0.3, s: 1 } },
  flower: { 1: { x: 3.3, y: -1.9, s: 1 }, 2: { x: 3.3, y: -1.9, s: 1 }, 3: { x: 3.1, y: -1.9, s: 1 }, 4: { x: 2.5, y: -1, s: 1 }, 5: { x: 2, y: -1.2, s: 1 }, 6: { x: 1.9, y: 2.8, s: 1 } },
  peanut: { 1: { x: -0.3, y: -3.3, s: 1 }, 2: { x: -0.3, y: -3.3, s: 1 }, 3: { x: 0.2, y: -2.6, s: 1 }, 4: { x: 0.1, y: -2.2, s: 1 }, 5: { x: 0, y: -1.9, s: 1 }, 6: { x: 0.1, y: -1.3, s: 1 } },
  leaf: { 1: { x: -5.5, y: 2.4, s: 1 }, 2: { x: -5.3, y: 2.2, s: 1 }, 3: { x: -5.5, y: 2.4, s: 1 }, 4: { x: -4.9, y: 2.4, s: 1 }, 5: { x: -4, y: 1.7, s: 1 }, 6: { x: -3.5, y: 1.3, s: 1 } },
  A: { 1: { x: -0.3, y: 6.8, s: 1.015 }, 2: { x: -0.2, y: 5.9, s: 0.871 }, 3: { x: 0.5, y: 5.1, s: 1.06 }, 4: { x: 0.3, y: -1, s: 1.009 }, 5: { x: 0, y: 3.8, s: 1.011 }, 6: { x: 0.7, y: 2.1, s: 0.973 } },
  K: { 1: { x: -11.2, y: 0.8, s: 1.34 }, 2: { x: -9.9, y: 1.2, s: 1.13 }, 3: { x: -9.1, y: -1.6, s: 1.176 }, 4: { x: -6.4, y: -1.3, s: 1.129 }, 5: { x: -5.6, y: -1.6, s: 1.037 }, 6: { x: -4, y: -1.9, s: 1.077 } },
  Q: { 1: { x: -4, y: -3.7, s: 0.995 }, 2: { x: -3.4, y: -3.6, s: 0.86 }, 3: { x: -2.9, y: -2.8, s: 0.986 }, 4: { x: -3.2, y: -0.9, s: 1.046 }, 5: { x: -1.4, y: -1.5, s: 0.978 }, 6: { x: -1.3, y: -1.2, s: 1 } },
  J: { 1: { x: 6.7, y: -3, s: 1.34 }, 2: { x: 6.2, y: -2.1, s: 1.153 }, 3: { x: -0.1, y: -2.9, s: 1.211 }, 4: { x: -1.9, y: -1.5, s: 1.12 }, 5: { x: -5, y: -1.2, s: 1.061 }, 6: { x: -7.1, y: -0.9, s: 1.015 } },
  ten: { 1: { x: -0.3, y: -1.3, s: 1.305 }, 2: { x: -0.3, y: -0.7, s: 1.176 }, 3: { x: -0.3, y: -0.3, s: 1.161 }, 4: { x: 0.3, y: -0.3, s: 1.127 }, 5: { x: 1, y: 0.1, s: 1.029 }, 6: { x: 0.2, y: -0.3, s: 1.127 } },
};

export const spinePath = (key, ext) => {
  const { dir, file } = SPINES[key];
  return `/assets/spines/${dir}/${file}.${ext}`;
};
