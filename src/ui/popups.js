// Popups: Game Rules, Buy Free Spins, Autoplay Settings, Bet, System
// Settings and the Free Spins "Congratulations". UI only: the buttons call
// actions (openPopup, startAutoplay, buyFreeSpins...) that the controller fills.
//
// Every popup is built in its frame picture's own pixels, centred on 0,0,
// then placed at POPUP_CENTER and scaled by POPUP_SCALE (uiConfig.js).
//
// Opening:  dark scrim fades in, the panel drops in with a bounce, its
//           title falls into place, the buttons pop in one after another,
//           and a burst of gold sparks goes off. Stars twinkle along the frame
//           while it is open.
// Closing:  the panel shrinks a little and fades out.
import { Container, Graphics, Sprite } from "pixi.js";
import gsap from "gsap";
import { symTex, tex } from "../assets.js";
import { sound } from "../audio/sound.js";
import {
  AUTOPLAY_MAX,
  AUTOPLAY_MIN,
  BET_LEVELS,
  BUY_COST_X,
  COIN_CENTS,
  POPUP_CENTER,
  POPUP_SCALE,
  SPEED,
} from "../config/uiConfig.js";
import { FREE_SPINS_RULES, PAYTABLE, RULES_PAGE_COUNT, RULES_WAYS, RULES_WILD, rulesPages } from "../config/rulesConfig.js";
import { betMultiplier, money, moneyPlain, moneyWhole, selectBuyCost, selectTotal, store, totalCents } from "./store.js";
import { bm, button, checkbox, destroyTree, dim, setBm, slider, sprite, stepper, toggle } from "./kit.js";
import { FX_GOLD, FX_PINK, addShine, burst, glowPulse, petalRain, rays, sparkleField } from "./fx.js";

/** Runs `render` now and on each store change; returns the unsubscribe call. */
function bind(render) {
  render(store.getState());
  return store.subscribe(render);
}

const closeButton = (x, y, onTap, scale = 0.85) => button(sprite("Close"), onTap, { x, y, scale });

/** a picture button with a label on it */
function labelButton(picture, label, font, size, onTap, { x = 0, y = 0, scale = 1, maxWidth, shine = true, labelY = 0 } = {}) {
  const face = new Container();
  face.addChild(sprite(picture));
  if (shine) addShine(face, { every: 2.8, alpha: 0.5 }); // light sweep under the label
  const words = face.addChild(bm(label, font, size, { y: labelY, maxWidth: maxWidth ?? tex(picture).width * 0.8 }));
  const root = button(face, onTap, { x, y, scale });
  root.label = words;
  return root;
}

// ---------------------------------------------------------------------------
// GAME RULES

const PAGE_TOP = -340;    // first block's top (below the title plate)
const PAGE_BOTTOM = 290;  // above the page arrows
const PAGE_WRAP = 1380;

function payColumn(pays, total, x, y, size = 30) {
  const lines = pays.map(([count, x]) => `${count} - ${money(Math.round(x * total))}`).join("\n");
  return bm(lines, "ElephantBody", size, { x, y, anchorX: 0, align: "left", leading: size * 1.12 });
}

/** a symbol picture scaled to fit a box */
function symbolIcon(art, box, x, y) {
  const view = new Sprite(symTex(art));
  view.anchor.set(0.5);
  view.scale.set(Math.min(box / view.texture.width, box / view.texture.height));
  view.position.set(x, y);
  return view;
}

