import { Container } from "pixi.js";
import ReelLayout from "./ReelLayout";
import Symbol from "./Symbol";
import { MAIN_WINDOW, REEL_LAND } from "./reelConfig";
import { Easing } from "../tween/Easing";
import { sound } from "../audio/sound";

export default class Reel extends Container {
    constructor(index, type, symbolConfig = null, tweens = null) {
        super();
        this.index = index;
        this.symbolConfig = symbolConfig;
        this.tweens = tweens;
        this.reelType = type;
        this.symbols = [];
        this.layout = new ReelLayout(3, type);
        this.x = this.layout.setReelX(index, type) + this.layout.cellWidth / 2;  // anchor is 0.5, so centre of the column
        this.x = MAIN_WINDOW.centers[index];
        this.spinning = false;
        // this.create(index, symbolConfig, tweens);
    }

    show(grid, type, symbolConfig) {
        this.symbolConfig = symbolConfig
        this.setRows(grid.length);
        const rows = grid.length;
        const cellH = MAIN_WINDOW.height / rows;

        this.symbols.forEach((sym, i) => {
            sym.visible = i < rows;
            if (i >= rows) return;
            sym.setSymbol(grid[i], this.layout);
            sym.artBlur(false);   // at rest = sharp (pool spares can still be blurred from the spin)
            sym.y = MAIN_WINDOW.top + cellH * i + cellH / 2;   // centre of row i
        });
    }

    setRows(rows) {
        this.layout.setRows(rows, this.reelType);
        const pool = this.layout.poolSize;
        while (this.symbols.length < pool) {
            this.symbols.push(this.addChild(new Symbol(this.symbolConfig)));
        }
    }

    startSpin(on, speed) {
        const rows = this.layout.rows;
        this.cellH = MAIN_WINDOW.height / rows;
        this.speed = speed;
        const extra = this.symbols[rows];
        extra.visible = true;
        extra.setSymbol(this.symbolConfig.randomId(), this.layout);
        this.order = [extra, ...this.symbols.slice(0, rows)]
        this.landing = null;
        this.scroll = { offset: 0 };
        this.setBlur(on);
        this.spinning = on;
        this.placeStrip();
        this.nextCell(0);
    }

    /**
     * Land this reel on `ids` (top row first). The reel keeps scrolling to the
     * next cell boundary, then drops the new column in (dropIn). onLanded runs
     * once the symbols have settled.
     */
    stopSpin(ids, onLanded) {
        if (!this.spinning) {            // not moving: just show the result
            this.show(ids, "main", this.symbolConfig);
            this.setBlur(false);
            onLanded?.();
            return;
        }
        this.landing = { ids, onLanded };
    }

    /**
     * Called on a cell boundary, when the visible symbols sit exactly in their
     * rows. The new column (its own row count, 2-7) is stacked right above the
     * window; both stacks move down together at spin speed, so the old symbols
     * leave at the bottom as the new ones arrive. A small overshoot, then it
     * settles back up.
     */
    dropIn(overflow) {
        const { ids, onLanded } = this.landing;
        const H = MAIN_WINDOW.height;
        const top = MAIN_WINDOW.top;
        const leaving = this.order.slice(1);          // the visible column
        this.order[0].visible = false;                // the spare above the window

        const oldCellH = this.cellH;
        const rows = ids.length;
        this.layout.setRows(rows, this.reelType);
        const newCellH = H / rows;

        // new symbols come from the pool (it grows if the old and new columns need more)
        const free = this.symbols.filter((s) => !leaving.includes(s));
        while (free.length < rows) {
            const extra = this.addChild(new Symbol(this.symbolConfig));
            this.symbols.push(extra);
            free.push(extra);
        }
        const arriving = free.slice(0, rows);
        arriving.forEach((sym, i) => {
            sym.visible = true;
            sym.setSymbol(ids[i], this.layout);
            sym.artBlur(true);
        });

        const oldY = leaving.map((_, i) => top + oldCellH * (i + 0.5));
        const newY = arriving.map((_, i) => top - H + newCellH * (i + 0.5));
        this.drop = { y: 0 };
        const place = () => {
            leaving.forEach((sym, i) => (sym.y = oldY[i] + this.drop.y));
            arriving.forEach((sym, i) => (sym.y = newY[i] + this.drop.y));
        };
        const bounce = Math.min(REEL_LAND.bounceMax, newCellH * REEL_LAND.bounce);

        const fall = this.tweens.to(this.drop, { y: H + bounce }, {
            duration: (H + bounce) / this.speed,
            ease: Easing.linear,
            onUpdate: place,
            onComplete: () => {
                place();
                leaving.forEach((sym) => (sym.visible = false));
                arriving.forEach((sym) => sym.artBlur(false));   // sharp as it hits the bottom
                sound.play("reelStop");
                this.tweens.to(this.drop, { y: H }, {
                    duration: REEL_LAND.settleMs,
                    ease: Easing.sineInOut,
                    onUpdate: place,
                    onComplete: () => this.finishLanding(arriving, ids, onLanded),
                });
            },
        });
        if (overflow > 0) fall.update(overflow);       // carry the rest of this frame
    }

