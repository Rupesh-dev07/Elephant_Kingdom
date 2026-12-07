// One shared black layer for full-screen moments (the free spins screen
// change, big wins). Each user takes a claim and releases it when done:
//
//   const release = overlay.acquire("bigWin", { alpha: 0.75 });
//   ...
//   release();             // fades out once nobody else holds it
//
// There is only ever one layer: several claims at once share it (the
// darkest alpha wins), so overlays can't stack, and it can't stay black
// after everyone has released. It sits at the bottom of its parent layer,
// so whatever the claimer adds to that layer afterwards draws over it.
// While visible it takes taps, so nothing underneath can be pressed.
import { Graphics } from "pixi.js";
import gsap from "gsap";

export function createOverlay(layer) {
    const shade = layer.addChildAt(new Graphics(), 0);
    shade.label = "overlay";
    shade.visible = false;
    shade.alpha = 0;
    shade.eventMode = "static";   // swallows taps while showing
    const claims = new Map();     // owner -> alpha
    let size = { width: 1920, height: 1080 };

    const draw = () => {
        // a margin past the edges: no seam while the screen resizes
        shade.clear().rect(-200, -200, size.width + 400, size.height + 400).fill(0x000000);
    };
    draw();

    const update = (seconds) => {
        const target = claims.size ? Math.max(...claims.values()) : 0;
        gsap.killTweensOf(shade);
        if (target > 0) shade.visible = true;
        gsap.to(shade, {
            alpha: target,
            duration: seconds,
            ease: "power1.out",
            onComplete: () => {
                if (!claims.size) shade.visible = false;
            },
        });
    };

    return {
        /** shows the layer (or keeps it) for `owner`; returns the release function */
        acquire(owner, { alpha = 0.8, fade = 0.25 } = {}) {
            const claim = { owner };   // its own key: an old release can't drop a newer claim
            claims.set(claim, alpha);
            update(fade);
            return (releaseFade = fade) => {
                if (!claims.delete(claim)) return;   // already released
                update(releaseFade);
            };
        },
        /** the design size changed (rotation): cover the new screen */
        resize(width, height) {
            size = { width, height };
            draw();
        },
        get active() {
            return claims.size > 0;
        },
        destroy() {
            gsap.killTweensOf(shade);
            claims.clear();
            shade.destroy();
        },
    };
}