/** the little "ways to win" reel diagram with dots, ticked or crossed */
function waysDiagram(x, y, ok) {
  const g = new Graphics();
  const cols = 6;
  const w = 34;
  const h = 26;
  const rows = 6;
  const left = (-cols * w) / 2;
  const top = (-rows * h) / 2;
  g.rect(left, top, cols * w, rows * h).fill({ color: 0x0d1446 }).stroke({ color: 0xe6b54a, width: 4 });
  for (let c = 1; c < cols; c++) g.moveTo(left + c * w, top).lineTo(left + c * w, top + rows * h);
  for (let r = 1; r < rows; r++) g.moveTo(left, top + r * h).lineTo(left + cols * w, top + r * h);
  g.stroke({ color: 0x6f86c9, width: 1, alpha: 0.6 });
  const dots = ok ? [[0, 3], [1, 1], [2, 0], [3, 1], [4, 2]] : [[0, 3], [1, 1], [3, 1], [4, 2]];
  if (!ok) g.rect(left + 2 * w + 2, top, w - 4, rows * h).fill({ color: 0xf0c050, alpha: 0.85 });
  dots.forEach(([c, r]) => g.circle(left + c * w + w / 2, top + r * h + h / 2, 9).fill(0xffc94a).stroke({ color: 0x7a4a08, width: 2 }));
  g.position.set(x, y);
  const mark = new Graphics();
  if (ok) {
    mark.moveTo(-26, 0).lineTo(-6, 22).lineTo(30, -26).stroke({ color: 0x2fd13a, width: 14, cap: "round", join: "round" });
  } else {
    mark.moveTo(-24, -24).lineTo(24, 24).moveTo(24, -24).lineTo(-24, 24).stroke({ color: 0xe0242a, width: 14, cap: "round" });
  }
  mark.position.set(x + 175, y);
  return [g, mark];
}

// page 1's content must fit inside the frame's inner area (rules-outer, picture px)
const PAYTABLE_FIT = { width: 1380, top: -385, bottom: 300 };

function drawPaytable(holder, total) {
  const page = holder.addChild(new Container());
  drawPaytableContent(page, total);
  // shrink (never grow) to the frame's inner area and centre it there
  const b = page.getLocalBounds();
  const scale = Math.min(1, PAYTABLE_FIT.width / b.width, (PAYTABLE_FIT.bottom - PAYTABLE_FIT.top) / b.height);
  page.scale.set(scale);
  page.x = -(b.x + b.width / 2) * scale;
  page.y = (PAYTABLE_FIT.top + PAYTABLE_FIT.bottom) / 2 - (b.y + b.height / 2) * scale;
}

function drawPaytableContent(page, total) {
  const premiumX = [-640, -330, -20, 290, 600];
  PAYTABLE.premium.forEach((row, i) => {
    page.addChild(symbolIcon(row.art, 135, premiumX[i] - 60, -270));
    page.addChild(payColumn(row.pays, total, premiumX[i] + 18, -270));
  });
  const lowX = [-660, -400, -140, 120, 380, 640];
  PAYTABLE.low.forEach((row, i) => {
    page.addChild(symbolIcon(row.art, 105, lowX[i] - 55, -95));
    page.addChild(payColumn(row.pays, total, lowX[i] + 8, -95, 27));
  });

  // the WILD and its text
  page.addChild(symbolIcon("Lotus wild_1", 170, -610, 150));
  page.addChild(bm("WILD", "ElephantGold", 44, { x: -610, y: 245 }));
  page.addChild(bm(RULES_WILD, "ElephantBody", 29, { x: -500, y: 150, anchorX: 0, align: "left", wrap: 470 }));

  // ways to win
  // the title well above the diagrams (their top is at y 42)
  page.addChild(bm("Ways to win", "ElephantGold", 44, { x: 330, y: -5 }));
  page.addChild(...waysDiagram(140, 120, true), ...waysDiagram(500, 120, false));
  page.addChild(bm(RULES_WAYS, "ElephantBody", 26, { x: 330, y: 270, wrap: 780 }));
}

/**
 * FREE SPINS RULES (page 2), like a classic Megaways rules page: the scatter's
 * pays on the left, the scatter symbol in the middle, its text on the right;
 * then the free spins per scatter count, the wild multipliers and the
 * retrigger. Starts at y; returns the y under it.
 */
