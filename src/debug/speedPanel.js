// TEMPORARY dev panel: reel spin speed. Only mounted by `npm run dev` when
// SHOW_SPEED_PANEL is true (see game.js). Sidebar on the right, minimise with "–".
//
// - Normal / Turbo / Hyper toggle writes store.speed (same value the HUD turbo
//   button will use), and changes reels that are already spinning.
// - px/ms sliders edit SPIN_SPEEDS (reels/reelConfig.js) live. Values are
//   remembered in this browser; press "Copy" and paste into reelConfig.js to keep them.
// - Slow motion / pause use the TweenManager (the reels spin on tweens).
// - "Stop (snap)" is a stand-in until the landing step exists.
import { SPIN_SPEEDS } from "../reels/reelConfig.js";
import { store } from "../ui/store.js";

const STORAGE_KEY = "elephant-king-speed-panel";
const MODES = ["Normal", "Turbo", "Hyper"];
const DEFAULTS = [...SPIN_SPEEDS];

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (Array.isArray(saved.speeds) && saved.speeds.length === SPIN_SPEEDS.length) {
      saved.speeds.forEach((v, i) => (SPIN_SPEEDS[i] = v));
    }
    return { collapsed: saved.collapsed === true };
  } catch {
    return { collapsed: false };
  }
}

function save(collapsed) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ speeds: [...SPIN_SPEEDS], collapsed }));
  } catch {
    // private mode etc: values just last for this page load
  }
}

