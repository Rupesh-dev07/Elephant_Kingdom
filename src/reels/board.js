import { Container, Graphics, Point, Sprite } from "pixi.js";
import gsap from "gsap";
import { image, tex } from "../assets";
import { BOARD } from "../config/uiConfig";
import { ANTICIPATION, MAIN_WINDOW, MAX_ROWS, MIN_ROWS, REEL_COUNT, SPIN_SPEEDS, TOP_WINDOW, WIN_TIMING } from "./reelConfig";
import { createSpine } from "../spine/spineLoader";
import { removedRows } from "./ways";
import { sound } from "../audio/sound";
import Reel from "./reel";
import { symbolConfig } from "./SymbolConfig";
import TopReel from "./TopReel";

const HYPER = 2;   // store speed: NORMAL 0, TURBO 1, HYPER 2

export default class Board {
    constructor(layers, tweens, opts) {
        this.create(layers, tweens, opts);
    }

    create(layers, tweens, opts) {
        this.tweens = tweens;
        this.onWays = opts?.onWays ?? null;
        this.root = layers.addChild(new Container());
        const reelsRoot = this.root.addChild(new Container());
        const frame = this.root.addChild(new Sprite(tex("Outer-frame")));
        frame.anchor.set(0.5);

        //Top Reel mask area and debugs
        const topframeWidth = TOP_WINDOW.pitch * TOP_WINDOW.size + TOP_WINDOW.width;
        const topArea = reelsRoot.addChild(new Container());
        const topMask = new Graphics();
        topMask.rect(TOP_WINDOW.left, TOP_WINDOW.top, topframeWidth, TOP_WINDOW.height).fill({ color: 0xfff000, alpha: 2 })
        topArea.addChild(topMask);
        topArea.mask = topMask;
        // plain background behind the top row, centred on its window (the mask trims the extra)
        const topBg = topArea.addChild(new Sprite(image("reelBgTop")));
        topBg.anchor.set(0.5);
        topBg.position.set(TOP_WINDOW.left + topframeWidth / 2, TOP_WINDOW.top + TOP_WINDOW.height / 2);
        // const debug = new Graphics().rect(TOP_WINDOW.left, TOP_WINDOW.top, topframeWidth, TOP_WINDOW.height).stroke({ width: 3, color: 0xff00ff });
        // topArea.addChild(debug);
        // The top row's symbols draw ABOVE the frame, in their own window that
        // reaches TOP_OVERFLOW px higher: art taller than its card (the baby
        // elephant's water spout) pokes over the frame rail instead of being cut.
        const TOP_OVERFLOW = 32;
        const topSymbols = this.root.addChild(new Container());   // after the frame: on top of it
        const topSymbolsMask = topSymbols.addChild(new Graphics()
            .rect(TOP_WINDOW.left, TOP_WINDOW.top - TOP_OVERFLOW, topframeWidth, TOP_WINDOW.height + TOP_OVERFLOW)
            .fill({ color: 0xfff000 }));
        topSymbols.mask = topSymbolsMask;
        this.topReels = topSymbols.addChild(new TopReel(symbolConfig, tweens));
        this.topIds = [1, 2, 3, 4].map(() => symbolConfig.randomId());
        this.topReels.show(this.topIds);

        // Main reel area mask , area 
        const mainframeWidth = MAIN_WINDOW.pitch * (REEL_COUNT - 1) + MAIN_WINDOW.width;
        const mainArea = reelsRoot.addChild(new Container());
        const mainMask = new Graphics();
        mainMask.rect(MAIN_WINDOW.left, MAIN_WINDOW.top, mainframeWidth, MAIN_WINDOW.height).fill({ color: 0xfff000, alpha: 2 });
        mainArea.addChild(mainMask);
        mainArea.mask = mainMask;
        // plain background behind the main reels, centred on the window (the mask trims the extra)
        const mainBg = mainArea.addChild(new Sprite(image("reelBgMain")));
        mainBg.anchor.set(0.5);
        mainBg.position.set(MAIN_WINDOW.left + mainframeWidth / 2, MAIN_WINDOW.top + MAIN_WINDOW.height / 2);
        const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
        const reels = [];
        for (let index = 0; index < REEL_COUNT; index++) {
            reels.push(mainArea.addChild(new Reel(index, "main", symbolConfig, tweens)));
        }
        const grid = reels.map(() =>
            Array.from({ length: randomInt(MIN_ROWS, MAX_ROWS) }, () => symbolConfig.randomId()),
        );
        reels.forEach((reel, i) => reel.show(grid[i], "main", symbolConfig));

        this.reels = reels;
        this.grid = grid;
        // the starting board's ways: reels 2-5 also have their top row cell
        this.lastCounts = grid.map((col, c) => col.length + (c >= 1 && c <= 4 ? 1 : 0));
        this.onWays?.(this.lastCounts.reduce((a, b) => a * b, 1));
        // win spines play here: above the frame and both reel windows, NOT masked,
        // so animations bigger than their cell show whole (Symbol.playWin)
        this.winLayer = this.root.addChild(new Container());
        this.windowDebug = this.root.addChild(new Graphics());   // above the frame, not masked
        this.windowDebug.visible = false;



        // mainArea.addChild(debug);
    }