function drawFreeSpinsBlock(body, y) {
  const r = FREE_SPINS_RULES;
  const total = selectTotal(store.getState());
  const rowY = y + 70;
  body.addChild(bm(r.pays.map(([n, x]) => `${n}x BONUS pays ${money(Math.round(x * total))}`).join("\n"),
    "ElephantBody", 30, { x: -620, y: rowY, anchorX: 0, align: "left", leading: 36 }));
  body.addChild(symbolIcon(r.scatterArt, 150, -130, rowY));
  body.addChild(bm(r.scatterText, "ElephantBody", 30, { x: -30, y: rowY, anchorX: 0, align: "left", wrap: 640, leading: 36 }));
  y = rowY + 95;
  const awards = body.addChild(bm(r.awards.map(([n, s]) => `${n}x BONUS symbols award ${s} free spins`).join("\n"),
    "ElephantBody", 32, { y, anchorY: 0, leading: 40 }));
  y += awards.height + 18;
  const wild = body.addChild(bm(r.wildText, "ElephantBody", 30, { y, anchorY: 0, wrap: PAGE_WRAP, leading: 38 }));
  y += wild.height + 14;
  const more = body.addChild(bm(r.retriggerText, "ElephantBody", 30, { y, anchorY: 0, wrap: PAGE_WRAP, leading: 38 }));
  return y + more.height;
}

/** pages 2-7: headings and paragraphs stacked and centred, shrunk to fit */
function drawTextPage(page, blocks) {
  const body = page.addChild(new Container());
  let y = PAGE_TOP;
  blocks.forEach((block, i) => {
    if (block.layout === "freeSpins") {
      y = drawFreeSpinsBlock(body, y) + 18;
      return;
    }
    if (block.heading) {
      y += i ? 20 : 0;
      const heading = body.addChild(bm(block.heading, "ElephantGold", 60, { y, anchorY: 0 }));
      y += heading.height + 12;
      return;
    }
    const words = body.addChild(bm(block.text, "ElephantBody", 34, { y, anchorY: 0, wrap: PAGE_WRAP, leading: 42 }));
    y += words.height + 18;
  });
  const room = PAGE_BOTTOM - PAGE_TOP;
  const used = y - 18 - PAGE_TOP;
  if (used > room) {
    body.scale.set(room / used);
    body.y = PAGE_TOP * (1 - room / used);
  } else {
    body.y = (room - used) / 2;
  }
}

let rulesPage = 0;

function buildRules({ root, close, intro }) {
  // the frame's middle is see-through: a dark night-blue board behind it
  root.addChild(new Graphics().roundRect(-790, -440, 1580, 880, 40).fill({ color: 0x150d3a, alpha: 0.97 }));
  root.addChild(glowPulse(new Graphics().rect(-700, -380, 1400, 760).fill(0xffffff), { color: 0x5a34b8, scale: 1, alpha: [0.18, 0.32], seconds: 3 }));
  root.addChild(sprite("rules-outer"));
  const title = root.addChild(sprite("game-rules", { y: -430, scale: 0.78 }));
  intro.title = title;
  const pageHolder = root.addChild(new Container());
  rulesPage = 0; // every time the rules open, they start on page 1
  // "Page n/7" between the two arrows (x -665 and -475), a touch above their centre line
  const number = root.addChild(bm("", "ElephantGold", 40, { x: -570, y: 344, maxWidth: 125 }));

  let current = null;
  const draw = (direction = 0) => {
    const page = new Container();
    if (rulesPage === 0) {
      drawPaytable(page, selectTotal(store.getState()));
    } else {
      const pages = rulesPages({
        minBet: money(totalCents(BET_LEVELS[0], COIN_CENTS[0])),
        maxBet: money(totalCents(BET_LEVELS.at(-1), COIN_CENTS.at(-1))),
        buyX: BUY_COST_X,
      });
      drawTextPage(page, pages[rulesPage - 1]);
    }
    pageHolder.addChild(page);
    setBm(number, `Page ${rulesPage + 1}/${RULES_PAGE_COUNT}`);
    const old = current;
    current = page;
    if (!direction) return;
    // the old page slides out, the new one slides in from the other side
    gsap.fromTo(page, { x: 140 * direction, alpha: 0 }, { x: 0, alpha: 1, duration: 0.32, ease: "power2.out" });
    if (old) {
      gsap.to(old, { x: -140 * direction, alpha: 0, duration: 0.25, ease: "power2.in", onComplete: () => old.destroy({ children: true }) });
    }
  };

  const turn = (delta) => {
    rulesPage = (rulesPage + delta + RULES_PAGE_COUNT) % RULES_PAGE_COUNT;
    draw(delta);
  };
  // arrow1 points right: the left one is mirrored
  const left = button(sprite("arrow1"), () => turn(-1), { x: -665, y: 352, scale: 0.85 });
  left.inner.children[0].scale.x = -1;
  const right = button(sprite("arrow1"), () => turn(1), { x: -475, y: 352, scale: 0.85 });
  const x = closeButton(808, -440, close);
  root.addChild(left, right, x);
  intro.pop.push(x, left, right);
  draw();
}

