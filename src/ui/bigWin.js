// NICE! / MEGA! / SUPERB! / SENSATIONAL! (and JACKPOT!) for a big win.
// Ported from The Grand Library's celebrations.showBigWin, on this game's
// spines (Winnings_spine), fonts and sounds, over the shared black overlay.
//
//   const bigWin = createBigWin({ layer, overlay, size })
//   await bigWin.show(winCents, betCents)   // resolves at once for a small win
//
// The win picks the tiers it reaches (BIG_WIN.tiers, x total bet). The amount
// counts up through each: entering a tier plays its <id>_Start then <id>_Loop.
// Tap once: straight to the last tier and the full amount. Tap again (or after
// BIG_WIN.holdSeconds): <id>_End plays and it closes. A win of
// BIG_WIN.jackpot.from x bet or more shows the jackpot title instead.
import { BitmapText, Container, Graphics } from "pixi.js";
import gsap from "gsap";
import { BIG_WIN } from "../config/uiConfig.js";
import { createSpine, ensureSpine } from "../spine/spineLoader.js";
import { sound } from "../audio/sound.js";
import { money } from "./store.js";

export function createBigWin({ layer, overlay, size }) {
    let current = null;   // the one showing (only one at a time)

    function show(cents, betCents) {
        if (!(betCents > 0) || !(cents > 0)) return Promise.resolve();
        const jackpot = cents >= betCents * BIG_WIN.jackpot.from;
        const tiers = BIG_WIN.tiers.filter((t) => cents >= betCents * t.from);
        if (!jackpot && !tiers.length) return Promise.resolve();
        current?.finish();   // never two at once
        return ensureSpine(jackpot ? "jackpot" : "bigWin").then((ok) => {
            if (!ok) return;   // the spine failed to load: no celebration, the game goes on
            return play(cents, betCents, jackpot, tiers);
        });
    }

    function play(cents, betCents, jackpot, tiers) {
        return new Promise((resolve) => {
            const release = overlay.acquire("bigWin", { alpha: BIG_WIN.overlayAlpha, fade: 0.3 });
            const root = layer.addChild(new Container());
            const place = () => {
                const { width, height, landscape } = size();
                const at = BIG_WIN.spine[landscape ? "landscape" : "portrait"];
                root.position.set(width / 2, height / 2);
                root.scale.set(at.scale);
            };
            place();

            // taps anywhere: skip, then close
            const hit = root.addChild(new Graphics().rect(-4000, -4000, 8000, 8000).fill({ color: 0, alpha: 0.001 }));
            hit.eventMode = "static";
            hit.cursor = "pointer";

            // coin bursts (spine "coin") behind the title, more for each tier
            const coins = root.addChild(new Container());
            const coinsReady = ensureSpine("coin");
            const addCoins = (target) => coinsReady.then((ok) => {
                if (!ok || coins.destroyed) return;
                const { area } = BIG_WIN.coinSpines;
                while (coins.children.length < target) {
                    const coin = createSpine("coin");
                    if (!coin) return;
                    coin.position.set((Math.random() - 0.5) * area.width, (Math.random() - 0.5) * area.height + BIG_WIN.coinSpines.y);
                    coin.scale.set(BIG_WIN.coinSpines.scale * (0.8 + Math.random() * 0.4));
                    coins.addChild(coin);
                    const entry = coin.state.setAnimation(0, "all_animations", true);
                    entry.trackTime = Math.random() * 2;   // out of step with each other
                }
            });
            const coinsFor = (t) => Math.max(1, Math.round(t.coins / BIG_WIN.coinSpines.perCoins));

            const spine = root.addChild(createSpine(jackpot ? "jackpot" : "bigWin"));
            spine.y = BIG_WIN.spineY;
            const amount = root.addChild(new BitmapText({ text: money(0), style: { fontFamily: "ElephantNumbers", fontSize: BIG_WIN.amountSize } }));
            amount.anchor.set(0.5);
            const amountY = (id) => BIG_WIN.spineY + (BIG_WIN.titleBottom[id] ?? 0) + BIG_WIN.amountGap + BIG_WIN.amountSize / 2;

            const counter = { value: 0 };
            const showAmount = (value) => {
                if (!amount.destroyed) amount.text = money(Math.round(value));
            };
            const countLoop = sound.loop("bigWinCount");
            let tier = -1;
            let closing = false;
            let holdCall = null;
            let count = null;

            const finish = () => {
                if (root.destroyed) return;
                count?.kill();
                holdCall?.kill();
                countLoop.stop(0.2);
                gsap.killTweensOf([amount, amount.scale, root]);
                root.destroy({ children: true });
                release();
                current = null;
                resolve();
            };

            const close = () => {
                if (closing || root.destroyed) return;
                closing = true;
                count?.kill();
                holdCall?.kill();
                showAmount(cents);
                countLoop.stop(0.3);
                sound.play("bigWinEnd");
                gsap.to(amount, { alpha: 0, duration: 0.4 });
                if (jackpot) {
                    gsap.to(root, { alpha: 0, duration: 0.4, onComplete: finish });
                    return;
                }
                const entry = spine.state.setAnimation(0, `${tiers[tier].id}_End`, false);
                entry.listener = { complete: () => gsap.to(root, { alpha: 0, duration: 0.25, onComplete: finish }) };
            };

            const hold = () => {
                showAmount(cents);
                countLoop.stop(0.2);
                holdCall = gsap.delayedCall(BIG_WIN.holdSeconds, close);
            };

            const enterTier = (i) => {
                if (spine.destroyed || i === tier) return;
                tier = i;
                const { id } = tiers[i];
                spine.state.setAnimation(0, `${id}_Start`, false);
                spine.state.addAnimation(0, `${id}_Loop`, true, 0);
                sound.play("bigWinSwitch");
                addCoins(coinsFor(tiers[i]));
                gsap.fromTo(amount.scale, { x: 1.25, y: 1.25 }, { x: 1, y: 1, duration: 0.35, ease: "back.out(2)" });
                gsap.to(amount, { y: amountY(id), duration: 0.3, ease: "power2.out" });
            };

            if (jackpot) {
                addCoins(coinsFor(BIG_WIN.tiers.at(-1)));
                spine.state.setAnimation(0, "jackpot", true);
                amount.y = amountY("jackpot");
                sound.play("bigWinSwitch");
                count = gsap.to(counter, { value: cents, duration: BIG_WIN.stageSeconds * 2, ease: "power1.out", onUpdate: () => showAmount(counter.value), onComplete: hold });
            } else {
                amount.y = amountY(tiers[0].id);
                const last = tiers.length - 1;
                // one stretch per tier: to the next tier's threshold (the last ends on the win)
                count = gsap.timeline({ onComplete: hold });
                tiers.forEach((t, i) => {
                    count.call(() => enterTier(i));
                    count.to(counter, {
                        value: i === last ? cents : tiers[i + 1].from * betCents,
                        duration: BIG_WIN.stageSeconds,
                        ease: i === last ? "power1.out" : "none",
                        onUpdate: () => showAmount(counter.value),
                    });
                });
            }

            hit.on("pointertap", () => {
                if (count?.isActive()) {
                    count.kill();
                    counter.value = cents;
                    if (!jackpot) enterTier(tiers.length - 1);
                    hold();
                } else {
                    close();
                }
            });

            root.alpha = 0;
            gsap.to(root, { alpha: 1, duration: 0.25 });
            current = { finish, place };
        });
    }

    return {
        show,
        /** rotation: keep the celebration centred on the new screen */
        layout: () => current?.place(),
        /** ends whatever is showing at once (no animation) */
        stop: () => current?.finish(),
    };
}