    async spin(speed = 0) {
        this.spinning = true;
        this.quick = false;
        this.clearWins();
        this.spinSound?.stop();
        if (speed === HYPER) {
            // no spinning: every main reel's symbols fall out at once, the top row slides out
            this.hyperOut = Promise.all(this.reels.map((reel) => reel.fallOut()));
            await this.topReels.spinOut(SPIN_SPEEDS[speed]);
            return;
        }
        this.hyperOut = null;
        this.spinSound = sound.loop("spinLoop");   // until the last reel lands
        await this.topReels.spinOut(SPIN_SPEEDS[speed]);
        this.reels.forEach(element => {
            element.startSpin(true, SPIN_SPEEDS[speed]);
        });
    }

    // land(grid, speed = 0) {
    //     console.log("Land Grid", grid, speed);
    //     const { top, main } = this.serverSpingrid(grid);
    //     console.log(" top, main", top, main);
    //     this.grid = main;
    //     return new Promise((resolve, reject) => {
    //         this.topReels.land(top, SPIN_SPEEDS[speed], () => {
    //             this.reels.forEach((reel, i) => {
    //                 reel.spinning = false;
    //                 reel.show(main[i], "main", reel.symbolConfig);
    //                 reel.setBlur(false);
    //             });
    //             resolve();
    //         })
    //     })

    // }
    /**
     * The top row lands, then the main reels one by one, left to right.
     * Scatter anticipation (ANTICIPATION): the scatters are counted as the
     * reels land (top row first). Once ANTICIPATION.minScatters are down, every
     * reel still spinning holds a little longer before it stops, under the
     * Level Up light pillar, so the player waits for the one more that would
     * trigger the free spins.
     */
    land(grid, speed = 0) {
        const { top, main } = this.serverSpingrid(grid);
        this.grid = main;
        this.topIds = top;                                  // for stopNow
        // quick stop (Space / SPIN while spinning): no gaps, no anticipation hold
        const STOP_GAP = () => (this.quick ? 0 : [180, 70, 0][speed] ?? 0);
        const HOLD = () => (this.quick ? 0 : ANTICIPATION.holdMs[speed] ?? ANTICIPATION.holdMs[0]);
        // Megaways count: each reel's new length counts as soon as it lands
        // (reels 2-5 add their top row cell); the others keep their last length
        const lengthOf = (i) => main[i].length + (i >= 1 && i <= 4 ? 1 : 0);
        const counts = [...(this.lastCounts ?? this.reels.map((_, i) => lengthOf(i)))];
        const reportCounts = () => this.onWays?.(counts.reduce((a, b) => a * b, 1));
        const isScatter = (id) => id === ANTICIPATION.scatter;
        const wait = (ms) => new Promise((res) => (ms > 0 ? this.tweens.to({}, {}, { duration: ms, onComplete: res }) : res()));
        const stop = (reel, ids) => new Promise((res) => reel.stopSpin(ids, res));

        if (speed === HYPER && this.hyperOut) {
            // hyper: the top row slides in while all main reels fall in together
            const out = this.hyperOut;
            this.hyperOut = null;
            const topIn = new Promise((res) => this.topReels.land(top, SPIN_SPEEDS[speed], res));
            return out
                .then(() => Promise.all([topIn, ...this.reels.map((reel, i) => reel.fallIn(main[i]))]))
                .then(() => {
                    this.spinning = false;
                    this.quick = false;
                    this.reportWays(grid);
                });
        }

        return new Promise((resolve) => {
            this.topReels.land(top, SPIN_SPEEDS[this.quick ? SPIN_SPEEDS.length - 1 : speed] * (this.quick ? 2 : 1), async () => {
                let scatters = top.filter(isScatter).length;
                for (let i = 0; i < this.reels.length; i++) {
                    if (i > 0) await wait(STOP_GAP());
                    if (this.quick) {
                        // quick stop: every reel still spinning lands together
                        const rest = this.reels.slice(i).map((reel, k) => i + k);
                        await Promise.all(rest.map((r) => stop(this.reels[r], main[r])));
                        rest.forEach((r) => (counts[r] = lengthOf(r)));
                        reportCounts();
                        break;
                    }
                    if (scatters >= ANTICIPATION.minScatters && !this.quick) {
                        // one more scatter would trigger: this reel keeps spinning a little longer
                        const pillar = this.showAnticipation(i);
                        await wait(HOLD());
                        await stop(this.reels[i], main[i]);
                        pillar?.();
                    } else {
                        await stop(this.reels[i], main[i]);
                    }
                    scatters += main[i].filter(isScatter).length;
                    counts[i] = lengthOf(i);
                    reportCounts();
                }
                this.spinSound?.stop(0.15);
                this.spinSound = null;
                this.spinning = false;
                this.quick = false;
                this.reportWays(grid);
                resolve();
            });
        });
    }

