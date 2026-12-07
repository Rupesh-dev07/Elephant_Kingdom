import { createStore } from "zustand/vanilla";
import {
  AUTOPLAY_DEFAULT,
  BET_LEVELS,
  BET_MULTIPLIER,
  BUY_COST_X,
  EXTRA_BET_MULTIPLIER,
  COIN_CENTS,
  DEFAULT_BET,
  DEFAULT_COIN_CENTS,
  SPEED,
  STARTING_CREDIT_CENTS,
} from "../config/uiConfig.js";

const SETTINGS_KEY = "grand-library-settings";

const DEFAULT_SETTINGS = {
  ambientMusic: true,
  soundFx: true,
};

function loadSettings() {
  try {
    return {
      ...DEFAULT_SETTINGS,
      ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}"),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // private mode etc: settings just last for this session
  }
}

export const IDLE_MESSAGE = { gold: "", main: "SPIN TO WIN!", sub: "" };

export const totalCents = (bet, coinCents) => bet * coinCents * BET_MULTIPLIER;

// every (bet, coin) pair, one per distinct total, cheapest first
const TOTAL_STEPS = (() => {
  const byTotal = new Map();
  for (const bet of BET_LEVELS) {
    for (const coinCents of COIN_CENTS) {
      const total = totalCents(bet, coinCents);
      if (!byTotal.has(total)) byTotal.set(total, { bet, coinCents });
    }
  }
  return [...byTotal.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([total, pair]) => ({ total, ...pair }));
})();

const stepWithin = (list, value, delta) => {
  const index = list.indexOf(value) + delta;
  return list[Math.max(0, Math.min(list.length - 1, index))];
};

export const store = createStore((set, get) => ({
  creditCents: STARTING_CREDIT_CENTS,
  bet: DEFAULT_BET,
  coinCents: DEFAULT_COIN_CENTS,
  phase: "idle", // idle | spinning | busy
  autoplayCount: AUTOPLAY_DEFAULT,
  autoplayLeft: 0,
  betPanelOpen: false,
  speed: SPEED.NORMAL,
  skipScreens: false,
  message: IDLE_MESSAGE,
  settings: loadSettings(),
  sessionReady: false,
  lastSpin: null,
  lastFreeSpinChoice: null,
  openRound: null,
  ways: null,
  freeSpinsLeft: null,
  doubleChance: false, // DOUBLE CHANCE TO WIN FEATURE switch: the extra bet (x25 instead of x20)
  // the game's state (spinController STATE): base | freeSpinsIntro | freeSpins | freeSpinsEnd
  mode: "base",
  // free spins: null in the base game; while they run { left, total, multiplier }
  // (the HUD swaps the left panel for the FREE SPINS / MULTIPLIER boards)
  freeSpins: null,
  // the round's win while it tumbles (free spins): shown in place of the logo; null = logo
  tumbleWinCents: null,
  toggleDoubleChance: () => set({ doubleChance: !get().doubleChance }),
  stepBet: (delta) => set({ bet: stepWithin(BET_LEVELS, get().bet, delta) }),
  stepCoin: (delta) =>
    set({ coinCents: stepWithin(COIN_CENTS, get().coinCents, delta) }),
  stepTotal: (delta) => {
    const current = totalCents(get().bet, get().coinCents);
    const steps = TOTAL_STEPS;
    let index = steps.findIndex((step) => step.total >= current);
    if (index < 0) index = steps.length - 1;
    const next = steps[Math.max(0, Math.min(steps.length - 1, index + delta))];
    set({ bet: next.bet, coinCents: next.coinCents });
  },
  betMax: () =>
    set({
      bet: BET_LEVELS[BET_LEVELS.length - 1],
      coinCents: COIN_CENTS[COIN_CENTS.length - 1],
    }),

  cycleSpeed: () => set({ speed: (get().speed + 1) % 3 }),
  // Turbo and Hyper are one speed setting, so ticking one clears the other
  toggleSpeed: (speed) =>
    set({ speed: get().speed === speed ? SPEED.NORMAL : speed }),

  toggleSetting: (key) => {
    const settings = { ...get().settings, [key]: !get().settings[key] };
    saveSettings(settings);
    set({ settings });
  },
  toggleAllSound: () => {
    const { ambientMusic, soundFx } = get().settings;
    const on = !(ambientMusic || soundFx);
    const settings = { ...get().settings, ambientMusic: on, soundFx: on };
    saveSettings(settings);
    set({ settings });
  },
}));

/** 20, or 25 while the extra bet (double chance) is on */
export const betMultiplier = (s) => (s.doubleChance ? EXTRA_BET_MULTIPLIER : BET_MULTIPLIER);
/** what a spin costs: bet x coin x the multiplier */
export const selectTotal = (s) => s.bet * s.coinCents * betMultiplier(s);
// buying is off while the extra bet is on, so the price stays on the x20 bet
export const selectBuyCost = (s) => totalCents(s.bet, s.coinCents) * BUY_COST_X;

export const moneyPlain = (cents) =>
  (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const money = (cents) => `$${moneyPlain(cents)}`;

/** Large win figures: "$ 250", or "$ 250.50" when there are cents */
export const moneyWin = (cents) =>
  `$ ${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;

export const moneyWhole = (cents) =>
  `$${(cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