export function createSpeedPanel({ board, tweens, actions }) {
  let { collapsed } = load();

  const root = document.createElement("div");
  root.innerHTML = `
    <style>
      .spd-panel { position: fixed; top: 8px; right: 8px; z-index: 1002; width: 250px; max-height: calc(100vh - 16px);
        overflow-y: auto; padding: 10px; border-radius: 8px; background: rgba(15, 15, 25, 0.9);
        color: #f2f2f2; font: 12px/1.3 system-ui, sans-serif; box-shadow: 0 2px 12px rgba(0,0,0,0.5); }
      .spd-head { display: flex; justify-content: space-between; align-items: center; }
      .spd-head h3 { margin: 0; font-size: 13px; }
      .spd-min { width: 24px; height: 22px; border: 0; border-radius: 4px; background: #555; color: #fff; cursor: pointer; font: inherit; }
      .spd-body { margin-top: 10px; }
      .spd-collapsed { width: auto; }
      .spd-collapsed .spd-body { display: none; }
      .spd-collapsed .spd-head h3 { margin-right: 8px; }
      .spd-sec { margin: 0 0 6px; color: #aab; text-transform: uppercase; letter-spacing: 0.04em; font-size: 10px; }
      .spd-modes { display: flex; gap: 4px; margin-bottom: 12px; }
      .spd-modes button { flex: 1; padding: 6px 0; border: 1px solid #555; border-radius: 4px; cursor: pointer;
        background: #222; color: #ddd; font: inherit; }
      .spd-modes button.on { background: #f5b700; border-color: #f5b700; color: #1a1300; font-weight: 600; }
      .spd-row { margin-bottom: 8px; }
      .spd-row .lbl { display: flex; justify-content: space-between; margin-bottom: 2px; }
      .spd-row input[type=range] { width: 100%; }
      .spd-row.active .lbl span:first-child { color: #f5b700; }
      .spd-btns { display: flex; gap: 6px; margin: 4px 0 12px; }
      .spd-btns button { flex: 1; padding: 6px; border: 0; border-radius: 4px; cursor: pointer;
        background: #3d5afe; color: #fff; font: inherit; }
      .spd-btns button.sec { background: #555; }
      .spd-popups { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4px; margin-bottom: 12px; }
      .spd-popups button { padding: 5px 0; border: 1px solid #6a4fb3; border-radius: 4px; cursor: pointer;
        background: #2a1f4d; color: #e8ddff; font: inherit; }
      .spd-check { display: flex; gap: 6px; align-items: center; margin-bottom: 8px; }
      .spd-info { color: #aab; margin-top: 4px; }
    </style>
    <div class="spd-panel">
      <div class="spd-head">
        <h3>Reel speed (temp)</h3>
        <button type="button" class="spd-min" title="Minimise / maximise">–</button>
      </div>
      <div class="spd-body">
        <p class="spd-sec">Speed mode</p>
        <div class="spd-modes">${MODES.map((m, i) => `<button type="button" data-mode="${i}">${m}</button>`).join("")}</div>

        <p class="spd-sec">Spin</p>
        <div class="spd-btns">
          <button type="button" class="spd-spin">Spin</button>
          <button type="button" class="spd-stop sec">Stop (snap)</button>
        </div>

        <p class="spd-sec">Popups (UI test)</p>
        <div class="spd-popups">
          ${["rules", "buy", "autoplay", "bet", "settings", "congrats"]
      .map((n) => `<button type="button" data-popup="${n}">${n}</button>`).join("")}
        </div>

        <p class="spd-sec">Speed per mode (px / ms)</p>
        <div class="spd-speeds"></div>
        <div class="spd-btns">
          <button type="button" class="spd-copy">Copy</button>
          <button type="button" class="spd-reset sec">Reset</button>
        </div>

        <p class="spd-sec">Debug</p>
        <div class="spd-row">
          <div class="lbl"><span>Slow motion</span><span class="spd-ts-val">1.00×</span></div>
          <input type="range" class="spd-ts" min="0.05" max="1" step="0.05" value="1">
        </div>
        <label class="spd-check"><input type="checkbox" class="spd-pause"> Pause tweens</label>
        <div class="spd-info"></div>
      </div>
    </div>`;
  document.body.appendChild(root);

  const panel = root.querySelector(".spd-panel");
  const minBtn = root.querySelector(".spd-min");
  const modeBtns = [...root.querySelectorAll(".spd-modes button")];
  const speedsBox = root.querySelector(".spd-speeds");
  const info = root.querySelector(".spd-info");

  // ---- minimise / maximise
  const applyCollapsed = () => {
    panel.classList.toggle("spd-collapsed", collapsed);
    minBtn.textContent = collapsed ? "+" : "–";
  };
  minBtn.addEventListener("click", () => {
    collapsed = !collapsed;
    applyCollapsed();
    save(collapsed);
    minBtn.blur(); // keep Space from re-clicking it
  });
  applyCollapsed();

  // ---- px/ms slider per mode
  const rows = SPIN_SPEEDS.map((_, i) => {
    const row = document.createElement("div");
    row.className = "spd-row";
    row.innerHTML = `
      <div class="lbl"><span>${MODES[i]}</span><span class="val"></span></div>
      <input type="range" min="0.5" max="12" step="0.1">`;
    const range = row.querySelector("input");
    const val = row.querySelector(".val");
    const sync = () => {
      range.value = SPIN_SPEEDS[i];
      val.textContent = `${SPIN_SPEEDS[i].toFixed(1)} px/ms`;
    };
    range.addEventListener("input", () => {
      SPIN_SPEEDS[i] = Number(range.value);
      sync();
      save(collapsed);
      if (store.getState().speed === i) board.setSpinSpeed(i); // live on spinning reels
    });
    sync();
    speedsBox.appendChild(row);
    return { row, sync };
  });

  // ---- Normal / Turbo / Hyper toggle (store.speed)
  const renderMode = (speed) => {
    modeBtns.forEach((b, i) => b.classList.toggle("on", i === speed));
    rows.forEach((r, i) => r.row.classList.toggle("active", i === speed));
  };
  modeBtns.forEach((b, i) =>
    b.addEventListener("click", () => {
      store.setState({ speed: i });
      b.blur();
    }),
  );
  renderMode(store.getState().speed);
  const unsubscribe = store.subscribe((state, prev) => {
    if (state.speed === prev.speed) return;
    renderMode(state.speed);
    board.setSpinSpeed(state.speed); // switch mid-spin from the next cell
  });

  // ---- spin / stop
  root.querySelector(".spd-spin").addEventListener("click", (e) => {
    actions.spinPressed?.();
    e.currentTarget.blur();
  });
  root.querySelector(".spd-stop").addEventListener("click", (e) => {
    // TEMP snap stop: until the landing step, show the last grid again
    board.reels.forEach((reel, i) => {
      reel.spinning = false;
      if (reel.scroll) tweens.killTweensOf(reel.scroll);
      reel.show(board.grid[i], "main", reel.symbolConfig);
      reel.setBlur(false);
    });
    store.setState({ phase: "idle" });
    e.currentTarget.blur();
  });

  // ---- popups
  root.querySelectorAll("[data-popup]").forEach((b) =>
    b.addEventListener("click", () => {
      const name = b.dataset.popup;
      if (name === "congrats") actions.showCongrats?.(20);
      else actions.openPopup?.(name);
      b.blur();
    }),
  );

  // ---- copy / reset
  root.querySelector(".spd-copy").addEventListener("click", async (e) => {
    const text = `export const SPIN_SPEEDS = [${SPIN_SPEEDS.join(", ")}];`;
    console.log(text);
    try {
      await navigator.clipboard.writeText(text);
      e.target.textContent = "Copied";
    } catch {
      e.target.textContent = "See console";
    }
    setTimeout(() => (e.target.textContent = "Copy"), 1200);
  });
  root.querySelector(".spd-reset").addEventListener("click", () => {
    DEFAULTS.forEach((v, i) => (SPIN_SPEEDS[i] = v));
    rows.forEach((r) => r.sync());
    save(collapsed);
    board.setSpinSpeed(store.getState().speed);
  });

  // ---- slow motion / pause (the reels spin on tweens)
  const ts = root.querySelector(".spd-ts");
  const tsVal = root.querySelector(".spd-ts-val");
  ts.addEventListener("input", () => {
    tweens.timeScale = Number(ts.value);
    tsVal.textContent = `${Number(ts.value).toFixed(2)}×`;
  });
  root.querySelector(".spd-pause").addEventListener("change", (e) => (tweens.paused = e.target.checked));

  // ---- live info
  const timer = setInterval(() => {
    const s = store.getState();
    info.textContent = `phase: ${s.phase} · live tweens: ${tweens.tweens.length}`;
  }, 200);

  return () => {
    clearInterval(timer);
    unsubscribe();
    tweens.timeScale = 1;
    tweens.paused = false;
    root.remove();
  };
}