    /**
     * The Level Up light pillar over main reel i (unmasked, over the frame),
     * with a rising sound. Returns the function that removes it; it also goes
     * with stopNow().
     */
    showAnticipation(i) {
        sound.play("anticipation");
        const spine = createSpine("levelUp");
        if (!spine) return null;   // still loading: the hold still happens, without the pillar
        const { height, bottomGap, x } = ANTICIPATION.pillar;
        // the column is drawn above its origin: origin on the window's bottom, column = the reel's height
        const scale = MAIN_WINDOW.height / height;
        spine.scale.set(scale);
        spine.position.set(MAIN_WINDOW.centers[i] + x * scale, MAIN_WINDOW.top + MAIN_WINDOW.height + bottomGap * scale);
        this.winLayer.addChild(spine);
        spine.state.setAnimation(0, "level_up", true);
        this.anticipating ??= new Set();
        const remove = () => {
            if (!this.anticipating.delete(remove)) return;
            gsap.to(spine, { alpha: 0, duration: 0.25, onComplete: () => spine.destroy() });
        };
        this.anticipating.add(remove);
        return remove;
    }
    /**
     * Megaways: the ways to win of a server grid = the symbols on each reel
     * multiplied together (reels 2-5 count their top row cell too). Reported
     * (onWays -> store.ways, the HUD's ways box) each time a board is shown.
     */
    reportWays(grid) {
        if (!Array.isArray(grid)) return;
        this.lastCounts = grid.map((col) => col?.length || 1);
        const ways = grid.reduce((product, col) => product * (col?.length || 1), 1);
        this.onWays?.(ways);
    }

    /** a full server grid on screen at once, no animation (resuming a round from /init) */
    showServerGrid(grid, wildValues = []) {
        this.reportWays(grid);
        const { top, main } = this.serverSpingrid(grid);
        this.grid = main;
        this.topIds = top;
        this.reels.forEach((reel, i) => reel.snapTo(main[i]));
        this.topReels.snapTo(top);
        this.setWildValues(wildValues);
    }

    /**
     * Quick stop (Space or SPIN pressed while the reels spin): the reels still
     * spinning speed up and land straight after each other, anticipation
     * skipped. Before the server answers it only marks the stop: the reels
     * land at once when the result arrives.
     */
    quickStop() {
        if (!this.spinning || this.quick) return false;
        this.quick = true;
        this.anticipating?.forEach((remove) => remove());
        this.setSpinSpeed(SPIN_SPEEDS.length - 1, 2);
        return true;
    }

    /** failed spin: stop everything at once and show the last result again */
    stopNow() {
        this.spinning = false;
        this.hyperOut = null;
        this.quick = false;
        this.spinSound?.stop(0.1);
        this.spinSound = null;
        this.anticipating?.forEach((remove) => remove());
        this.clearWins();
        this.reels.forEach((reel, i) => reel.snapTo(this.grid[i]));
        this.topReels.snapTo(this.topIds);
    }

