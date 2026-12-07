import { BitmapText, Container, Point, Sprite } from "pixi.js";
import gsap from "gsap";
import { hasSymTex, symTex } from "../assets";
import { ART_SPINE, SPINE_FIT, SPINES } from "../spine/spineConfig";
import { createSpine } from "../spine/spineLoader";
import { ANTICIPATION } from "./reelConfig";

const SCATTER_ID = ANTICIPATION.scatter;   // "SC", the bell

export default class Symbol extends Container {
    constructor(config) {
        super();
        this.config = config;
        this.id = null;
        this.size = 0;
        this.blurred = false;
        this.symbolBG = this.addChild(new Sprite())
        this.symbolBG.anchor.set(0.5);
        this.art = this.addChild(new Sprite());
        this.art.anchor.set(0.5);
        // words drawn over the symbol (lotus multiplier, SCATTER on the bell).
        // While a win spine plays in the board's win layer, this moves into
        // that layer above the spine (playWin), so it is never hidden by it
        this.labels = this.addChild(new Container());
    }

    setSymbol(id, layout) {
        this.stopWin();
        this.setMultiplier(null);
        this.id = id;
        this.size = layout.size;
        this.scale.set(1);
        this.alpha = 1;
        gsap.killTweensOf(this.labels);
        this.labels.alpha = 1;
        this.labels.visible = true;
        this.refreshTextures();
        this.updateScatterLabel();
    }

    /** "SCATTER" across the bottom of the bell (the scatter symbol) */
    updateScatterLabel() {
        const isScatter = this.id === SCATTER_ID;
        if (!isScatter) {
            if (this.scatterLabel) this.scatterLabel.visible = false;
            return;
        }
        if (!this.scatterLabel) {
            this.scatterLabel = this.labels.addChildAt(new BitmapText({ text: "SCATTER", style: { fontFamily: "ElephantGold", fontSize: 56 } }), 0);
            this.scatterLabel.anchor.set(0.5);
        }
        const cellH = this.art.texture?.height || 120;
        const cellW = this.art.texture?.width || 120;
        const label = this.scatterLabel;
        label.scale.set(1);
        // fits the cell's width, smaller cells (more rows) get smaller words
        label.scale.set(Math.min(cellH / 190, (cellW * 0.86) / (label.width || 1)));
        label.y = cellH * 0.33;
        label.visible = true;
    }

    /**
     * The lotus wild's multiplier (server wd_values_list): "x2", "x3"... on the
     * symbol, bottom centre. null / 1 = none. Gone when the symbol changes.
     */
    setMultiplier(value) {
        this.multiplier = value > 1 ? value : null;
        if (!this.multiplier) {
            if (this.badge) this.badge.visible = false;
            return;
        }
        if (!this.badge) {
            this.badge = this.labels.addChild(new BitmapText({ text: "", style: { fontFamily: "ElephantNumbers", fontSize: 60 } }));
            this.badge.anchor.set(0.5);
        }
        this.badge.text = `x${this.multiplier}`;
        // smaller cells (more rows) get a smaller badge, low in the cell
        const cellH = this.art.texture?.height || 120;
        this.badge.scale.set(Math.min(1, cellH / 200));
        this.badge.y = cellH * 0.28;
        this.badge.visible = true;
        gsap.fromTo(this.badge.scale, { x: 0, y: 0 }, { x: this.badge.scale.x, y: this.badge.scale.y, duration: 0.35, ease: "back.out(3)" });
    }

