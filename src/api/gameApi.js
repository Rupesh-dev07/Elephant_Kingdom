
import { http } from "./httpClient.js";
import { SESSION, hasSession } from "./session.js";
import * as mock from "./mockServer.js";

export const GAME_ID = "S0008";

export const USE_MOCK =
  import.meta.env.VITE_MOCK_SERVER === "true" || (import.meta.env.DEV && !hasSession());

const PATH = {
  init: "/init",
  spin: "/spingrid",
  tumble: "/spintumble", // next board of a tumbling round (same body as /spingrid)
  roundEnd: "/roundend",
};

export async function endRound(roundId) {
  if (USE_MOCK) return mock.endRound(roundId);
  return post(PATH.roundEnd, {
    data: SESSION,
    game_id: GAME_ID,
    round_id: roundId,
  });
}

export class ApiError extends Error {
  constructor(message, { status = null, data = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status; // HTTP status, null for network errors / timeouts
    this.data = data; // server body, if any (may hold returnURL)
  }
}

/** A number from the server, or null when it's missing or not numeric */
const toNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

async function post(path, body) {
  try {
    const response = await http.post(path, body);
    const data = response.data ?? {};
    // a 200 can still say the request failed (and the bet was refunded)
    if (data.success === false || data.refunded === true) {
      throw new ApiError(data.message ?? "Request failed", {
        status: response.status,
        data,
      });
    }
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const data = error.response?.data ?? null;
    throw new ApiError(data?.message ?? error.message ?? "Network error", {
      status: error.response?.status ?? null,
      data,
    });
  }
}

/** the spin counts each Select Free Spins card offers (0 = not sent) */
/** Starts the session: balance, currency and bet limits */
export async function initGame() {
  if (USE_MOCK) return mock.initGame();
  const data = await post(PATH.init, { data: SESSION });
  const user = data.userresponse ?? {};
  const limits = data.gameData?.betLimits ?? {};
  const config = data.gameData?.gameConfig?.[0] ?? {};
  const open = data.gameData?.openRound;
  const openData = open?.spinData?.data ?? {};
  const featureRound = data.gameData?.featureRound ?? {};
  const freeSpinsTotal = toNumber(openData.free_spins_total_alloted) ?? 0;
  const freeSpinCount = toNumber(openData.free_spin_count) ?? 0;
  return {
    balance: toNumber(user.totalBalance),
    currency: user.currency ?? null,
    minBet: toNumber(limits.minBet ?? config.min_bet),
    maxBet: toNumber(limits.maxBet ?? config.max_bet),
    openRound:
      open?.roundId && open.roundStatus === "running"
        ? {
          roundId: open.roundId,
          betAmount: toNumber(open.betAmount),  // the bet it was played at
          grid: openData.grid ?? null,
          wildValues: Array.isArray(openData.wd_values_list) ? openData.wd_values_list : [],
          freeGameTrigger: openData.free_game_trigger === true,
          buyFeatureMode: openData.buy_feature_mode === true, // a bought round
          // free spins already under way (the choice was made): resumed
          // straight into the next free spin
          freeGameStatus: openData.free_game_status === true,
          freeSpinsTotal,                        // free_spins_total_alloted
          freeSpinCount,                         // free spins played so far
          // free_spins_total_alloted - free_spin_count (17 - 1 = 16); featureRound.spinsLeft only if those are missing
          freeSpinsLeft: freeSpinsTotal > 0
            ? Math.max(0, freeSpinsTotal - freeSpinCount)
            : toNumber(featureRound.spinsLeft) ?? 0,
          accumulatedWin: toNumber(featureRound.accumulatedWin) ?? 0, // free spins win so far
          // the board on screen when the player left is still mid-tumble: its
          // wins are shown and /spintumble continues it (no new spin)
          tumbling: openData.tumbling_status === true || featureRound.tumbling === true,
          tumbleNo: toNumber(openData.tumble_no) ?? 0,
          // the last board as a full spin result (same shape as spin()), so the
          // resume plays it through the same win / tumble code
          spin: parseSpin({ roundId: open.roundId, spinData: open.spinData, balance: {} }),
        }
        : null,
    raw: data,
  };
}

/**
 * Plays one spin. betAmount is in currency units (5 = $5.00).
 * feature = the free spin feature, or null for a normal spin:
 *   buy:        { buy: true }  -> feature_game_status: true, buy_feature: true
 *   free spins: { bought: true, featureGame: true } -> buy_feature: true;
 *               null (won on a normal spin) -> feature_game_status: false
 *   extra bet:  { extraBet: true } -> feature_game_status: true, multiplier_25x: true
 */
export async function spin(betAmount, roundId = "", feature = null) {
  if (USE_MOCK) return mock.spin(betAmount, roundId, feature);
  return parseSpin(await post(PATH.spin, spinBody(betAmount, roundId, feature)));
}

/**
 * The next board of a tumbling round: the winners are removed, the rest
 * fall down and `newGridSymbols` (per reel, top first) drop in at the top.
 * Same request body as spin(), with the round's id.
 */
export async function tumble(betAmount, roundId, feature = null) {
  if (USE_MOCK) return mock.tumble(betAmount, roundId, feature);
  return parseSpin(await post(PATH.tumble, spinBody(betAmount, roundId, feature)));
}

function spinBody(betAmount, roundId = "", feature = null) {
  return {
    data: SESSION,
    game_id: GAME_ID,
    round_id: roundId,
    game_mode: "L",
    bet_amount: betAmount,
    // true for the buy request and the free spins of a bought (or resumed)
    // round; feature.featureGame false = free spins won on a normal spin
    // also true while the extra bet (25x) is on: the backend treats it as a
    // feature game ("25x multiplier or Buy feature")
    feature_game_status:
      feature?.featureGame ??
      (feature?.buy === true || feature?.extraBet === true),
    feature_game_data: {
      // the buy request and every free spin of a bought round
      buy_feature: feature?.buy === true || feature?.bought === true,
      // the extra bet (DOUBLE CHANCE): bet_amount is then bet x coin x 25
      multiplier_25x: feature?.extraBet === true,
    },
  };
}

/** /spingrid and /spintumble responses (wrapped in spinData.data, or not) */
function parseSpin(data) {
  const spinData = data.spinData?.data ?? data;
  const freeSpinsTotal = toNumber(spinData.free_spins_total_alloted) ?? 0;
  const freeSpinCount = toNumber(spinData.free_spin_count) ?? 0;
  return {
    roundId: data.roundId ?? spinData.round_id ?? "",
    grid: spinData.grid ?? null, // the reels' landing symbols, for the board
    payout: toNumber(spinData.payout) ?? 0,
    finalPayout: toNumber(spinData.final_payout),
    balanceAfter: toNumber(data.balance?.new),
    roundStatus: spinData.round_status ?? null,
    winLines: Array.isArray(spinData.win_lines) ? spinData.win_lines : [],
    // free spins: the trigger spin, and whether the round is still in them
    freeGameTrigger: spinData.free_game_trigger === true,
    buyFeatureMode: spinData.buy_feature_mode === true, // a bought round
    freeGameStatus: spinData.free_game_status === true,
    freeSpinsAward: toNumber(spinData.free_game_spins_award) ?? 0,
    freeSpinsTotal,
    freeSpinCount,
    freeSpinsLeft: Math.max(0, freeSpinsTotal - freeSpinCount),
    scatterCount: toNumber(spinData.scatter_count) ?? 0,
    wildValues: Array.isArray(spinData.wd_values_list) ? spinData.wd_values_list : [],
    // tumbles: true while this board has wins and the round tumbles on
    tumblingStatus: spinData.tumbling_status === true,
    tumbleNo: toNumber(spinData.tumble_no) ?? 0,
    newGridSymbols: Array.isArray(spinData.new_grid_symbols) ? spinData.new_grid_symbols : [],
    tumblePayout: toNumber(spinData.tumble_payout) ?? 0,
    roundWin: toNumber(spinData.accumulated_raw_win), // the round's win so far
    multiplier: toNumber(spinData.multiplier_total) ?? 1,
    extraBet: (spinData.multiplier_25x ?? spinData.multiplier_25x_mode) === true,   // played with the extra bet (x25)
    raw: data,
  };
}