    // ---- wins and tumbles. Cells are [c, r] in the SERVER grid: reels 2-5
    // (c = 1..4) have the top cell as row 0, then their main rows.

    hasTop(c) {
        return c >= 1 && c <= 4;
    }

    /** the Symbol showing server cell [c, r] */
    cellSymbol(c, r) {
        if (this.hasTop(c) && r === 0) return this.topReels.cells[c - 1];
        return this.reels[c]?.symbols[r - (this.hasTop(c) ? 1 : 0)];
    }

    /**
     * The server's wd_values_list ([{ row, col, value }], row in the server
     * column = top cell first for reels 2-5): each lotus wild shows its
     * multiplier ("x2"...). Call after the board lands or a tumble fills.
     */
    setWildValues(list = []) {
        this.wildValues = new Map();
        for (const { row, col, value } of list) {
            const sym = this.cellSymbol(col, row);
            if (!sym) continue;
            sym.setMultiplier(Number(value));
            this.wildValues.set(`${col}:${row}`, Number(value));
        }
    }

    /** the wild multipliers (> 1) among `cells`: [{ cell: [c, r], value, global }] */
    multipliersIn(cells) {
        return cells
            .map(([c, r]) => ({ cell: [c, r], value: this.wildValues?.get(`${c}:${r}`) ?? 0 }))
            .filter((m) => m.value > 1)
            .map((m) => ({ ...m, global: this.cellSymbol(...m.cell)?.toGlobal(new Point(0, 0)) }))
            .filter((m) => m.global);
    }

    /** winning cells play their spine win animation (until clearWins) */
    showWins(cells) {
        this.clearWins();
        this.winning = cells.map(([c, r]) => this.cellSymbol(c, r)).filter(Boolean);
        this.winning.forEach((sym) => sym.playWin(this.winLayer));
    }

    /**
     * Free spins won: every scatter (bell) on the board plays its win
     * animation together. Resolves when a loop of it completes, after at least
     * minMs; the scatters keep playing until clearWins().
     */
    playScatters(minMs = 1600) {
        const cells = [];
        this.topReels.cells.forEach((sym, i) => sym?.visible && sym.id === ANTICIPATION.scatter && cells.push([i + 1, 0]));
        this.reels.forEach((reel, c) => reel.symbols.forEach((sym, r) => {
            if (sym.visible && sym.id === ANTICIPATION.scatter && r < reel.layout.rows) cells.push([c, r + (this.hasTop(c) ? 1 : 0)]);
        }));
        this.showWins(cells);
        const seconds = Math.max(0, ...this.winning.map((sym) => sym.winSpine?.state.tracks[0]?.animation?.duration ?? 0));
        // whole loops only: the popup comes as an animation completes, never mid-way
        const loopMs = seconds * 1000;
        const ms = loopMs > 0 ? loopMs * Math.max(1, Math.ceil(minMs / loopMs)) : minMs;
        return new Promise((resolve) => this.tweens.to({}, {}, { duration: ms, onComplete: () => resolve(cells.length) }));
    }

    clearWins() {
        this.winning?.forEach((sym) => sym.stopWin());
        this.winning = null;
    }

    /**
     * Tumble, step 1 (before the server answers): the winning cells pop out and
     * the top reel's survivors shift LEFT into the gaps. The main reels keep their
     * gaps until step 2. `before` = the full server grid, winCells = the cells the
     * ways evaluation found.
     */
    async removeWinners(before, winCells) {
        this.clearWins();
        const topCells = [1, 2, 3, 4];
        const topRemoved = winCells.filter(([c, r]) => this.hasTop(c) && r === 0).map(([c]) => c - 1);
        const topKept = topCells.map((_, i) => i).filter((i) => !topRemoved.includes(i));
        const mainWins = before.map((col, c) => {
            const t = this.hasTop(c) ? 1 : 0;
            return winCells.filter(([wc, r]) => wc === c && r >= t).map(([, r]) => r - t);
        });
        this.pendingTumble = { before, mainWins, topKept };

        // the removed symbols shrink away (no burst effect)
        sound.play("tumblePop");
        await Promise.all([
            ...mainWins.flatMap((rows, c) =>
                rows.map((r) => this.reels[c].symbols[r]?.popOut(WIN_TIMING.popOut / 1000))),
            ...topRemoved.map((i) => this.topReels.cells[i]?.popOut(WIN_TIMING.popOut / 1000)),
        ]);
        // the top reel closes its gaps to the left
        if (topRemoved.length) await this.topReels.shiftLeft(topKept);
    }