// ---------------------------------------------------------------------------
// BUY FREE SPINS

function buildBuy({ root, close, actions, back, intro }) {
  back.addChild(rays({ radius: 1000, count: 18, color: 0xb070ff, alpha: 0.12, seconds: 40 }));
  root.addChild(sprite("popup"));
  const title = root.addChild(new Container());
  title.addChild(
    bm("BUY", "ElephantGold", 150, { y: -262 }),
    bm("FREE SPINS", "ElephantGold", 150, { y: -132, maxWidth: 900 }),
  );
  intro.title = title;

  const ribbon = root.addChild(new Container());
  ribbon.y = 62;
  ribbon.addChild(sprite("200-bg-box"));
  const price = ribbon.addChild(bm("", "ElephantSilver", 128, { y: -8, maxWidth: 520 }));
  ribbon.addChild(glowPulse(price, { color: 0xffffff, scale: 1.1, alpha: [0.05, 0.22] }));
  intro.pop.push(ribbon);

  const yes = button(sprite("R"), () => {
    close();
    actions.buyFreeSpins?.();
  }, { x: 112, y: 280, scale: 0.74 });
  const no = button(sprite("C"), close, { x: -112, y: 280, scale: 0.74 });
  root.addChild(no, yes);
  intro.pop.push(no, yes);

  return bind((s) => {
    const cost = selectBuyCost(s);
    setBm(price, moneyWhole(cost));
    yes.setEnabled(s.creditCents >= cost && !s.doubleChance);
  });
}

// ---------------------------------------------------------------------------
// AUTOPLAY SETTINGS

function buildAutoplay({ root, close, actions, intro }) {
  root.addChild(sprite("border"));
  intro.title = root.addChild(bm("AUTOPLAY SETTINGS", "ElephantGold", 66, { x: 10, y: -288, maxWidth: 560 }));
  const x = root.addChild(closeButton(505, -400, close, 0.8));

  const state = store.getState;
  const turbo = checkbox({ x: -380, y: -160, lines: "TURBO\nSPIN", onTap: () => state().toggleSpeed(SPEED.TURBO) });
  const quick = checkbox({ x: -120, y: -160, lines: "QUICK\nSPIN", onTap: () => state().toggleSpeed(SPEED.HYPER) });
  const skip = checkbox({
    x: 145,
    y: -160,
    lines: "SKIP\nSCREENS",
    onTap: () => store.setState({ skipScreens: !state().skipScreens }),
  });
  root.addChild(turbo, quick, skip);

  root.addChild(bm("NUMBER OF AUTOSPINS", "ElephantGold", 50, { y: -62 }));
  const count = root.addChild(slider({
    x: -95,
    y: 38,
    scale: 0.9,
    min: AUTOPLAY_MIN,
    max: AUTOPLAY_MAX,
    onChange: (value) => store.setState({ autoplayCount: value }),
  }));
  const countBox = root.addChild(new Container());
  countBox.position.set(280, 50);
  countBox.addChild(sprite("amount-box"));
  const countLabel = countBox.addChild(bm("", "ElephantWhite", 58, { y: - 10, maxWidth: 140 }));

  const start = labelButton("atart-auto-player", "", "ElephantWhite", 64, () => {
    const n = state().autoplayCount;
    close();
    actions.startAutoplay?.(n);
  }, { y: 238, scale: 0.9, maxWidth: 560 });
  root.addChild(start);
  intro.pop.push(x, turbo, quick, skip, count, countBox, start);

  return bind((s) => {
    turbo.setChecked(s.speed === SPEED.TURBO);
    quick.setChecked(s.speed === SPEED.HYPER);
    skip.setChecked(s.skipScreens);
    count.setValue(s.autoplayCount);
    setBm(countLabel, String(s.autoplayCount));
    setBm(start.label, `START AUTOPLAY (${s.autoplayCount})`);
  });
}

