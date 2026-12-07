import { Application, BitmapText, Container, Point, Sprite } from "pixi.js";
import gsap from "gsap";
import { BACKGROUND, backgroundTexture, loadAssets } from "./assets.js";
import { assetUrl } from "./utils/assetUrl.js";
import { createHud } from "./ui/hud.js";
import { createPopups } from "./ui/popups.js";
import { store } from "./ui/store.js";
import { getScaleInfo } from "./utils/scaleManager.js";
import Board from "./reels/board.js";
import { TweenManager } from "./tween/TweenManager.js";
import { initGame, USE_MOCK } from "./api/gameApi.js";
import { hasSession } from "./api/session.js";
import { createSpinController } from "./ui/spinController.js";
import { createSpine, ensureSpine, loadSpines } from "./spine/spineLoader.js";
import { createOverlay } from "./ui/overlay.js";
import { createBigWin } from "./ui/bigWin.js";
import { createClouds } from "./ui/clouds.js";
import { bootTiming } from "./utils/bootTiming.js";
import { FEATURE_TRANSITION } from "./spine/spineConfig.js";
import { sound } from "./audio/sound.js";
// Start loading as soon as this module runs (same as The Grand Library), before
// React mounts and WebGL starts. bootGame's loadAssets() then reuses the cache.
//   1) the game's assets, sprite sheets (JSON hash) first: the game waits for these
//   2) the symbol win spines, at the same time but never waited for: they are
//      first needed at the first win (Symbol.playWin pulses until they're in).
//      Started second, so the browser sends their requests after the sheets'.
//   3) the sounds, the same way: not waited for (a sound that isn't in yet is
//      skipped). The music starts at the player's first tap (browser rule).
// Start-up, in stages (measured with bootTiming in `npm run dev`):
//   stage 1  index.html's loader (gif) shows at once, before any of this runs
//   stage 2  what the first playable screen needs: the atlases (UI, symbols),
//            backgrounds, fonts, small images. The game waits for these.
//            The backend /init runs AT THE SAME TIME (it used to start only
//            after the assets and the renderer: ~270 ms added on top).
//   stage 3  spines and sounds (~5.7 MB): started after the first playable
//            frame (startDeferredLoading), so they don't compete with stage 2
//            for bandwidth. Nothing waits on them: symbol wins pulse until
//            their spines are in, a sound that isn't in yet is skipped, and the
//            free spins / big win animations wait for their own spine
//            (ensureSpine) before they play.
bootTiming.mark("game module running");
const assetsDone = bootTiming.start("stage 2: core assets (atlases, fonts, images)");
const assetsLoading = loadAssets().then(() => assetsDone());
const sessionStarting = startSession();   // /init alongside the assets
await assetsLoading;

let deferredStarted = false;
/** stage 3: spines + sounds, once the game is on screen (once) */
function startDeferredLoading() {
  if (deferredStarted) return;
  deferredStarted = true;
  const spinesDone = bootTiming.start("stage 3: spines (all)");
  loadSpines().then(() => spinesDone());
  const soundsDone = bootTiming.start("stage 3: sounds (all, decoded)");
  sound.init(store.getState().settings).then(() => soundsDone());
}
const SHOW_DEV_PANEL = false;
const SHOW_END_ROUND = false;
const SHOW_WINDOW_PANEL = false;
const SHOW_SPEED_PANEL = true;

/** /init: real balance in, spins enabled. Errors leave spins disabled. */
async function startSession() {
  if (!hasSession() && !USE_MOCK) {   // the mock server needs no launch link
    console.error("Session missing: open the game with its launch link (?<params>).");
    store.setState({
      message: { gold: "", main: "NO SESSION", sub: "OPEN THE GAME FROM ITS LAUNCH LINK" },
    });
    return;
  }
  try {
    const initDone = bootTiming.start("backend /init");
    const session = await initGame();
    initDone();
    if (session.balance !== null) {
      store.setState({ creditCents: Math.round(session.balance * 100) });
    }
    store.setState({ sessionReady: true });
    store.setState({ openRound: session.openRound });
  } catch (error) {
    console.error("[init] failed:", error.message, error.data);
    store.setState({
      message: { gold: "", main: "CONNECTION ERROR", sub: "PLEASE RELOAD THE GAME" },
    });
    // the server can send the player back to the lobby (same as Mayan Empire)
    const returnURL = error.data?.returnURL;
    if (returnURL) setTimeout(() => (window.location.href = returnURL), 2000);
  }
}

