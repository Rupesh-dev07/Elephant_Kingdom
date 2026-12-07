// Clouds drifting across the sky, left to right, behind the game (over the
// background picture). Each cloud gets a random size, height, speed and
// transparency; the bigger (nearer) ones move a little faster. A cloud that
// leaves on the right comes back on the left with new random values.
import { Assets, Container, Sprite } from "pixi.js";
import { assetUrl } from "../utils/assetUrl.js";
import { CLOUDS } from "../config/uiConfig.js";

// loaded on its own, after the game is up: if it can't load, there are just no clouds
const CLOUD_IMAGE = "/assets/sprites/Cloud.png";   // 344×136

const rand = (min, max) => min + Math.random() * (max - min);

export function createClouds(parent, ticker) {
    const root = parent.addChild(new Container());
    root.label = "clouds";
    let texture = null;
    let clouds = [];
    let width = 0;
    let height = 0;
    let band = CLOUDS.landscape;
    let destroyed = false;

    Assets.load(assetUrl(CLOUD_IMAGE)).then((loaded) => {
        if (destroyed || !loaded) return;
        texture = loaded;
        clouds = Array.from({ length: CLOUDS.count }, () => {
            const sprite = root.addChild(new Sprite(texture));
            sprite.anchor.set(0.5);
            return sprite;
        });
        if (width) clouds.forEach((cloud) => reset(cloud, rand(-0.1, 1.1) * width));
        root.alpha = 0;   // fade in
        fadeIn = true;
    }).catch(() => {});   // no cloud picture: no clouds, the game carries on
    let fadeIn = false;

    /** new random values; x: where it starts (null = just off the left edge) */
    function reset(cloud, x = null) {
        const near = Math.random();   // 0 = far (small, slow, faint) .. 1 = near
        const scale = CLOUDS.scale[0] + near * (CLOUDS.scale[1] - CLOUDS.scale[0]);
        cloud.scale.set(scale * (Math.random() < 0.5 ? -1 : 1), scale);   // some flipped, for variety
        cloud.speed = (CLOUDS.speed[0] + near * (CLOUDS.speed[1] - CLOUDS.speed[0])) * rand(0.85, 1.15);
        cloud.alpha = rand(...CLOUDS.alpha);
        cloud.y = height * rand(band.top, band.bottom);
        const half = (texture.width * scale) / 2;
        cloud.x = x ?? -half - rand(0, width * 0.25);   // staggered so they don't arrive together
    }

    function tick({ deltaMS }) {
        const step = deltaMS / 1000;
        if (fadeIn) {
            root.alpha = Math.min(1, root.alpha + step);
            if (root.alpha >= 1) fadeIn = false;
        }
        for (const cloud of clouds) {
            cloud.x += cloud.speed * step;
            if (cloud.x - (texture.width * Math.abs(cloud.scale.x)) / 2 > width) reset(cloud);
        }
    }
    ticker.add(tick);

    return {
        /** the screen's design size and orientation: clouds spread over the sky again */
        layout(w, h, landscape) {
            width = w;
            height = h;
            band = landscape ? CLOUDS.landscape : CLOUDS.portrait;
            // on start (and rotation) they are already spread across the sky
            clouds.forEach((cloud) => reset(cloud, rand(-0.1, 1.1) * w));
        },
        destroy() {
            destroyed = true;
            ticker.remove(tick);
            root.destroy({ children: true });
        },
    };
}