// ---------------------------------------------------------------------------
// BET (the multiplier title is part of the picture)

function buildBet({ root, close, intro }) {
  // the frame without the baked-in title; the title is text so it can say 20x or 25x
  root.addChild(sprite("outer (2)"));
  const title = root.addChild(bm("", "ElephantGold", 54, { x: 5, y: -352, maxWidth: 380 }));
  const x = root.addChild(closeButton(262, -430, close, 0.72));
  const state = store.getState;
  const row = (label, labelY, rowY, onStep) => {
    root.addChild(bm(label, "ElephantGold", 58, { y: labelY }));
    const view = stepper({ y: rowY, spread: 192, boxScale: 1.12, buttonScale: 0.74, textSize: 54, onStep });
    root.addChild(view);
    return view;
  };
  const bet = row("BET", -272, -190, (d) => state().stepBet(d));
  const coin = row("COIN VALUE", -84, 2, (d) => state().stepCoin(d));
  const total = row("TOTAL BET", 104, 190, (d) => state().stepTotal(d));
  // the label fits inside the green plate (about 270 x 70, centred 2.5 px above the picture's middle)
  const max = labelButton("bet-max", "BET MAX", "ElephantGold", 54, () => state().betMax(), { y: 318, maxWidth: 230, labelY: -3 });
  root.addChild(max);
  intro.pop.push(x, bet, coin, total, max);

  return bind((s) => {
    setBm(title, `BET MULTIPLIER ${betMultiplier(s)}x`);
    bet.setValue(String(s.bet));
    coin.setValue(money(s.coinCents));
    total.setValue(money(selectTotal(s)));
  });
}

// ---------------------------------------------------------------------------
// SYSTEM SETTINGS

const SETTING_ROWS = [
  { key: "ambientMusic", title: "AMBIENT MUSIC", desc: "TURN ON OR OFF THE GAME\nMUSIC" },
  { key: "soundFx", title: "SOUND FX", desc: "TURN ON OR OFF THE GAME\nSOUNDS" },
];

function buildSettings({ root, close, actions, intro }) {
  root.addChild(sprite("System_Setting_Popup"));
  intro.title = root.addChild(bm("SYSTEM SETTINGS", "ElephantGold", 100, { y: -318, maxWidth: 820 }));
  const x = root.addChild(closeButton(605, -392, close));
  intro.pop.push(x);

  // left: game history row between two gold lines, then the total bet
  root.addChild(
    new Graphics()
      .moveTo(-500, -168).lineTo(-40, -168)
      .moveTo(-500, -58).lineTo(-40, -58)
      .stroke({ color: 0xd9a64a, width: 3, alpha: 0.8 }),
  );
  const historyFace = new Container();
  historyFace.addChild(new Graphics().rect(-230, -40, 460, 80).fill({ color: 0xffffff, alpha: 0.001 }));
  historyFace.addChild(bm("GAME HISTORY", "ElephantGold", 46, { x: -210, anchorX: 0 }));
  historyFace.addChild(sprite("expand", { x: 200, scale: 1.05 }));
  const history = root.addChild(button(historyFace, () => actions.openHistory?.(), { x: -270, y: -113 }));
  history.setEnabled(false); // game history is disabled for now: greyed out, can't be tapped

  root.addChild(bm("TOTAL BET", "ElephantGold", 50, { x: -270, y: -10 }));
  const state = store.getState;
  const total = root.addChild(
    stepper({ x: -270, y: 80, spread: 175, boxScale: 1.05, buttonScale: 0.78, textSize: 50, onStep: (d) => state().stepTotal(d) }),
  );
  intro.pop.push(history, total);

  // right: one switch per setting, level with the left column
  const toggles = SETTING_ROWS.map((row, i) => {
    const y = -150 + i * 130;
    root.addChild(
      bm(row.title, "ElephantGold", 42, { x: 40, y, anchorX: 0, align: "left", maxWidth: 400 }),
      bm(row.desc, "ElephantBody", 22, { x: 42, y: y + 44, anchorX: 0, align: "left", leading: 22 }),
    );
    const widget = root.addChild(toggle({ x: 525, y: y + 16, onTap: () => state().toggleSetting(row.key) }));
    intro.pop.push(widget);
    return { key: row.key, widget };
  });

  return bind((s) => {
    total.setValue(money(selectTotal(s)));
    toggles.forEach(({ key, widget }) => widget.setOn(Boolean(s.settings[key])));
  });
}