    /**
     * Win: plays this symbol's spine (box<size> win animation, looping).
     * While the spines are still loading, the symbol pulses instead.
     * layer: where the spine is drawn. The board passes its win layer, which has
     * no mask, so spines bigger than their cell aren't cut by the reel window.
     * Without one the spine is a child of the symbol (and clipped with it).
     */
    playWin(layer = null) {
        this.stopWin();
        const art = this.config.get(this.id)?.art;
        const key = ART_SPINE[art];
        const def = SPINES[key];
        const spine = def ? createSpine(key) : null;
        const name = def?.win(this.size);
        if (spine && name && spine.skeleton.data.findAnimation(name)) {
            const fit = SPINE_FIT[key]?.[this.size] ?? { x: 0, y: 0, s: 1 };
            const scale = fit.s * (def.scale ?? 1);
            if (layer) {
                // the symbol's spot (plus the fit offset) in the layer's coordinates
                const at = layer.toLocal(this.toGlobal(new Point(fit.x, fit.y)));
                const zoom = this.worldTransform.a / (layer.worldTransform.a || 1);
                spine.position.copyFrom(at);
                spine.scale.set(scale * zoom);
            } else {
                spine.position.set(fit.x, fit.y);
                spine.scale.set(scale);
            }
            if (def.hideAdditive) {
                // after each animation update, before drawing: additive layers invisible
                const additive = spine.skeleton.slots.filter((slot) => slot.data.blendMode !== 0);
                spine.afterUpdateWorldTransforms = () => additive.forEach((slot) => {
                    for (const pose of [slot.pose, slot.appliedPose]) if (pose?.color) pose.color.a = 0;
                });
            }
            (layer ?? this).addChild(spine);
            spine.state.setAnimation(0, name, true);
            // the multiplier / SCATTER words above the spine
            if (layer) {
                const at = layer.toLocal(this.toGlobal(new Point(0, 0)));
                const zoom = this.worldTransform.a / (layer.worldTransform.a || 1);
                this.labels.position.copyFrom(at);
                this.labels.scale.set(zoom);
                layer.addChild(this.labels);
            } else {
                this.addChild(this.labels);
            }
            this.winSpine = spine;
            if (def.cover === "all") this.symbolBG.visible = false;
            if (def.cover !== "none") this.art.visible = false;
            return;
        }
        if (spine) {
            spine.destroy();
        }
        // fallback: a soft pulse
        this.winPulse = gsap.fromTo(this.scale, { x: 1, y: 1 }, {
            x: 1.08, y: 1.08, duration: 0.35, ease: "sine.inOut", yoyo: true, repeat: -1,
        });
    }

    stopWin() {
        if (this.labels.parent !== this) {
            this.labels.position.set(0, 0);
            this.labels.scale.set(1);
            this.addChild(this.labels);   // back on the symbol, on top
        }
        if (this.winSpine) {
            this.winSpine.destroy();
            this.winSpine = null;
        }
        if (this.winPulse) {
            this.winPulse.kill();
            this.winPulse = null;
            this.scale.set(1);
        }
        this.symbolBG.visible = this.id ? this.config.bgFrame(this.id, this.size) !== null : true;
        this.art.visible = true;
    }

    /**
     * tumble: the winning symbol's ART shrinks and fades away (resolves when gone).
     * The frame (symbolBG) stays in the cell, empty, until the cell is reused.
     */
    popOut(seconds = 0.25) {
        this.stopWin();
        const art = this.art;
        const sx = art.scale.x, sy = art.scale.y;   // the art's fit scale (not 1)
        const labels = this.labels;
        gsap.to(labels, { alpha: 0, duration: seconds, onComplete: () => { labels.visible = false; labels.alpha = 1; } });
        return new Promise((resolve) => {
            gsap.to(art.scale, { x: sx * 0.2, y: sy * 0.2, duration: seconds, ease: "back.in(2)" });
            gsap.to(art, {
                alpha: 0, duration: seconds, ease: "power1.in",
                onComplete: () => {
                    art.visible = false;   // setSymbol / stopWin show it again
                    art.alpha = 1;
                    art.scale.set(sx, sy);
                    resolve();
                },
            });
        });
    }
    artBlur(on) {
        if (this.blurred === on) return;
        this.blurred = on;
        this.refreshTextures();
    }
    refreshTextures() {
        if (!this.id) return;
        const bg = this.config.bgFrame(this.id, this.size);
        this.symbolBG.visible = bg !== null;
        if (bg) {
            const bgBlur = this.blurred ? this.config.bgBlurFrame(this.id, this.size) : null;
            this.symbolBG.texture = symTex(hasSymTex(bgBlur) ? bgBlur : bg);
        }
        const sharp = this.config.artFrame(this.id, this.size);
        const blur = this.blurred ? this.config.artBlur(this.id, this.size) : null;
        const name = hasSymTex(blur) ? blur : sharp;
        const fit = this.config.artFit(name);
        this.art.texture = symTex(name)
        this.art.position.set(fit.x, fit.y);
        this.art.scale.set(fit.sx, fit.sy);
    }
}