import { ART_FIT, SYMBOLS } from "./reelConfig";

const SIZE_LETTERS = ["1", "2", "3", "4", "5", "6"];
const NO_FIT = { sx: 1, sy: 1, x: 0, y: 0 };
const ART_SUFFIX = ["", "a", "b", "c", "d", "e"];
export class SymbolConfig {
    constructor(defs = SYMBOLS) {
        this.defs = defs;
        this.ids = Object.keys(defs);
    }

    get(id) {
        const def = this.defs[id];
        if (!def) console.error("Symbol id is not available in config : ", id);
        return def;
    }

    bgFrame(id, size) {
        const frame = this.get(id).frame;
        return frame ? `${frame}_${size}` : null;
    }
    hasFrame(id) {
        return this.get(id).frame != null;
    }
    randomId() {
        return this.ids[Math.floor(Math.random() * (this.ids.length))];
    }
    artFrame(id, size) {
        return this.get(id).art + ART_SUFFIX[size - 1];
    }

    artFit(frameName) {
        return { ...NO_FIT, ...ART_FIT[frameName] };
    }
    artBlur(id, size) {
        return `${this.get(id).art}${ART_SUFFIX[size - 1]} blur`
    }
    bgBlurFrame(id, size) {
        const frame = this.get(id).frame;
        return frame ? `${frame}_${size}_blur` : null;   // sheet names: "Back Blue Frame_3_blur"
    }
}

export const symbolConfig = new SymbolConfig();