// ---------------------------------------------------------------------------
// CONGRATULATIONS: YOU HAVE WON n FREE SPINS (tap anywhere to continue)

function buildCongrats({ root, close, back, front, data, intro }) {
  back.addChild(rays({ radius: 1300, count: 22, color: 0xffc94a, alpha: 0.13, seconds: 26, glowAlpha: 0.4 }));
  back.addChild(sparkleField({ width: 2300, height: 1300, count: 70, colors: FX_GOLD, size: [0.15, 0.45] }));
  root.addChild(sprite("Cong_popup"));

  // inside the frame, under its top border (it used to sit on the border)
  const title = root.addChild(sprite("C_txt", { y: -248, scale: 0.85 }));
  intro.title = title;
  const won = root.addChild(bm("YOU HAVE WON", "ElephantGold", 84, { y: -148 }));

  const box = root.addChild(new Container());
  box.y = 34;
  box.addChild(sprite("am-b", { scale: 1 }));
  box.addChild(sparkleField({ width: 760, height: 220, count: 26, colors: FX_PINK, size: [0.1, 0.3] }));
  const count = box.addChild(bm("0", "ElephantNumbers", 215, { y: -6 }));
  const freeSpins = root.addChild(sprite("free", { y: 250, scale: 1.2 }));
  const tapHint = root.addChild(bm("PRESS ANYWHERE TO CONTINUE", "ElephantGold", 44, { y: 345 }));
  gsap.to(tapHint, { alpha: 0.35, duration: 0.7, ease: "sine.inOut", yoyo: true, repeat: -1 });
  intro.pop.push(won, box, freeSpins);

  front.addChild(petalRain({ width: 2400, height: 1500, rate: 10 }));

  // the number counts up once the box has popped in, with a burst at the end
  const spins = data?.spins ?? 20;
  const counter = { value: 0 };
  gsap.to(counter, {
    value: spins,
    duration: Math.min(1.6, 0.4 + spins * 0.05),
    delay: 0.7,
    ease: "power1.out",
    onUpdate: () => setBm(count, String(Math.round(counter.value))),
    onComplete: () => {
      if (count.destroyed) return;
      gsap.fromTo(count.scale, { x: 1.35, y: 1.35 }, { x: 1, y: 1, duration: 0.5, ease: "back.out(3)" });
      const b = box.addChild(burst({ count: 70, speed: [300, 950], colors: [...FX_GOLD, ...FX_PINK] }));
      b.y = -6;
    },
  });

  root.tapToClose = true;
  return () => gsap.killTweensOf([counter, tapHint]);
}

// ---------------------------------------------------------------------------

const BUILDERS = {
  rules: buildRules,
  buy: buildBuy,
  autoplay: buildAutoplay,
  bet: buildBet,
  settings: buildSettings,
  congrats: buildCongrats,
};

// the size of each popup's frame (for the sparkles along its edge)
const FRAME = {
  rules: "rules-outer",
  buy: "popup",
  autoplay: "border",
  bet: "outer",
  settings: "System_Setting_Popup",
  congrats: "Cong_popup",
};

