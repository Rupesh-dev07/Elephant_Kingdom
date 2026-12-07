// Loads the spines in the background (none is needed for the first screen),
// and makes Spine instances from them. Each spine loads on its own: one that
// fails doesn't stop the others. Same idea as The Grand Library.
//
//   loadSpines()        starts loading every spine (once); resolves when all are settled
//   ensureSpine(key)    resolves true when `key` is ready (starts it if needed): a
//                       feature awaits this before it plays, so it never runs early
//   createSpine(key)    a new Spine, or null if `key` isn't loaded (yet)
import { Assets } from "pixi.js";
import { Spine } from "@esotericsoftware/spine-pixi-v8"; // also registers the spine loaders
import { assetUrl } from "../utils/assetUrl.js";
import { SPINES, spinePath } from "./spineConfig.js";

const dataAlias = (key) => `spine-${key}-data`;
const atlasAlias = (key) => `spine-${key}-atlas`;

const ready = new Set();
const loading = new Map();   // key -> promise<boolean>
let all = null;

function loadOne(key) {
    if (loading.has(key)) return loading.get(key);
    if (!SPINES[key]) return Promise.resolve(false);
    Assets.add({ alias: dataAlias(key), src: assetUrl(spinePath(key, "json")) });
    Assets.add({ alias: atlasAlias(key), src: assetUrl(spinePath(key, "atlas")) });
    const promise = Assets.load([dataAlias(key), atlasAlias(key)])
        .then(() => {
            ready.add(key);
            return true;
        })
        .catch((error) => {
            console.error(`[spines] "${key}" failed to load:`, error.message ?? error);
            return false;
        });
    loading.set(key, promise);
    return promise;
}

/** starts every spine; resolves (never rejects) when each has loaded or failed */
export function loadSpines() {
    if (!all) all = Promise.all(Object.keys(SPINES).map(loadOne));
    return all;
}

/** true once `key` is loaded; starts loading it if nothing has yet */
export const ensureSpine = (key) => (ready.has(key) ? Promise.resolve(true) : loadOne(key));

export const spineReady = (key) => ready.has(key);
/** every spine in (the symbol spines check this before playing) */
export const spinesReady = () => ready.size === Object.keys(SPINES).length;

/** a new Spine for `key`, or null while it isn't loaded */
export function createSpine(key) {
    if (!ready.has(key)) return null;
    return Spine.from({ skeleton: dataAlias(key), atlas: atlasAlias(key) });
}
