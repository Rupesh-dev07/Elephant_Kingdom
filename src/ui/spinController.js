import { spin as requestSpin, tumble as requestTumble } from "../api/gameApi";
import { WIN_TIMING } from "../reels/reelConfig";
import { evaluateWays } from "../reels/ways";
import { symbolConfig } from "../reels/SymbolConfig";
import { sound } from "../audio/sound";
import { OVER_MUSIC, SYMBOL_SOUNDS, WIN_SOUND_TIERS } from "../audio/soundConfig";
import { money, selectBuyCost, selectTotal, store, totalCents } from "./store";

const MESSAGES = {
    "No Session!": { gold: "", main: "No Session!", sub: "OPEN THE GAME FROM ITS LAUNCH LINK." },
    "INSUFFICIENT FUNDS!": { gold: "", main: "INSUFFICIENT FUNDS", sub: "LOWER YOUR BET" },
};
const FREE_SPIN_GAP_MS = 500;      // pause between free spins
const MAX_FREE_SPINS = 200;        // safety stop if the server never ends the round
const ROUND_RESULT_MS = 700;       // the multiplied round win stays in the TUMBLE WIN box this long
const RESUME_PAUSE_MS = 1200;
const WIN_COUNT_MS = 600;
const AUTOPLAY_GAP_MS = 350;       // autoplay: pause between one round and the next          // each tumble's win counts up onto the round's win this long
const SCATTER_HOLD_MS = 400;       // free spins won: the board rests this long before the scatters play
const SCATTER_SHOW_MS = 1800;      // the scatters' win animation plays at least this long before the popup      // the restored board shows this long before a resumed round carries on

/**
 * The game's states (store.mode). Every change goes through enterState, so
 * the UI (HUD, board) only has to follow store.mode / store.freeSpins:
 *   base              normal game: bet controls, spin
 *   freeSpinsIntro    free spins won: the screen change and the award popup
 *   freeSpins         free spins running: FREE SPINS / MULTIPLIER boards, no betting
 *   freeSpinsEnd      the free spins total (big win), then the change back
 */
export const STATE = {
    BASE: "base",
    FREE_SPINS_INTRO: "freeSpinsIntro",
    FREE_SPINS: "freeSpins",
    FREE_SPINS_END: "freeSpinsEnd",
};
// betting is open only in the base game (phase "idle"); the rest keep it shut
const PHASE_FOR = {
    [STATE.BASE]: "idle",
    [STATE.FREE_SPINS_INTRO]: "freeSpins",
    [STATE.FREE_SPINS]: "freeSpins",
    [STATE.FREE_SPINS_END]: "freeSpins",
};
const enterState = (mode, extra = {}) => {
    store.setState({ mode, phase: PHASE_FOR[mode], ...extra });
};

/**
 * Spins, wins / tumbles and free spins.
 *
 * Free spins (same backend as The Grand Library):
 *   buy:      /spingrid with feature_game_status + buy_feature true -> the
 *             reels land; free_game_trigger true = free spins won
 *   natural:  a normal spin answers with free_game_trigger true
 *   then:     the screen change (feature_animation spine), the popup with the
 *             awarded count, and one /spingrid per free spin with the round's
 *             round_id until free_game_status goes false. A bought round
 *             sends feature_game_status + buy_feature true on every free spin.
 */