    finishLanding(arriving, ids, onLanded) {
        // the landed symbols become rows 0..n-1 of the pool, as show() expects
        this.symbols = [...arriving, ...this.symbols.filter((s) => !arriving.includes(s))];
        this.symbols.slice(arriving.length).forEach((s) => (s.visible = false));
        this.spinning = false;
        this.landing = null;
        this.drop = null;
        this.show(ids, "main", this.symbolConfig);
        this.setBlur(false);
        onLanded?.();
    }

    /**
     * Tumble (after the winners have popped out): every symbol falls to its new
     * row. sources[j] = the old row whose symbol ends in row j, or -1 for a
     * symbol that comes in from above (a new one, or the top cell falling in).
     * The row count doesn't change. Resolves when everything has landed.
     */
    tumble(finalIds, sources) {
        const rows = finalIds.length;
        const cellH = MAIN_WINDOW.height / rows;
        const top = MAIN_WINDOW.top;
        const kept = sources.filter((s) => s >= 0).map((s) => this.symbols[s]);
        const free = this.symbols.filter((s) => !kept.includes(s));   // popped winners and spares
        const fromAbove = sources.filter((s) => s < 0).length;

        const finals = finalIds.map((id, j) => {
            const targetY = top + cellH * (j + 0.5);
            if (sources[j] >= 0) {
                const sym = this.symbols[sources[j]];
                return { sym, startY: sym.y, targetY };
            }
            let sym = free.shift();
            if (!sym) {
                sym = this.addChild(new Symbol(this.symbolConfig));
                this.symbols.push(sym);
            }
            sym.setSymbol(id, this.layout);
            sym.artBlur(false);   // a tumble falls slowly: sharp art (spares may still be blurred)
            sym.visible = true;
            // new symbols wait stacked just above the window, in their final order
            return { sym, startY: targetY - fromAbove * cellH, targetY };
        });

        let landedSound = false;
        return new Promise((resolve) => {
            let left = finals.length;
            const done = () => {
                if (--left > 0) return;
                const landed = finals.map((f) => f.sym);
                this.symbols = [...landed, ...this.symbols.filter((s) => !landed.includes(s))];
                this.show(finalIds, "main", this.symbolConfig);
                resolve();
            };
            finals.forEach(({ sym, startY, targetY }, j) => {
                sym.y = startY;
                const fall = targetY - startY;
                if (fall < 0.5) return done();
                const { fallMsPerSqrtPx, hop, hopMs } = REEL_LAND.tumble;
                this.tweens.to(sym, { y: targetY }, {
                    duration: Math.sqrt(fall) * fallMsPerSqrtPx,   // like gravity: longer falls take longer, but not linearly
                    delay: (rows - 1 - j) * REEL_LAND.tumble.rowDelayMs, // the bottom ones start first
                    ease: Easing.quadIn,
                    onComplete: () => {
                        if (!landedSound) {   // once per reel, as its first symbol lands
                            landedSound = true;
                            sound.play("tumbleLand");
                        }
                        // small hop where it lands
                        this.tweens.to(sym, { y: targetY - hop }, {
                            duration: hopMs, ease: Easing.quadOut,
                            onComplete: () => this.tweens.to(sym, { y: targetY }, {
                                duration: hopMs, ease: Easing.quadIn, onComplete: done,
                            }),
                        });
                    },
                });
            });
        });
    }

