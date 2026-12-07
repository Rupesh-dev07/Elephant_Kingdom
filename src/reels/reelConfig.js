export const REEL_COUNT = 6;
export const MIN_ROWS = 2;
export const MAX_ROWS = 7;
export const ROW_TO_SIZE = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6 };

export const MAIN_WINDOW = {
    left: -713,
    top: -270,
    width: 243,
    pitch: 236.5,
    height: 706,
    centers: [-592, -355, -119, 118, 355, 592],       // measured, whole pixels
    openWidth: [229, 230, 229, 231, 229, 231],        // measured, for the mask/debug
};
export const TOP_WINDOW = {
    left: -473,
    top: -476,
    width: 232,
    pitch: 238,
    height: 178,
    bgWidth: 236,
    cells: 4,
    size: 3,
    firstCenter: -356.5,
};

// reel spin speed in px per millisecond, indexed by store speed: NORMAL 0, TURBO 1, HYPER 2
// (tuned live with debug/speedPanel.js)
export const SPIN_SPEEDS = [3.5, 6.5, 10];   // turbo / hyper made faster

// main reel landing (reel.js dropIn)
export const REEL_LAND = {
    bounce: 0.14,
    bounceMax: 30,
    settleMs: 170,

    tumble: {
        fallMsPerSqrtPx: 16,
        rowDelayMs: 25,
        hop: 8,
        hopMs: 70,
    },

    hyper: {
        outMs: 220,
        inMs: 260,
        rowDelayMs: 22,
    },
};

export const ANTICIPATION = {
    scatter: "SC",
    minScatters: 3,
    holdMs: [1400, 700, 400],
    pillar: { height: 690, bottomGap: 30, x: -10 },
};

// pauses in a winning round (ms)
export const WIN_TIMING = {
    showWin: 1500,
    popOut: 250,
    afterTumble: 150,
};



export const SYMBOLS = {
    A: { art: "Elephant_1", frame: "Back Blue Frame", kind: "high" },
    B: { art: "Elephant_2", frame: "Back Blue Frame", kind: "high" },
    C: { art: "Elephant_3", frame: "Back Blue Frame", kind: "high" },
    D: { art: "Penuts_1", frame: "Back Blue Frame", kind: "high" },
    E: { art: "Plant_1", frame: "Back Blue Frame", kind: "high" },
    F: { art: "symbol-A1", frame: "Back Blue Frame", kind: "low" },
    G: { art: "symbol-K1", frame: "Back Blue Frame", kind: "low" },
    H: { art: "symbol-Q1", frame: "Back Blue Frame", kind: "low" },
    I: { art: "symbol-J1", frame: "Back Blue Frame", kind: "low" },
    J: { art: "symbol-10", frame: "Back Blue Frame", kind: "low" },
    SC: { art: "Bell_1", frame: "Back Blue Frame", kind: "low" },
    WD: { art: "Lotus wild_1", frame: "Back Blue Frame", kind: "low" },
};

export const ART_FIT = {
    "Elephant_2b": { y: -13.5 },
    "Elephant_2c": { y: -8.5 },
    "Elephant_2d": { y: -6.5 },
    "Elephant_2e": { y: -6.5 },
};