    /**
     * Tumble, step 2 (the server's next board `after` has arrived): the main reels'
     * survivors fall and new symbols drop in from above; the top reel's new
     * symbols come in from the RIGHT.
     */
    async fillTumble(after) {
        const { before, mainWins, topKept } = this.pendingTumble;
        this.pendingTumble = null;
        const wait = (ms) => new Promise((res) => this.tweens.to({}, {}, { duration: ms, onComplete: res }));
        const jobs = before.map((col, c) => {
            const t = this.hasTop(c) ? 1 : 0;
            const beforeMain = col.slice(t);
            const afterMain = after[c].slice(t);
            const removed = removedRows(beforeMain, afterMain, mainWins[c].length, mainWins[c]);
            if (removed.length === 0) return Promise.resolve();
            const kept = beforeMain.map((_, r) => r).filter((r) => !removed.includes(r));
            // where each final row's symbol comes from (an old main row, or -1 = new from above)
            const sources = afterMain.map((_, j) => (j < removed.length ? -1 : kept[j - removed.length]));
            return wait(c * 40).then(() => this.reels[c].tumble(afterMain, sources));
        });
        const topAfter = [1, 2, 3, 4].map((c) => after[c][0]);
        if (topKept.length < topAfter.length) jobs.push(this.topReels.fillRight(topAfter, topKept.length));
        await Promise.all(jobs);

        const { top, main } = this.serverSpingrid(after);
        this.grid = main;
        this.topIds = top;
        this.reportWays(after);
    }

    /** both tumble steps at once (when the next board is already known) */
    async tumble(before, after, newSymbols, winCells) {
        await this.removeWinners(before, winCells);
        await this.fillTumble(after);
    }

    /** server grid[c] has the top cell as row 0 for c = 1..4: split it off (slice, so the server grid is not changed) */
    serverSpingrid(grid) {
        const top = [1, 2, 3, 4].map((c) => grid[c][0]);
        const main = grid.map((col, c) => (c >= 1 && c <= 4 ? col.slice(1) : col.slice()));
        return { top, main };
    }
    // change the speed of reels that are already spinning (applies from their next cell)
    setSpinSpeed(speed, factor = 1) {
        this.reels.forEach((reel) => {
            if (reel.spinning) reel.speed = SPIN_SPEEDS[speed] * factor;
        });
    }

    setOrientation(landscape) {
        const cfg = landscape ? BOARD.landscape : BOARD.portrait;

        this.root.position.set(cfg.x, cfg.y);
        this.root.scale.set(cfg.scale)


    }

    // TEMP: re-place the reels from the current MAIN_WINDOW values (used by the window panel)
    relayout() {
        if (!this.reels) return;
        this.reels.forEach((reel, i) => {
            reel.x = MAIN_WINDOW.centers[i];
            reel.show(this.grid[i], "main", symbolConfig);
        });
        this.drawWindowDebug();
    }

    // TEMP: outline each measured column opening (openWidth × height around each centre)
    setWindowDebug(on) {
        if (!this.windowDebug) return;
        this.windowDebug.visible = on;
        this.drawWindowDebug();
    }

    drawWindowDebug() {
        const g = this.windowDebug;
        if (!g?.visible) return;
        g.clear();
        MAIN_WINDOW.centers.forEach((cx, i) => {
            const w = MAIN_WINDOW.openWidth[i];
            g.rect(cx - w / 2, MAIN_WINDOW.top, w, MAIN_WINDOW.height);
        });
        g.stroke({ width: 1, color: 0xff00ff });
        g.moveTo(0, MAIN_WINDOW.top - 10).lineTo(0, MAIN_WINDOW.top + MAIN_WINDOW.height + 10)
            .stroke({ width: 1, color: 0x00ffff });   // frame centre line
    }

    showGrid() {

    }

    update(dt) {
        this.reels.forEach(t => t.update(dt))
    }

    destroy() {
        this.root.destroy({ children: true });
    }
}