    /**
     * Hyper speed: no spinning strip. The column on screen falls out through
     * the bottom of the window (bottom symbol first). Resolves when it's gone.
     */
    fallOut() {
        const { outMs, rowDelayMs } = REEL_LAND.hyper;
        const H = MAIN_WINDOW.height;
        const shown = this.symbols.filter((s) => s.visible);
        this.spinning = false;
        this.landing = null;
        if (!shown.length) return Promise.resolve();
        return new Promise((resolve) => {
            let left = shown.length;
            [...shown].sort((a, b) => b.y - a.y).forEach((sym, k) => {
                this.tweens.killTweensOf(sym);
                sym.stopWin();
                this.tweens.to(sym, { y: sym.y + H + 40 }, {
                    duration: outMs,
                    delay: k * rowDelayMs,
                    ease: Easing.quadIn,
                    onComplete: () => {
                        sym.visible = false;
                        if (--left === 0) resolve();
                    },
                });
            });
        });
    }

    /**
     * Hyper speed: the new column (its own row count) drops in from above the
     * window, bottom symbol first, with a small hop. Resolves when settled.
     */
    fallIn(ids) {
        const { inMs, rowDelayMs } = REEL_LAND.hyper;
        const { hop, hopMs } = REEL_LAND.tumble;
        const H = MAIN_WINDOW.height;
        this.show(ids, "main", this.symbolConfig);   // rows, symbols and their final places
        const rows = ids.length;
        const landed = this.symbols.slice(0, rows);
        return new Promise((resolve) => {
            let left = rows;
            landed.forEach((sym, j) => {
                const targetY = sym.y;
                sym.y = targetY - H;
                this.tweens.to(sym, { y: targetY }, {
                    duration: inMs,
                    delay: (rows - 1 - j) * rowDelayMs,
                    ease: Easing.quadIn,
                    onComplete: () => {
                        if (j === rows - 1) sound.play("reelStop");
                        this.tweens.to(sym, { y: targetY - hop }, {
                            duration: hopMs, ease: Easing.quadOut,
                            onComplete: () => this.tweens.to(sym, { y: targetY }, {
                                duration: hopMs, ease: Easing.quadIn,
                                onComplete: () => { if (--left === 0) resolve(); },
                            }),
                        });
                    },
                });
            });
        });
    }

    /** stop at once (failed spin): no animation, show `ids` */
    snapTo(ids) {
        if (this.scroll) this.tweens.killTweensOf(this.scroll);
        this.symbols.forEach((sym) => this.tweens.killTweensOf(sym));   // a hyper fall in progress
        if (this.drop) this.tweens.killTweensOf(this.drop);
        this.spinning = false;
        this.landing = null;
        this.drop = null;
        this.symbols.forEach((s) => (s.visible = false));
        this.show(ids, "main", this.symbolConfig);
        this.setBlur(false);
    }

    placeStrip() {
        const firstY = MAIN_WINDOW.top - this.cellH / 2;
        this.order.forEach((sym, i) => {
            sym.y = firstY + i * this.cellH + this.scroll.offset;
        });
    }
    nextCell(overflow) {
        this.scroll.offset = 0;
        const tween = this.tweens.to(this.scroll, { offset: this.cellH }, {
            duration: this.cellH / this.speed,
            ease: Easing.linear,
            onUpdate: () => this.placeStrip(),
            onComplete: (t) => {
                // the bottom symbol is now fully below the window: reuse it on top
                const out = this.order.pop();
                out.setSymbol(this.symbolConfig.randomId(), this.layout);   // stays blurred
                this.order.unshift(out);
                if (this.landing) this.dropIn(t.overflow);
                else if (this.spinning) this.nextCell(t.overflow);
            },
        });
        if (overflow > 0) tween.update(overflow);           // carry the rest of this frame
    }

    setBlur(on) {
        this.symbols.forEach(element => {
            element.artBlur(on);
        });
    }

    update(dt) {

    }
}