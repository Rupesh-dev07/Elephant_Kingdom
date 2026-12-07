// TEMPORARY dev panel: tune MAIN_WINDOW (reels/reelConfig.js) live with sliders.
// Only mounted by `npm run dev` when SHOW_WINDOW_PANEL is true (see game.js).
//
// Every slider writes straight into MAIN_WINDOW and asks the board to lay the
// reels out again, so the change shows at once. Values are remembered in this
// browser; press "Copy" and paste the result into reelConfig.js to keep them.
import { MAIN_WINDOW, REEL_COUNT } from "../reels/reelConfig.js";

const STORAGE_KEY = "elephant-king-main-window-tuning";

// the reelConfig.js values, for Reset
const DEFAULTS = structuredClone({
  top: MAIN_WINDOW.top,
  height: MAIN_WINDOW.height,
  centers: MAIN_WINDOW.centers,
  openWidth: MAIN_WINDOW.openWidth,
});

const SLIDERS = [
  { label: "Top (y)", get: () => MAIN_WINDOW.top, set: (v) => (MAIN_WINDOW.top = v), min: -400, max: -150, step: 0.5 },
  { label: "Height", get: () => MAIN_WINDOW.height, set: (v) => (MAIN_WINDOW.height = v), min: 600, max: 800, step: 0.5 },
  ...Array.from({ length: REEL_COUNT }, (_, i) => ({
    label: `Reel ${i + 1} centre x`,
    get: () => MAIN_WINDOW.centers[i],
    set: (v) => (MAIN_WINDOW.centers[i] = v),
    min: DEFAULTS.centers[i] - 40,
    max: DEFAULTS.centers[i] + 40,
    step: 0.5,
  })),
  ...Array.from({ length: REEL_COUNT }, (_, i) => ({
    label: `Reel ${i + 1} open width`,
    get: () => MAIN_WINDOW.openWidth[i],
    set: (v) => (MAIN_WINDOW.openWidth[i] = v),
    min: 200,
    max: 260,
    step: 0.5,
  })),
];

function snapshot() {
  return {
    top: MAIN_WINDOW.top,
    height: MAIN_WINDOW.height,
    centers: [...MAIN_WINDOW.centers],
    openWidth: [...MAIN_WINDOW.openWidth],
  };
}

function apply(values) {
  if (typeof values.top === "number") MAIN_WINDOW.top = values.top;
  if (typeof values.height === "number") MAIN_WINDOW.height = values.height;
  if (Array.isArray(values.centers)) MAIN_WINDOW.centers = [...values.centers];
  if (Array.isArray(values.openWidth)) MAIN_WINDOW.openWidth = [...values.openWidth];
}

function load() {
  try {
    apply(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}"));
  } catch {
    // nothing saved / no storage
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot()));
  } catch {
    // private mode etc: values just last for this page load
  }
}

function configText() {
  const v = snapshot();
  return [
    `    top: ${v.top},`,
    `    height: ${v.height},`,
    `    centers: [${v.centers.join(", ")}],`,
    `    openWidth: [${v.openWidth.join(", ")}],`,
  ].join("\n");
}

export function createWindowPanel({ board }) {
  load();
  board.relayout?.();

  const root = document.createElement("div");
  root.innerHTML = `
    <style>
      .wp-panel { position: fixed; top: 8px; left: 8px; bottom: 8px; z-index: 1001; width: 240px;
        overflow-y: auto; padding: 10px; border-radius: 8px; background: rgba(15, 15, 25, 0.88);
        color: #f2f2f2; font: 12px/1.3 system-ui, sans-serif; box-shadow: 0 2px 12px rgba(0,0,0,0.5); }
      .wp-panel h3 { margin: 0 0 8px; font-size: 13px; }
      .wp-row { margin-bottom: 8px; }
      .wp-head { display: flex; justify-content: space-between; margin-bottom: 2px; }
      .wp-row input[type=range] { width: 100%; }
      .wp-num { width: 64px; background: #222; color: #fff; border: 1px solid #555; border-radius: 3px;
        font: inherit; text-align: right; }
      .wp-btns { display: flex; gap: 6px; margin: 4px 0 10px; flex-wrap: wrap; }
      .wp-btns button { flex: 1; padding: 4px 6px; border: 0; border-radius: 4px; cursor: pointer;
        background: #3d5afe; color: #fff; font: inherit; }
      .wp-btns button.wp-sec { background: #555; }
      .wp-check { display: flex; gap: 6px; align-items: center; margin-bottom: 8px; }
      .wp-collapsed .wp-body { display: none; }
    </style>
    <div class="wp-panel">
      <div class="wp-head"><h3>MAIN_WINDOW (temp)</h3><button class="wp-toggle" type="button">–</button></div>
      <div class="wp-body">
        <label class="wp-check"><input type="checkbox" class="wp-outline" checked> Show opening outlines</label>
        <div class="wp-btns">
          <button type="button" class="wp-copy">Copy</button>
          <button type="button" class="wp-reset wp-sec">Reset</button>
        </div>
        <div class="wp-rows"></div>
      </div>
    </div>`;
  document.body.appendChild(root);

  const panel = root.querySelector(".wp-panel");
  const rows = root.querySelector(".wp-rows");
  const outline = root.querySelector(".wp-outline");
  const inputs = [];

  const changed = () => {
    save();
    board.relayout?.();
  };

  for (const s of SLIDERS) {
    const row = document.createElement("div");
    row.className = "wp-row";
    row.innerHTML = `
      <div class="wp-head"><span>${s.label}</span><input class="wp-num" type="number" step="${s.step}"></div>
      <input type="range" min="${s.min}" max="${s.max}" step="${s.step}">`;
    const num = row.querySelector(".wp-num");
    const range = row.querySelector("input[type=range]");
    const sync = () => {
      num.value = s.get();
      range.value = s.get();
    };
    range.addEventListener("input", () => {
      s.set(Number(range.value));
      num.value = range.value;
      changed();
    });
    num.addEventListener("change", () => {
      const v = Number(num.value);
      if (!Number.isFinite(v)) return sync();
      s.set(v);
      range.value = v;
      changed();
    });
    sync();
    inputs.push(sync);
    rows.appendChild(row);
  }

  outline.addEventListener("change", () => board.setWindowDebug?.(outline.checked));
  board.setWindowDebug?.(outline.checked);

  root.querySelector(".wp-toggle").addEventListener("click", (e) => {
    panel.classList.toggle("wp-collapsed");
    e.target.textContent = panel.classList.contains("wp-collapsed") ? "+" : "–";
  });

  root.querySelector(".wp-copy").addEventListener("click", async (e) => {
    const text = configText();
    console.log("MAIN_WINDOW values:\n" + text);
    try {
      await navigator.clipboard.writeText(text);
      e.target.textContent = "Copied";
    } catch {
      e.target.textContent = "See console";
    }
    setTimeout(() => (e.target.textContent = "Copy"), 1200);
  });

  root.querySelector(".wp-reset").addEventListener("click", () => {
    apply(structuredClone(DEFAULTS));
    inputs.forEach((sync) => sync());
    changed();
  });

  return () => {
    board.setWindowDebug?.(false);
    root.remove();
  };
}