export function createSpinController({ board, actions = {} }) {
    const get = store.getState;
    const set = store.setState;
    const SPIN_FAILED = { gold: "", main: "SPIN FAILED", sub: "YOUR BET WAS RETURNED" };

    function canSpin(state, costCents) {
        if (state.phase !== "idle") return "busy";
        if (!state.sessionReady) return "No Session!";
        if (state.creditCents < costCents) return "INSUFFICIENT FUNDS!";
        return null;
    }

    /** a reason the result can't be shown, or nothing: 6 reels of known symbol ids */
    function checkSpinResponse(result) {
        return checkGrid(result?.grid);
    }
    function checkGrid(grid) {
        if (!Array.isArray(grid) || grid.length !== 6) return "bad grid";
        const bad = grid.flat().filter((id) => !symbolConfig.ids.includes(id));
        if (bad.length) return `unknown symbols: ${[...new Set(bad)].join(", ")}`;
        return null;
    }

    /**
     * A board's win: a jingle by the round's win so far (x total bet), and the
     * highest paying winning symbol's own sound (the elephants' calls dip the music).
     */
    function playWinSounds(wins, xBet) {
        sound.play(xBet >= WIN_SOUND_TIERS.large ? "winLarge" : xBet >= WIN_SOUND_TIERS.medium ? "winMedium" : "winSmall");
        const ids = new Set(wins.map((w) => w.id));
        const id = Object.keys(SYMBOL_SOUNDS).find((s) => ids.has(s));
        if (!id) return;
        const name = SYMBOL_SOUNDS[id];
        if (OVER_MUSIC.has(name)) sound.playOverMusic(name);
        else sound.play(name);
    }

    /** a pause that follows the board's slow motion / pause (debug panel) */
    const wait = (ms) => new Promise((resolve) => board.tweens.to({}, {}, { duration: ms, onComplete: resolve }));

    /** a win shown counting up from fromCents to toCents (show(cents) puts it on screen) */
    function countUp(fromCents, toCents, show, ms = WIN_COUNT_MS) {
        if (toCents <= fromCents || ms <= 0) {
            show(toCents);
            return Promise.resolve();
        }
        const value = { cents: fromCents };
        return new Promise((resolve) => board.tweens.to(value, { cents: toCents }, {
            duration: ms,
            onUpdate: () => show(Math.round(value.cents)),
            onComplete: () => {
                show(toCents);
                resolve();
            },
        }));
    }

    /**
     * Free spins won (or more won during them): the board holds a moment, then
     * every scatter plays its win animation together; resolves when it has
     * played, before the popup / transition comes in.
     */
    async function celebrateScatters(message) {
        await wait(SCATTER_HOLD_MS);
        if (message) set({ message });
        sound.play("bellWin");
        await board.playScatters(SCATTER_SHOW_MS);
        board.clearWins();
    }

    /**
     * The landed board's wins, then tumble after tumble while the server says
     * the round tumbles on (tumbling_status). Returns the round's last result.
     *   - the ways evaluation finds the winning cells (the server sends only
     *     the payout), and they play their spine win animation
     *   - meanwhile /spintumble is asked for the next board
     *   - the winners pop out, the rest fall, the new symbols drop in
     * fs (free spins only): { winCents, multiplier }. The round's win shows in
     * the TUMBLE WIN box; winning lotus wilds send their multipliers to the
     * MULTIPLIER board; at the end the multiplier flies onto the round's win,
     * which is then added to the free spins win under the reels.
     */
    async function playWins(first, stakeCents, feature = null, fs = null) {
        let result = first;
        let grid = first.grid.map((col) => col.slice());
        // base game: a resumed round already won something (the server's
        // accumulated_raw_win before this board); free spins start each round at 0
        let roundWinCents = fs ? 0 : Math.max(0, Math.round(((first.roundWin || 0) - (first.payout || 0)) * 100));
        let roundMultiplier = 0;   // free spins: the multipliers collected this round
        // the round's win: the TUMBLE WIN box in free spins, the message bar otherwise
        const showRoundWin = (cents) => (fs
            ? set({ tumbleWinCents: cents })
            : set({ message: { gold: "WIN", main: money(cents), sub: "" } }));
        for (;;) {
            board.setWildValues(result.wildValues);
            const { cells, wins } = evaluateWays(grid);
            const boardCents = Math.round((result.payout || 0) * 100);
            const boardWin = boardCents > 0 && cells.length > 0;
            let flights = Promise.resolve();
            let counting = Promise.resolve();
            if (boardCents > 0) {
                // this board's win is added onto the round's win, counting up:
                // tumble after tumble, one by one
                const from = roundWinCents;
                roundWinCents = from + boardCents;
                set({ phase: "winning" });
                counting = countUp(from, roundWinCents, showRoundWin);
                playWinSounds(wins, roundWinCents / stakeCents);
            }
            if (boardWin) {
                board.showWins(cells);
                if (fs) flights = collectMultipliers(cells, result, (m) => (roundMultiplier = m), roundMultiplier);
            }
            if (!result.tumblingStatus) {
                if (boardCents > 0) await Promise.all([wait(boardWin ? WIN_TIMING.showWin : WIN_COUNT_MS), flights, counting]);
                // the round's total as the server has it (the server is right if they differ)
                // (base game only: in free spins it may hold the whole feature's win)
                const serverCents = fs ? 0 : Math.round((result.roundWin ?? 0) * 100);
                if (serverCents > roundWinCents) {
                    await countUp(roundWinCents, serverCents, showRoundWin);
                    roundWinCents = serverCents;
                }
                board.clearWins();
                if (fs) await finishFreeSpinRound(fs, roundWinCents, roundMultiplier, result);
                return result;
            }

            // ask for the next board while the win animation plays
            const nextRequest = requestTumble(stakeCents / 100, result.roundId, feature).catch((error) => {
                console.error("[tumble] failed:", error.message, error.data);
                return null;
            });
            await Promise.all([wait(boardWin ? WIN_TIMING.showWin : 0), flights, counting]);
            // 1) the winners go and the top reel shifts left (no server data needed yet)
            await board.removeWinners(grid, cells);
            // 2) then the next board: new symbols drop in, and come into the top reel from the right
            const next = await nextRequest;
            const problem = next ? checkGrid(next.grid) : "no response";
            if (problem) {
                console.error("[tumble] rejected:", problem, next?.raw);
                board.clearWins();
                board.stopNow();   // back to the last full board (no gaps left on screen)
                set({ message: { gold: "", main: "CONNECTION ERROR", sub: "PLEASE RELOAD THE GAME" } });
                return result;
            }
            console.log("[tumble]", next.tumbleNo, next.raw);
            await board.fillTumble(next.grid);
            await wait(WIN_TIMING.afterTumble);
            grid = next.grid.map((col) => col.slice());
            result = next;
        }
    }

    /**
     * Free spins: the winning lotus wilds' multipliers fly to the MULTIPLIER
     * board, which then shows the round's multiplier: the server's
     * multiplier_total when it sends one above 1, otherwise the collected sum.
     */
    async function collectMultipliers(cells, result, setRoundMultiplier, collected) {
        const found = board.multipliersIn(cells);
        if (!found.length) return;
        const target = actions.hudAnchor?.("multiplier");
        await Promise.all(found.map((m, i) =>
            wait(i * 120).then(() => actions.flyText?.(`x${m.value}`, m.global, target))));
        const sum = collected + found.reduce((total, m) => total + m.value, 0);
        const multiplier = result.multiplier > 1 ? result.multiplier : sum;
        setRoundMultiplier(multiplier);
        set({ freeSpins: { ...get().freeSpins, multiplier } });
    }

    /**
     * Free spins, end of a round: the multiplier flies from its board onto the
     * TUMBLE WIN, which shows the multiplied win (the server's final_payout
     * when it sends one); that is added to the free spins win under the reels.
     */
    async function finishFreeSpinRound(fs, rawCents, multiplier, result) {
        if (rawCents <= 0) return;
        let roundCents = rawCents;
        if (multiplier > 1) {
            const from = actions.hudAnchor?.("multiplier");
            await actions.flyText?.(`x${multiplier}`, from?.toGlobal({ x: 0, y: 0 }), actions.hudAnchor?.("tumbleWin"));
            roundCents = result.finalPayout > 0 ? Math.round(result.finalPayout * 100) : Math.round(rawCents * multiplier);
            sound.play("winMedium");
            await countUp(rawCents, roundCents, (cents) => set({ tumbleWinCents: cents }));
        }
        await wait(ROUND_RESULT_MS);
        // the round's win is added onto the free spins win, counting up
        const before = fs.winCents;
        fs.winCents += roundCents;
        set({ tumbleWinCents: null, freeSpins: { ...get().freeSpins, multiplier: 1 } });
        await countUp(before, fs.winCents, (cents) => set({ message: { gold: "WIN", main: money(cents), sub: "" } }));
    }

    /** one spin's reels: spin, ask the server, land. Returns the result, or null when it failed. */
    async function spinOnce(betAmount, roundId, feature) {
        board.spin(get().speed);
        let result, problem;
        try {
            result = await requestSpin(betAmount, roundId, feature);
            problem = checkSpinResponse(result);
        } catch (error) {
            problem = error.message;
            console.error("[spin] failed:", error.message, error.data);
        }
        if (problem) {
            console.error("[spin] rejected:", problem, result?.raw);
            board.stopNow();   // reels back to the last grid
            return null;
        }
        console.log("[spin] result:", result.raw);
        await board.land(result.grid, get().speed);
        return result;
    }

    /** the balance after a round: the server's, or the old one plus the win */
    const creditAfter = (result) =>
        result.balanceAfter !== null && result.balanceAfter !== undefined
            ? Math.round(result.balanceAfter * 100)
            : get().creditCents + Math.round((result.payout ?? 0) * 100);

    /**
     * The free spins after a trigger (bought or natural): the screen change,
     * the popup with the awarded count, then every free spin until the server
     * ends the round. trigger = the result that awarded them.
     */
    async function runFreeSpins(trigger, betCents, bought) {
        // the trigger answer (buy or natural): free_game_trigger true, and
        // free_game_status still false: the free spins haven't started yet,
        // they are not refused. The award is free_spins_total_alloted (17).
        const total = trigger.freeSpinsTotal || trigger.freeSpinsAward || 0;
        enterState(STATE.FREE_SPINS_INTRO, { autoplayLeft: 0 });
        // every scatter plays its animation first; the popup comes once it has played
        await celebrateScatters({ gold: "", main: "FREE SPINS WON", sub: `${total} FREE SPINS` });
        sound.play("freeSpinsWon");

        await actions.playFeatureTransition?.("in");
        enterState(STATE.FREE_SPINS, { freeSpins: { left: total, total, multiplier: 1 } });   // behind the popup
        await actions.showCongratsAndWait?.(total);
        return freeSpinLoop({
            roundId: trigger.roundId, betCents, bought, total,
            played: trigger.freeSpinCount || 0, winCents: 0, last: trigger,
        });
    }

    /**
     * The free spins themselves: one /spingrid each (with the round id) until
     * the server ends them. current = a free spin's board left mid-tumble
     * (resume): it is finished first; it is already counted in `played`.
     */
    async function freeSpinLoop({ roundId, betCents, bought, total, played, winCents, last, current = null }) {
        // bought: feature_game_status + buy_feature true on every free spin;
        // won on a normal spin: both false (the round id carries it)
        const feature = bought ? { bought: true, featureGame: true } : null;
        const fs = { winCents };
        if (winCents > 0) set({ message: { gold: "WIN", main: money(winCents), sub: "" } });
        let active = true;
        if (current) {
            set({ phase: "winning" });
            last = await playWins(current, betCents, feature, fs);
            roundId = last.roundId || roundId;
            if (last.freeSpinsTotal) total = last.freeSpinsTotal;
            active = last.freeGameStatus || last.freeGameTrigger;
            set({ phase: "freeSpins", freeSpins: { ...get().freeSpins, left: Math.max(0, total - played), total } });
            await wait(FREE_SPIN_GAP_MS);
        }
        for (let i = 0; active && i < MAX_FREE_SPINS && played < total; i++) {
            set({
                phase: "spinning",
                freeSpins: { ...get().freeSpins, left: Math.max(0, total - played - 1), total, multiplier: 1 },
            });
            const result = await spinOnce(betCents / 100, roundId, feature);
            if (!result) {
                // the round stays open on the server; /init offers it again
                set({ message: { gold: "", main: "CONNECTION ERROR", sub: "PLEASE RELOAD THE GAME" } });
                break;
            }
            last = await playWins(result, betCents, feature, fs);
            played += 1;
            roundId = last.roundId || roundId;
            if (last.freeSpinsTotal > total) {
                // a retrigger adds spins: the scatters play first
                await celebrateScatters({ gold: "", main: `+${last.freeSpinsTotal - total} FREE SPINS`, sub: "" });
                set({ message: { gold: "WIN", main: money(fs.winCents), sub: "" } });
            }
            if (last.freeSpinsTotal) total = last.freeSpinsTotal;   // a retrigger adds spins
            // the count shown comes from the server: total allotted - played
            const left = last.freeSpinsTotal ? Math.max(0, last.freeSpinsTotal - (last.freeSpinCount || played)) : Math.max(0, total - played);
            set({ phase: "freeSpins", freeSpins: { ...get().freeSpins, left, total } });
            active = last.freeGameStatus || last.freeGameTrigger;
            if (active) await wait(FREE_SPIN_GAP_MS);
        }

        enterState(STATE.FREE_SPINS_END, { message: { gold: "FREE SPINS WIN", main: money(fs.winCents), sub: "" } });
        await actions.showBigWin?.(fs.winCents, betCents);   // NICE! ... for a big free spins total
        await actions.playFeatureTransition?.("out");
        enterState(STATE.BASE, { freeSpins: null, tumbleWinCents: null, creditCents: creditAfter(last) });
        return last;
    }

    /**
     * Resume an unfinished round from /init (open = gameApi's openRound),
     * from the server's state only: its board is shown as it was, and
     *   - free spins running:  free spins screen, spins left = allotted -
     *     played; a board still tumbling is finished (/spintumble), then the
     *     free spins carry on
     *   - free spins won, not started (free_game_trigger, status false): the
     *     intro, then the free spins
     *   - a normal board still tumbling: its wins and tumbles finish
     *   - anything else: the board stays; the next spin continues the round
     * No new spin is asked for, and nothing already paid is paid again (the
     * shown win is the server's accumulated_raw_win, the credit its balance).
     */
    async function resume(open) {
        const result = open?.spin;
        if (!result || checkGrid(result.grid)) return;
        const betCents = Math.round((open.betAmount ?? result.raw?.spinData?.data?.bet_amount ?? 0) * 100);
        board.showServerGrid(result.grid, result.wildValues);
        let last = result;
        try {
            if (open.freeGameStatus) {
                enterState(STATE.FREE_SPINS, {
                    freeSpins: { left: open.freeSpinsLeft, total: open.freeSpinsTotal, multiplier: Math.max(1, result.multiplier || 1) },
                    message: { gold: "", main: "RESUMING FREE SPINS", sub: `FREE SPINS LEFT ${open.freeSpinsLeft}` },
                });
                await wait(RESUME_PAUSE_MS);
                last = await freeSpinLoop({
                    roundId: open.roundId, betCents, bought: open.buyFeatureMode,
                    total: open.freeSpinsTotal, played: open.freeSpinCount,
                    winCents: Math.round((open.accumulatedWin || 0) * 100), last: result,
                    current: open.tumbling ? result : null,
                });
            } else if (open.freeGameTrigger) {
                await wait(RESUME_PAUSE_MS);
                last = await runFreeSpins(result, betCents, open.buyFeatureMode);
            } else if (open.tumbling) {
                set({ phase: "winning", message: { gold: "", main: "UNFINISHED ROUND", sub: "RESUMING..." } });
                await wait(RESUME_PAUSE_MS);
                last = await playWins(result, betCents, result.extraBet ? { extraBet: true } : null);
                if (last.freeGameTrigger) last = await runFreeSpins(last, betCents, false);
            } else {
                set({ openRound: open, message: { gold: "", main: "UNFINISHED ROUND", sub: "PRESS SPIN TO CONTINUE" } });
                return;
            }
        } catch (error) {
            console.error("[resume] failed:", error);
            board.clearWins();
            board.stopNow();
        }
        enterState(STATE.BASE, {
            freeSpins: null,
            tumbleWinCents: null,
            creditCents: creditAfter(last),
            openRound: last.roundStatus === "running" && !last.freeGameStatus && !last.freeGameTrigger
                ? { roundId: last.roundId, betAmount: betCents / 100 }
                : null,
        });
    }

    async function spinPressed() {
        // SPIN / Space during autoplay: autoplay stops (the spin in play finishes)
        if (autoplayRunning) stopAutoplay();
        // SPIN / Space while the reels are spinning: stop them (quick stop)
        if (board.spinning) {
            board.quickStop();
            return;
        }
        if (autoplayRunning) return;
        await playRound();
    }

    // ---- autoplay: rounds one after another until the count runs out, STOP
    // (the AUTOPLAY button or SPIN), free spins are won, or the balance is too low
    let autoplayRunning = false;

    async function startAutoplay(count) {
        if (autoplayRunning || get().phase !== "idle" || !(count > 0)) return;
        autoplayRunning = true;
        set({ autoplayLeft: count });
        try {
            while (get().autoplayLeft > 0) {
                set({ autoplayLeft: get().autoplayLeft - 1 });
                const played = await playRound();
                if (!played) break;   // too little credit / no session / failed spin: autoplay ends
                if (get().autoplayLeft > 0) await wait(AUTOPLAY_GAP_MS);
            }
        } finally {
            autoplayRunning = false;
            set({ autoplayLeft: 0 });
        }
    }

    function stopAutoplay() {
        set({ autoplayLeft: 0 });
    }

    /** one base game round (spin, wins, tumbles, free spins). false = it didn't play / the spin failed */
    async function playRound() {
        const state = get();
        const stakeCents = selectTotal(state);   // x25 while the extra bet is on
        const blocked = canSpin(state, stakeCents);
        if (blocked) {
            if (blocked !== "busy") set({ message: MESSAGES[blocked] });
            return false;
        }
        const roundid = state?.openRound?.roundId ?? "";
        const feature = state.doubleChance ? { extraBet: true } : null;   // the whole round keeps it
        set({ phase: "spinning", creditCents: state.creditCents - stakeCents });
        let result = await spinOnce(stakeCents / 100, roundid, feature);
        if (!result) {
            set({ phase: "idle", creditCents: get().creditCents + stakeCents, message: SPIN_FAILED });   // bet goes back
            return false;
        }
        try {
            result = await playWins(result, stakeCents, feature);
            // NICE! / MEGA! ... when the round's win is big enough (BIG_WIN tiers);
            // autoplay with SKIP SCREENS on goes straight on
            if (!(autoplayRunning && get().skipScreens)) {
                await actions.showBigWin?.(Math.round((result.roundWin ?? result.payout ?? 0) * 100), stakeCents);
            }
            set({ creditCents: creditAfter(result) });
            // free spins won on a normal spin
            if (result.freeGameTrigger) result = await runFreeSpins(result, stakeCents, false);
        } catch (error) {
            // never leave the game stuck mid-round: show the server's last board and carry on
            console.error("[round] animation failed:", error);
            board.clearWins();
            board.stopNow();
            set({ freeSpins: null, tumbleWinCents: null });
        }
        set({
            phase: "idle",
            lastSpin: result,
            creditCents: creditAfter(result),
            openRound: result.roundStatus === "running" && !result.freeGameStatus
                ? { roundId: result.roundId, betAmount: stakeCents / 100 }
                : null,
        });
        return true;
    }

    /**
     * Buy Free Spins (after the player confirms the price): one /spingrid with
     * feature_game_status + buy_feature true; the reels land (and tumble), then
     * the free spins play. Costs total bet (x20) x BUY_COST_X.
     */
    async function buyFreeSpins() {
        const state = get();
        if (state.doubleChance) return;   // no buying with the extra bet on (the HUD disables it too)
        const costCents = selectBuyCost(state);
        const betCents = totalCents(state.bet, state.coinCents);   // the free spins play at the x20 bet
        const blocked = canSpin(state, costCents);
        if (blocked) {
            if (blocked !== "busy") set({ message: MESSAGES[blocked] });
            return;
        }
        set({ phase: "spinning", creditCents: state.creditCents - costCents, message: { gold: "", main: "FREE SPINS", sub: "GOOD LUCK!" } });
        const feature = { buy: true };
        let result = await spinOnce(betCents / 100, "", feature);
        if (!result) {
            set({ phase: "idle", creditCents: get().creditCents + costCents, message: SPIN_FAILED });   // the price goes back
            return;
        }
        try {
            result = await playWins(result, betCents, feature);
            set({ creditCents: creditAfter(result) });
            if (result.freeGameTrigger || result.freeGameStatus) {
                result = await runFreeSpins(result, betCents, true);
            }
        } catch (error) {
            console.error("[buy] failed:", error);
            board.clearWins();
            board.stopNow();
            set({ freeSpins: null, tumbleWinCents: null });
        }
        set({ phase: "idle", lastSpin: result, creditCents: creditAfter(result), openRound: null });
    }

    return { spinPressed, buyFreeSpins, resume, startAutoplay, stopAutoplay };
}
