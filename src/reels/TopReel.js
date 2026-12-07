import { Container, Sprite } from "pixi.js";
import { TOP_WINDOW } from "./reelConfig";
import Symbol from "./Symbol";
import { Easing } from "../tween/Easing";
import { sound } from "../audio/sound";

export default class TopReel extends Container {
    constructor(symbolConfig, tweens) {
        super();
        this.symbolConfig = symbolConfig;
        this.tweens = tweens;
        this.blurred = false;
        this.layout = { size: TOP_WINDOW.size };
        this.y = TOP_WINDOW.top + TOP_WINDOW.height / 2;
        this.cells = [];
        for (let index = 0; index < TOP_WINDOW.cells; index++) {
            this.cells.push(this.addChild(new Symbol(symbolConfig)));
        }
    }

    cellX(i) {
        return TOP_WINDOW.firstCenter + i * TOP_WINDOW.pitch;
    }

    show(ids) {
        for (let index = 0; index < this.cells.length; index++) {
            const element = this.cells[index];
            element.setSymbol(ids[index], this.layout);
            element.x = this.cellX(index);
        }
    }

    /**
     * Tumble, one top cell: the symbol in it (if it wasn't removed) falls down
     * out of the window into the reel below, and `id` drops in from above.
     */
    tumbleCell(i, id, oldFalls) {
        const cell = this.cells[i];
        const H = TOP_WINDOW.height;
        return new Promise((resolve) => {
            const dropIn = () => {
                cell.setSymbol(id, this.layout);
                cell.visible = true;
                cell.y = -H;
                this.tweens.to(cell, { y: 0 }, {
                    duration: Math.sqrt(H) * 16,
                    ease: Easing.quadIn,
                    onComplete: resolve,
                });
            };
            if (!oldFalls) return dropIn();
            this.tweens.to(cell, { y: H }, { duration: Math.sqrt(H) * 16, ease: Easing.quadIn, onComplete: dropIn });
        });
    }

    /** slide `sym` to x = targetX with a small overshoot; resolves when it's there */
    slideTo(sym, targetX, delay = 0) {
        const distance = Math.abs(sym.x - targetX);
        if (distance < 0.5) return Promise.resolve();
        const OVERSHOOT = 12;   // px past the cell before settling back
        return new Promise((resolve) => {
            this.tweens.to(sym, { x: targetX - OVERSHOOT }, {
                duration: Math.sqrt(distance) * 16,   // like the reels' fall: longer moves take a bit longer
                delay,
                ease: Easing.quadIn,
                onComplete: () => this.tweens.to(sym, { x: targetX }, {
                    duration: 90, ease: Easing.sineInOut, onComplete: resolve,
                }),
            });
        });
    }

    /**
     * Tumble step 1: the winners have popped out; the cells left (`keptIdx`,
     * old cell indexes, left to right) shift LEFT into cells 0, 1, ...
     * Afterwards cells[0..kept-1] are the survivors and the rest are the popped
     * (hidden) cells, waiting for fillRight.
     */
    shiftLeft(keptIdx) {
        const kept = keptIdx.map((i) => this.cells[i]);
        const popped = this.cells.filter((s) => !kept.includes(s));
        this.cells = [...kept, ...popped];
        // the survivors are drawn above the empty frames they slide over
        kept.forEach((sym) => this.addChild(sym));
        const DELAY = 40;   // each one starts a little after the one on its left
        return Promise.all([
            ...kept.map((sym, i) => this.slideTo(sym, this.cellX(i), i * DELAY)),
            // the empty frames move to the free cells on the right, where fillRight fills them
            ...popped.map((sym, k) => this.slideTo(sym, this.cellX(kept.length + k), 0)),
        ]);
    }

    /**
     * Tumble step 2 (the server's next board is in): the new symbols come in from
     * the RIGHT into the empty cells `keptCount` .. 3.
     * finalIds = all 4 top cells after the tumble, left to right.
     */
    fillRight(finalIds, keptCount) {
        const count = finalIds.length - keptCount;
        const DELAY = 40;
        const jobs = [];
        for (let i = keptCount; i < finalIds.length; i++) {
            const sym = this.cells[i];
            this.tweens.killTweensOf(sym);
            sym.setSymbol(finalIds[i], this.layout);
            sym.visible = true;
            sym.alpha = 1;
            sym.scale.set(1);
            sym.y = 0;
            // the new ones wait in a row just right of the window, in their final order
            sym.x = this.cellX(i) + count * TOP_WINDOW.pitch;
            jobs.push(this.slideTo(sym, this.cellX(i), (i - keptCount) * DELAY));
        }
        return Promise.all(jobs).then(() => this.show(finalIds));
    }

    /** stop at once (failed spin): no animation, show `ids` in place */
    snapTo(ids) {
        this.pendingLand = null;
        this.outDone = true;
        this.cells.forEach((sym) => {
            this.tweens.killTweensOf(sym);
            sym.visible = true;
            sym.y = 0;
        });
        this.show(ids);
        this.setBlur(false);
    }

    setBlur(on) {
        if (this.blurred === on) return;
        this.blurred = on;
        this.cells.forEach(element => {
            element.artBlur(this.blurred);
        });
    }
    land(ids, speed = 0, onLanded) {
        if (!this.outDone) {
            this.pendingLand = () => this.land(ids, speed, onLanded)
            return;
        }
        this.pendingLand = null;
        const distance = TOP_WINDOW.cells * TOP_WINDOW.pitch;
        const OVERSHOOT = 30;
        const SETTLE_MS = 150;
        const GAP = 40;   // ms between one symbol and the next coming in (was 120: felt too slow)
        const duration = (distance + OVERSHOOT) / speed;

        this.cells.forEach((sym, i) => {
            this.tweens.killTweensOf(sym);
            sym.setSymbol(ids[i], this.layout);
            // sym.artBlur(true);
            sym.visible = true;
            sym.x = this.cellX(i) + distance;


            this.tweens.to(sym, { x: this.cellX(i) - OVERSHOOT }, {
                duration,
                delay: i * GAP,
                ease: Easing.quadIn,
                onComplete: () => {
                    if (i === this.cells.length - 1) sound.play("reelStop");   // the top row is in
                    this.tweens.to(sym, { x: this.cellX(i) }, {
                        duration: SETTLE_MS,
                        ease: Easing.sineInOut,
                        onComplete: () => {
                            if (i === this.cells.length - 1) {
                                // this.blurred = false;
                                onLanded?.();
                            }
                        }
                    })
                }
            })
        });

    }

    spinOut(speed) {
        const distance = TOP_WINDOW.cells * TOP_WINDOW.pitch;
        this.outDone = false;
        const WIND_UP = 60;          // px it moves right first
        const WIND_UP_MS = 120;
        const duration = (distance + WIND_UP) / speed;
        // this.setBlur(true);
        this.cells.forEach((sym, i) => {
            this.tweens.killTweensOf(sym);
            this.tweens.to(sym, { x: this.cellX(i) + WIND_UP }, {
                duration: WIND_UP_MS,
                ease: Easing.linear,
                onUpdate: () => {
                },
                onComplete: () => {
                    this.tweens.to(sym, { x: this.cellX(i) - distance }, {
                        duration,
                        ease: Easing.quadIn,
                        onComplete: () => {
                            sym.visible = false;
                            if (i === this.cells.length - 1) {
                                this.outDone = true;
                                this.pendingLand?.();
                            }
                        },
                    });
                }
            })
        });
    }


}