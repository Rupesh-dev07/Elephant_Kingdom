import { Assets, Texture } from "pixi.js";
import { assetUrl } from "./utils/assetUrl.js";
import { bootTiming } from "./utils/bootTiming.js";

export const FONT = { serif: "GrandSerif", sans: "GrandSans" };

const ATLAS = "/assets/spritesheets/Elephant_Kingdom_Json-0.json";
const SYMBOL_BG_ATLAS = "/assets/spritesheets/symbol_bg/Back Blue Frames.json";
const SYMBOL_ATLAS = "/assets/spritesheets/symbols/Symbol_Json_Hash-0.json";
const IMAGES = {
  reelBgTop: "/assets/sprites/background/1.jpg",   // behind the top row (963×187)
  reelBgMain: "/assets/sprites/background/2.jpg",  // behind the 6 main reels (1436×734)
  // free spins (hud.js); small, so they come with the first screen
  tumbleWinBox: "/assets/sprites/tumble_win_box.png", // 405×169: the round's win, in the logo's place
  freeGameLeft: "/assets/sprites/free_game_left.png", // 194×272: free spins left
  // "select-glow": "/assets/sprites/buy_spin_bg_light.png",
  // coin: "/assets/sprites/coin.png", // big win coin shower
};
// TEST: loose blurred card frames (same size as the sharp ones). They replace the
// sheet's "Back Blue Frame_N_blur" frames. Delete this and its two uses below to
// go back to the spritesheet versions.
const BG_BLUR_TEST = Array.from(
  { length: 6 },
  (_, i) => `/assets/spritesheets/symbol_bg/Back Blue Frame_${i + 1}.png`,
);
// Only the fonts the game draws with. The Grand* bitmap fonts and the two TTFs
// (FONT.serif / FONT.sans) are used only by ui/celebrations.js, which the game
// does not load yet: add them back here when celebrations are switched on.
const BITMAP_FONTS = ["ElephantGold", "ElephantNumbers", "ElephantSilver", "ElephantWhite", "ElephantBody"];
export const BACKGROUND = {
  landscape: "/assets/sprites/background/Bg1.webp",
  portrait: "/assets/sprites/background/Bg.webp",
};

/**
 * Bitmap font letters are drawn big (72-170 px) and shown much smaller. Without
 * mipmaps the GPU skips pixels when shrinking, so the edges go jagged and
 * shimmer. Must run before the font is first drawn (mip levels are set on upload).
 */
function smoothFont(font) {
  for (const page of font.pages ?? []) {
    const source = page.texture.source;
    source.autoGenerateMipmaps = true;
    source.style.mipmapFilter = "linear";
    source.style.maxAnisotropy = 4;
  }
  return font;
}

let frames = {};
let symbolFrames = {};
let symbolFramesLower = {};
/** a load timed as one start-up stage (bootTiming, dev only) */
const timed = (label, promise) => {
  const done = bootTiming.start(label);
  return promise.then((value) => {
    done();
    return value;
  });
};

let loadingAll = null;
/** the game's assets for the first playable screen; loads once (later calls get the same promise) */
export function loadAssets() {
  loadingAll ??= loadAll();
  return loadingAll;
}

async function loadAll() {
  const [atlas, symbolBgSheet, symbolSheet] = await Promise.all([
    timed("asset: UI atlas (4 pages)", Assets.load(assetUrl(ATLAS))),
    timed("asset: symbol frames atlas", Assets.load(assetUrl(SYMBOL_BG_ATLAS))),
    timed("asset: symbols atlas (2 pages)", Assets.load(assetUrl(SYMBOL_ATLAS))),
    timed("asset: backgrounds", Promise.all([Assets.load(assetUrl(BACKGROUND.landscape)), Assets.load(assetUrl(BACKGROUND.portrait))])),
    timed("asset: single images", Promise.all(Object.values(IMAGES).map((path) => Assets.load(assetUrl(path))))),
    timed("asset: blur frames", Promise.all(BG_BLUR_TEST.map((path) => Assets.load(assetUrl(path))))),
    timed("asset: bitmap fonts", Promise.all(BITMAP_FONTS.map((name) => Assets.load(assetUrl(`/assets/fonts/bitmap/${name}.fnt`)).then(smoothFont)))),
  ]);
  // page 0 + the pages Pixi loaded from its related_multi_packs
  for (const sheet of [atlas, ...(atlas.linkedSheets ?? [])]) Object.assign(frames, sheet.textures);
  symbolFrames = { ...symbolBgSheet.textures };
  for (const sheet of [symbolSheet, ...(symbolSheet.linkedSheets ?? [])]) {
    Object.assign(symbolFrames, sheet.textures);
  }
  BG_BLUR_TEST.forEach((path, i) => {
    symbolFrames[`Back Blue Frame_${i + 1}_blur.png`] = Assets.get(assetUrl(path));
  });
  symbolFramesLower = Object.fromEntries(
    Object.entries(symbolFrames).map(([k, t]) => [k.toLowerCase(), t]),
  );

}
export function tex(name) {
  const frame = frames[`${name}.png`];
  return frame ?? Texture.WHITE;
}
export function symTex(name) {
  const frame = symbolFrames[`${name}.png`] ?? symbolFramesLower[`${name}.png`.toLowerCase()];
  return frame ?? Texture.WHITE;
}

export function hasSymTex(name) {
  return !!(symbolFrames[`${name}.png`] ?? symbolFramesLower[`${name}.png`.toLowerCase()]);
}

export function image(name) {
  const texture = IMAGES[name] && Assets.get(assetUrl(IMAGES[name]));
  return texture ?? Texture.WHITE;
}


export const backgroundTexture = (orientation) =>
  Assets.get(assetUrl(BACKGROUND[orientation]));