function hideLoader() {
  const overlay = document.getElementById("loader-overlay");
  if (!overlay) return;
  overlay.classList.add("hidden");
  setTimeout(() => (overlay.style.display = "none"), 450);
}

/** the window size (visualViewport: the part not hidden by mobile browser bars) */
const windowSize = () => ({
  width: window.visualViewport?.width || window.innerWidth,
  height: window.visualViewport?.height || window.innerHeight,
});

export async function bootGame(host) {
  const startSize = windowSize();
  const start = getScaleInfo(startSize.width, startSize.height, startSize.width > startSize.height);
  const app = new Application();
  const rendererDone = bootTiming.start("renderer init (WebGL)");
  await app.init({
    width: start.designW,
    height: start.designH,
    background: "#000000",
    antialias: true,
    resolution: 1,
    autoDensity: false,
  });
  rendererDone();
  const barFill = document.createElement("div");
  Object.assign(barFill.style, {
    position: "absolute",
    inset: "-40px",
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    filter: "blur(18px) brightness(0.55)",
    pointerEvents: "none",
  });
  host.style.overflow = "hidden";
  host.style.background = "#000";
  host.appendChild(barFill);
  Object.assign(app.canvas.style, {
    position: "absolute",
    top: "0",
    left: "0",
    transformOrigin: "top left",
    touchAction: "none",
    display: "block",
  });
  host.appendChild(app.canvas);
  if (import.meta.env.DEV) globalThis.__PIXI_APP__ = app; // PixiJS devtools / console inspection
  await Promise.all([loadAssets(), sessionStarting]);   // both already under way since the module ran
  const tweens = new TweenManager()
  const background = app.stage.addChild(new Sprite());
  background.anchor.set(0.5);
  const clouds = createClouds(app.stage, app.ticker);   // over the background, behind the game

  const designRoot = app.stage.addChild(new Container());
  const reelLayer = designRoot.addChild(new Container());
  reelLayer.label = "reelLayer";
  const hudLayer = designRoot.addChild(new Container());
  const flyLayer = designRoot.addChild(new Container());   // multipliers flying (free spins)
  flyLayer.label = "flyLayer";
  const popupLayer = designRoot.addChild(new Container());
  popupLayer.label = "popupLayer";
  // full-screen moments over everything: the shared black overlay (first
  // child), then the free spins screen change and big wins on top of it
  const celebrationLayer = designRoot.addChild(new Container());
  celebrationLayer.label = "celebrationLayer";
  const overlay = createOverlay(celebrationLayer);
  const designSize = () => getScaleInfo(windowSize().width, windowSize().height, windowSize().width > windowSize().height);
  const bigWin = createBigWin({
    layer: celebrationLayer,
    overlay,
    size: () => {
      const { designW, designH } = designSize();
      return { width: designW, height: designH, landscape: currentLandscape };
    },
  });
  let transition = null;   // the free spins screen change while it plays
  // const celebrationLayer = designRoot.addChild(new Container());
  const actions = {};
  const board = new Board(reelLayer, tweens, { onWays: (ways) => store.setState({ ways }) });
  const popups = createPopups(popupLayer, actions);
  Object.assign(actions, {
    openPopup: (name, data) => popups.open(name, data),
    closePopup: () => popups.close(),
    showCongrats: (spins = 20) => popups.open("congrats", { spins }),
    openHistory: () => {},

    // ---- free spins (spinController)
    /** the congratulations popup (N free spins); resolves when it closes (tap, or by itself after autoCloseMs) */
    showCongratsAndWait: (spins, autoCloseMs = 6000) => new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      popups.open("congrats", { spins }, true, finish);
      setTimeout(() => { if (!done && popups.current?.() === "congrats") popups.close(); finish(); }, autoCloseMs);
    }),
    /** one of the HUD's free spins targets: "multiplier" or "tumbleWin" (a display object) */
    hudAnchor: (name) => destroyHud?.anchors?.[name] ?? null,   // the HUD is rebuilt on rotation: always the current one
    /**
     * `text` flies from a global point to a display object (the HUD's multiplier
     * board, the tumble win): pops up, arcs over, shrinks into the target.
     */
    flyText: (text, fromGlobal, target, seconds = 0.75) => new Promise((resolve) => {
      if (!target || !fromGlobal) return resolve();
      const view = flyLayer.addChild(new BitmapText({ text, style: { fontFamily: "ElephantNumbers", fontSize: 90 } }));
      view.anchor.set(0.5);
      const from = flyLayer.toLocal(fromGlobal);
      const to = flyLayer.toLocal(target.toGlobal(new Point(0, 0)));
      view.position.copyFrom(from);
      const arc = { t: 0 };
      const lift = Math.min(260, Math.abs(to.x - from.x) * 0.3 + 80);
      gsap.fromTo(view.scale, { x: 0.3, y: 0.3 }, { x: 1.3, y: 1.3, duration: 0.25, ease: "back.out(3)" });
      gsap.to(arc, {
        t: 1, duration: seconds, delay: 0.2, ease: "power1.inOut",
        onUpdate: () => {
          // a gentle arc: straight line plus a lift in the middle
          view.x = from.x + (to.x - from.x) * arc.t;
          view.y = from.y + (to.y - from.y) * arc.t - Math.sin(arc.t * Math.PI) * lift;
          view.scale.set(1.3 - 0.6 * arc.t);
        },
        onComplete: () => {
          sound.play("tumbleLand");
          view.destroy();
          resolve();
        },
      });
    }),
    /** the full-screen change into ("in") / out of ("out") free spins; resolves when it ends */
    /**
     * The full-screen elephant change into ("in") / out of ("out") free spins,
     * over the shared black layer; resolves when it ends. Waits for its spine
     * if it is still loading (never plays early); if it can't load, the game
     * just carries on. Only one at a time.
     */
    playFeatureTransition: async (which) => {
      if (!(await ensureSpine("featureIntro"))) return;
      transition?.finish();
      await new Promise((resolve) => {
        const spine = createSpine("featureIntro");
        const name = FEATURE_TRANSITION[currentLandscape ? "landscape" : "portrait"][which];
        if (!spine?.skeleton.data.findAnimation(name)) {
          spine?.destroy();
          return resolve();
        }
        const release = overlay.acquire("featureTransition", { alpha: FEATURE_TRANSITION.overlayAlpha, fade: 0.2 });
        const place = () => {
          const { designW, designH } = designSize();
          spine.position.set(designW / 2, designH / 2);
          // made for 1920 x 1080 (landscape) / 1080 x 1920 (portrait): cover the screen
          spine.scale.set(currentLandscape ? Math.max(designW / 1920, designH / 1080) : Math.max(designW / 1080, designH / 1920));
        };
        place();
        celebrationLayer.addChild(spine);   // above the overlay (its first child)
        const finish = () => {
          if (spine.destroyed) return;
          transition = null;
          release(0.35);
          resolve();
          setTimeout(() => spine.destroy(), 0);
        };
        transition = { finish, place };
        spine.state.setAnimation(0, name, false);
        spine.state.addListener({ complete: finish });
      });
    },
    /** NICE! / MEGA! ... for a big win (ui/bigWin.js); resolves when it closes */
    showBigWin: (cents, betCents) => bigWin.show(cents, betCents),
  });
  Object.assign(actions, createSpinController({ board, actions }));
  if (import.meta.env.DEV) globalThis.__game = { actions, board, store };   // console / testing only

  app.ticker.add((ticker) => tweens.update(ticker.deltaMS));
  let currentLandscape = null;
  let destroyHud = null;

  function layout() {
    const { width, height } = windowSize();
    const landscape = width > height;
    const info = getScaleInfo(width, height, landscape);
    if (app.renderer.width !== info.designW || app.renderer.height !== info.designH) {
      app.renderer.resize(info.designW, info.designH);
    }
    const canvas = app.canvas;
    canvas.style.width = `${info.designW}px`;
    canvas.style.height = `${info.designH}px`;
    canvas.style.transform = `translate(${info.offsetX}px, ${info.offsetY}px) scale(${info.scale})`;

    const orientationChanged = landscape !== currentLandscape;
    if (orientationChanged) {

      currentLandscape = landscape;
      const orientation = landscape ? "landscape" : "portrait";
      background.texture = backgroundTexture(orientation);
      barFill.style.backgroundImage = `url("${assetUrl(BACKGROUND[orientation])}")`;
      destroyHud?.();
      destroyHud = createHud(hudLayer, landscape, actions);
      popups.setOrientation(landscape);
      // celebrations.setOrientation(landscape);
      board.setOrientation(landscape);
    }
    background.position.set(info.designW / 2, info.designH / 2);
    background.scale.set(
      Math.max(
        info.designW / background.texture.width,
        info.designH / background.texture.height,
      ),
    );
    // full-screen pieces follow the new screen (a rotation mid-celebration too)
    overlay.resize(info.designW, info.designH);
    if (orientationChanged) clouds.layout(info.designW, info.designH, landscape);
    bigWin.layout();
    transition?.place();
  }

  window.addEventListener("resize", layout);
  window.visualViewport?.addEventListener("resize", layout);
  layout();

  // the AMBIENT MUSIC / SOUND FX settings (and the HUD's sound button)
  if (import.meta.env.DEV) window.sound = sound; // console: sound.status()
  sound.setSettings(store.getState().settings);
  const unsubscribeSound = store.subscribe((state, previous) => {
    if (state.settings !== previous.settings) sound.setSettings(state.settings);
  });

  const onKeyDown = (event) => {
    if (event.code !== "Space" || event.repeat) return;
    event.preventDefault();
    actions.spinPressed();
  };
  window.addEventListener("keydown", onKeyDown);
  let destroySpinPanel = null;
  if (import.meta.env.DEV && (SHOW_DEV_PANEL || SHOW_END_ROUND)) {
    const { createSpinPanel } = await import("./debug/spinPanel.js");
    destroySpinPanel = createSpinPanel({ board, endRoundOnly: !SHOW_DEV_PANEL });
  }
  let destroyWindowPanel = null;
  if (import.meta.env.DEV && SHOW_WINDOW_PANEL) {
    const { createWindowPanel } = await import("./debug/windowPanel.js");
    destroyWindowPanel = createWindowPanel({ board });
  }
  let destroySpeedPanel = null;
  if (import.meta.env.DEV && SHOW_SPEED_PANEL) {
    // const { createSpeedPanel } = await import("./debug/speedPanel.js");
    // destroySpeedPanel = createSpeedPanel({ board, tweens, actions });
  }

  hideLoader();
  // the first frame the player can use: rendered on the next animation frame
  requestAnimationFrame(() => {
    bootTiming.mark("first playable frame");
    bootTiming.report();
    startDeferredLoading();   // stage 3 now that the game is up
  });
  // a background tab may never give that frame: start stage 3 anyway soon after
  setTimeout(startDeferredLoading, 1500);
  // an unfinished round from /init carries on from the server's state (spinController.resume)
  const open = store.getState().openRound;
  if (open) actions.resume(open);
  return () => {
    destroySpinPanel?.();
    destroyWindowPanel?.();
    // destroySpeedPanel?.();
    window.removeEventListener("keydown", onKeyDown);
    unsubscribeSound();
    window.removeEventListener("resize", layout);
    window.visualViewport?.removeEventListener("resize", layout);
    barFill.remove();

    destroyHud?.();
    bigWin.stop();
    transition?.finish();
    overlay.destroy();
    board.destroy();
    tweens.killAll();
    app.destroy(true, { children: true });
  };
}