export function createPopups(layer, actions) {
  let landscape = true;
  let openName = null;
  let openData = null;
  let shell = null;
  let unbind = null;
  let onClosed = null;

  function discard() {
    unbind?.();
    unbind = null;
    if (shell) {
      destroyTree(shell);
      shell = null;
    }
  }

  function close() {
    if (!openName) return;
    const name = openName;
    openName = null;
    store.setState({ betPanelOpen: false });
    const leaving = shell;
    const panel = leaving.panel;
    shell = null;
    unbind?.();
    unbind = null;
    leaving.interactiveChildren = false; // fading out: let taps through
    sound.play("popupClose");
    gsap.killTweensOf(panel.scale);
    gsap.to(panel.scale, { x: panel.scale.x * 0.86, y: panel.scale.y * 0.86, duration: 0.2, ease: "power2.in" });
    gsap.to(leaving, {
      alpha: 0,
      duration: 0.22,
      onComplete: () => destroyTree(leaving),
    });
    const done = onClosed;
    onClosed = null;
    done?.(name);
  }

  function open(name, data = null, animate = true, closedCallback = null) {
    if (!BUILDERS[name]) return;
    discard();
    openName = name;
    openData = data;
    sound.play(name === "congrats" ? "freeSpinsWon" : "popupOpen");
    if (closedCallback) onClosed = closedCallback;
    const orientation = landscape ? "landscape" : "portrait";
    shell = layer.addChild(new Container());
    // the bet panel sits over the live screen: lighter scrim
    const scrim = shell.addChild(dim(name === "bet" ? 0.25 : 0.72, close));
    store.setState({ betPanelOpen: name === "bet" });

    const panel = shell.addChild(new Container());
    const [x, y] = POPUP_CENTER[orientation][name];
    const scale = POPUP_SCALE[orientation][name] ?? 1;
    panel.position.set(x, y);
    panel.scale.set(scale);
    panel.eventMode = "static"; // taps on the panel must not reach the scrim
    shell.panel = panel;

    const back = panel.addChild(new Container());   // rays etc. behind the frame
    const root = panel.addChild(new Container());   // the popup itself
    const front = new Container();                  // petals etc. over it
    const intro = { title: null, pop: [] };
    unbind = BUILDERS[name]({ root, close, actions, landscape, data, back, front, intro }) ?? null;
    panel.addChild(front);

    // stars twinkling along the frame's edge
    const frame = tex(FRAME[name]);
    front.addChild(sparkleField({
      width: frame.width * 0.94,
      height: frame.height * 0.9,
      edge: 60,
      count: Math.round((frame.width + frame.height) / 45),
      size: [0.12, 0.4],
    }));

    // congratulations: a tap anywhere continues
    if (root.tapToClose) {
      scrim.removeAllListeners();
      scrim.on("pointertap", close);
      panel.on("pointertap", close);
      panel.cursor = "pointer";
    }

    if (!animate) return;
    shell.alpha = 0;
    gsap.to(shell, { alpha: 1, duration: 0.22 });
    gsap.fromTo(panel.scale, { x: scale * 0.55, y: scale * 0.55 }, { x: scale, y: scale, duration: 0.55, ease: "back.out(1.6)" });
    gsap.fromTo(panel, { y: y + 70 }, { y, duration: 0.55, ease: "back.out(1.4)" });

    // title drops in from above
    if (intro.title) {
      const t = intro.title;
      gsap.fromTo(t, { y: t.y - 120, alpha: 0 }, { y: t.y, alpha: 1, duration: 0.6, delay: 0.18, ease: "bounce.out" });
    }
    // buttons and boxes pop in one by one
    intro.pop.forEach((view, i) => {
      const sx = view.scale.x;
      const sy = view.scale.y;
      gsap.fromTo(
        view.scale,
        { x: 0, y: 0 },
        { x: sx, y: sy, duration: 0.4, delay: 0.25 + i * 0.05, ease: "back.out(2.6)" },
      );
    });
    // gold sparks burst from the top of the frame as it lands
    gsap.delayedCall(0.3, () => {
      if (!front.destroyed) {
        const spark = front.addChild(burst({ count: 55, speed: [250, 800], spreadY: 0.6 }));
        spark.y = -frame.height * 0.38;
      }
    });
  }

  return {
    open,
    close,
    isOpen: () => openName !== null,
    current: () => openName,
    setOrientation(isLandscape) {
      landscape = isLandscape;
      if (openName) open(openName, openData, false);
    },
  };
}
