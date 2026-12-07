// MOCK GAME SERVER — answers /init, /spingrid, /spintumble and /roundend in the
// browser, so the game runs without a launch link or a backend.
// Used by gameApi.js when USE_MOCK is on; every function returns exactly what
// the matching gameApi.js function returns, so nothing else in the game changes.
//
// Server grid (same as the real one):
//   grid[c] = one reel, top to bottom
//   reels 2-5 (c = 1..4) have the top reel's cell as row 0, then their 2-7 rows
//   reels 1 and 6 (c = 0, 5) have just their 2-7 rows
// A tumbling round: wins are found with the same ways rules as the game
// (reels/ways.js), the winners are removed, the rest fall, and new symbols
// drop in on top (newGridSymbols). The round tumbles until a board has no win.
// All results are invented.
import { MAX_ROWS, MIN_ROWS, REEL_COUNT, SYMBOLS } from "../reels/reelConfig.js";
import { SCATTER, WILD, evaluateWays } from "../reels/ways.js";

const DELAY_MS = 250;            // pretend network time
const MAX_TUMBLES = 8;           // a round never tumbles more than this
const START_BALANCE = 99999.99;  // currency units, like the server

// how often each symbol lands (higher = more often)
const WEIGHTS = { A: 4, B: 4, C: 4, D: 5, E: 5, F: 8, G: 8, H: 8, I: 8, J: 8, SC: 1, WD: 1 };

// pays per way, as a multiple of the bet, by how many reels in a row it covers
const PAYS = {
  high: { 3: 0.1, 4: 0.25, 5: 0.5, 6: 1.5 },
  low: { 3: 0.05, 4: 0.1, 5: 0.2, 6: 0.5 },
};

let balance = START_BALANCE;
let roundCounter = 0;
let round = null;   // the round in progress: { roundId, bet, grid, tumbleNo, roundWin }

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const cents = (value) => Math.round(value * 100) / 100;
const hasTop = (c) => c >= 1 && c <= 4;

/** a random symbol id; the wild only lands on reels 2-5 */
function randomSymbol(c) {
  const ids = Object.keys(SYMBOLS).filter((id) => id !== WILD || hasTop(c));
  const total = ids.reduce((sum, id) => sum + (WEIGHTS[id] ?? 1), 0);
  let roll = Math.random() * total;
  for (const id of ids) {
    roll -= WEIGHTS[id] ?? 1;
    if (roll < 0) return id;
  }
  return ids[ids.length - 1];
}

const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

function randomGrid() {
  return Array.from({ length: REEL_COUNT }, (_, c) => {
    const rows = randomInt(MIN_ROWS, MAX_ROWS) + (hasTop(c) ? 1 : 0);
    return Array.from({ length: rows }, () => randomSymbol(c));
  });
}

/** this board's win in currency units, and the cells that won */
function boardWin(grid, bet) {
  const { wins, cells } = evaluateWays(grid);
  const win = wins.reduce((sum, w) => {
    const kind = SYMBOLS[w.id]?.kind === "high" ? "high" : "low";
    return sum + bet * (PAYS[kind][Math.min(w.reels, 6)] ?? 0) * w.ways;
  }, 0);
  return { win: cents(win), cells };
}

/**
 * Remove the winning cells (same row counts after):
 *   - main reels: the rest fall down, new symbols drop in on top
 *   - top reel (row 0 of reels 2-5): the rest shift LEFT, new symbols come in from the RIGHT
 * newGridSymbols[c] = the new main symbols of reel c (top cell not included),
 * newTopSymbols = the new top reel symbols, left to right.
 */
function tumbleGrid(grid, cells) {
  const isWin = (c, r) => cells.some(([wc, wr]) => wc === c && wr === r);

  // top reel, left to right
  const topBefore = [1, 2, 3, 4].map((c) => grid[c][0]);
  const topKept = topBefore.filter((_, i) => !isWin(i + 1, 0));
  const newTopSymbols = Array.from({ length: topBefore.length - topKept.length }, (_, k) =>
    randomSymbol(1 + topKept.length + k));
  const topAfter = [...topKept, ...newTopSymbols];

  const newGridSymbols = [];
  const next = grid.map((col, c) => {
    const t = hasTop(c) ? 1 : 0;
    const main = col.slice(t);
    const kept = main.filter((_, r) => !isWin(c, r + t));
    const added = Array.from({ length: main.length - kept.length }, () => randomSymbol(c));
    newGridSymbols.push(added);
    return t ? [topAfter[c - 1], ...added, ...kept] : [...added, ...kept];
  });
  return { grid: next, newGridSymbols, newTopSymbols };
}

/** builds the parsed result, the same shape as gameApi.js parseSpin() */
function result(grid, { payout, tumbling, newGridSymbols = [], newTopSymbols = [] }) {
  const scatterCount = grid.flat().filter((id) => id === SCATTER).length;
  return {
    roundId: round.roundId,
    grid: grid.map((col) => col.slice()),
    payout,
    finalPayout: tumbling ? null : round.roundWin,
    balanceAfter: balance,
    roundStatus: tumbling ? "running" : "completed",
    winLines: [],
    freeGameTrigger: false,
    buyFeatureMode: false,
    freeGameStatus: false,
    freeSpinsAward: 0,
    freeSpinsTotal: 0,
    freeSpinCount: 0,
    freeSpinsLeft: 0,
    scatterCount,
    wildValues: [],
    tumblingStatus: tumbling,
    tumbleNo: round.tumbleNo,
    newGridSymbols,
    newTopSymbols,
    tumblePayout: payout,
    roundWin: round.roundWin,
    multiplier: 1,
    raw: { mock: true, grid, tumbleNo: round.tumbleNo, payout, roundWin: round.roundWin },
  };
}

/** what one board pays, added to the round and the balance */
function settle(grid) {
  const { win, cells } = boardWin(grid, round.bet);
  round.grid = grid;
  round.cells = cells;
  round.roundWin = cents(round.roundWin + win);
  balance = cents(balance + win);
  const tumbling = win > 0 && round.tumbleNo < MAX_TUMBLES;
  return { win, tumbling };
}

/** same as gameApi.initGame() */
export async function initGame() {
  await wait(DELAY_MS);
  return {
    balance,
    currency: "USD",
    minBet: 2,
    maxBet: 200,
    openRound: null,   // the mock never has an unfinished round
    raw: { mock: true },
  };
}

/** same as gameApi.spin(): a new round (roundId / feature are ignored) */
export async function spin(betAmount) {
  await wait(DELAY_MS);
  roundCounter += 1;
  balance = cents(balance - betAmount);
  round = { roundId: `mock-${roundCounter}`, bet: betAmount, grid: null, cells: [], tumbleNo: 0, roundWin: 0 };
  const grid = randomGrid();
  const { win, tumbling } = settle(grid);
  return result(grid, { payout: win, tumbling });
}

/** same as gameApi.tumble(): the next board of the round in progress */
export async function tumble() {
  await wait(DELAY_MS);
  if (!round?.grid) throw new Error("[mock] no round to tumble");
  round.tumbleNo += 1;
  const { grid, newGridSymbols, newTopSymbols } = tumbleGrid(round.grid, round.cells);
  const { win, tumbling } = settle(grid);
  return result(grid, { payout: win, tumbling, newGridSymbols, newTopSymbols });
}

/** same as gameApi.endRound() (dev panel) */
export async function endRound(roundId) {
  await wait(DELAY_MS);
  round = null;
  return { success: true, mock: true, roundId };
}
