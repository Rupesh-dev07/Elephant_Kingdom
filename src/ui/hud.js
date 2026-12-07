// The game screen around the reels: logo, ways box, the wooden signs on the
// left (Buy Free Spins, price, Bet, Double Chance), credit / bet readouts,
// message line and the spin cluster (speed dial, spin, -, +, autoplay).
// UI only: every button calls an action (openPopup, spinPressed...) or a
// store setter.
import { Circle, Container, Graphics, Sprite } from "pixi.js";
import gsap from "gsap";
import { HUD, WAYS_LABEL } from "../config/uiConfig.js";
import { image } from "../assets.js";
import { IDLE_MESSAGE, money, moneyWhole, selectBuyCost, selectTotal, store } from "./store.js";
import { arrowToggle, bm, button, destroyTree, setBm, sprite } from "./kit.js";
import { addShine, glowPulse, sparkleField } from "./fx.js";

const HINT = "HOLD SPACE FOR TURBO SPIN";

function buildSoundButton(cfg, onTap) {
  const r = cfg.radius;
  const face = new Container();
  face
    .addChild(new Graphics())
    .circle(0, 0, r)
    .fill({ color: 0x1b1712, alpha: 0.75 })
    .stroke({ color: 0xc89b53, width: 2 });
  face
    .addChild(new Graphics())
    .poly([-10, -4, -4, -4, 3, -10, 3, 10, -4, 4, -10, 4])
    .fill(0xf0e6d2);
  const waves = face
    .addChild(new Graphics())
    .arc(4, 0, 9, -0.8, 0.8)
    .stroke({ color: 0xf0e6d2, width: 2 });
  const mute = face
    .addChild(new Graphics())
    .moveTo(-12, 12)
    .lineTo(12, -12)
    .stroke({ color: 0xd8342a, width: 3 });
  const root = button(face, onTap, { ...cfg, ripple: false });
  root.setOn = (on) => {
    waves.visible = on;
    mute.visible = !on;
  };
  return root;
}

/** a teal / cream sign with words on it (picture px), as a button */
function sign(picture, cfg, lines, onTap) {
  const face = new Container();
  face.addChild(sprite(picture));
  addShine(face, { every: 5 + Math.random() * 2, alpha: 0.35 });
  const views = lines.map(([value, font, size, y, opts]) => face.addChild(bm(value, font, size, { y, ...opts })));
  const root = button(face, onTap, cfg);
  root.lines = views;
  return root;
}

/**
 * a board with a title and a value (free spins), on a sign picture: not a button.
 * board.value is the value's text (the multiplier flies to it); setValue pops it.
 */
function infoBoard(art, cfg, title, value, { titleSize = 62, titleY, valueSize = 84, valueY, width }) {
  const root = new Container();
  root.position.set(cfg.x, cfg.y);
  root.scale.set(cfg.scale);
  root.homeScale = cfg.scale;
  art.anchor?.set(0.5);
  root.addChild(art);
  // positions in picture px (inside the art's inner panel)
  root.addChild(bm(title, "ElephantGold", titleSize, { y: titleY, maxWidth: width, leading: titleSize * 0.9 }));
  root.value = root.addChild(bm(value, "ElephantNumbers", valueSize, { y: valueY, maxWidth: width }));
  root.setValue = (text) => {
    if (root.value.text === String(text)) return;
    gsap.killTweensOf(root.value.scale);
    setBm(root.value, String(text));   // also resets the scale (fit to maxWidth)
    gsap.fromTo(root.value.scale, { x: root.value.scale.x * 1.3, y: root.value.scale.y * 1.3 },
      { x: root.value.scale.x, y: root.value.scale.y, duration: 0.35, ease: "back.out(3)" });
  };
  return root;
}

/** the speed dial over the spin button: 1, 2 or 3 gold arrows lit */
function buildSpeedDial(cfg, onTap) {
  const face = new Container();
  face.addChild(sprite("spin-turbo-bg"));
  const SLOTS = [
    { x: -36, y: -4, rotation: -0.45 },
    { x: 0, y: -16, rotation: 0 },
    { x: 36, y: -4, rotation: 0.45 },
  ];
  const golds = SLOTS.map((slot) => {
    face.addChild(sprite("turbo-arrow1", slot)).rotation = slot.rotation;
    const gold = face.addChild(sprite("turbo-s-arrow1", slot));
    gold.rotation = slot.rotation;
    return gold;
  });
  const dial = button(face, onTap, { ...cfg, ripple: false });
  dial.setSpeed = (speed) =>
    golds.forEach((gold, index) => {
      const lit = index <= speed;
      if (gold.visible === lit) return;
      gold.visible = lit;
      if (lit) gsap.fromTo(gold.scale, { x: 1.8, y: 1.8 }, { x: 1, y: 1, duration: 0.3, ease: "back.out(3)" });
    });
  return dial;
}

function buildReadout(cfg, label) {
  const root = new Container();
  const labelRight = cfg.labelRight !== undefined;
  root.addChild(
    bm(label, "ElephantGold", cfg.size, {
      x: cfg.labelRight ?? cfg.labelX,
      y: cfg.y,
      anchorX: labelRight ? 1 : 0,
    }),
  );
  const value = root.addChild(bm("", "ElephantWhite", cfg.size, { x: cfg.valueX, y: cfg.y, anchorX: 0 }));
  root.setValue = (text) => setBm(value, text);
  return root;
}

export function createHud(layer, landscape, actions) {
  const cfg = landscape ? HUD.landscape : HUD.portrait;
  const root = layer.addChild(new Container());
  const add = (...views) => root.addChild(...views);
  const state = store.getState;
  const open = (name) => () => actions.openPopup?.(name);

  // ---- logo, with a few stars twinkling over it
  const logo = add(new Container());
  logo.position.set(cfg.logo.x, cfg.logo.y);
  logo.scale.set(cfg.logo.scale);
  logo.addChild(sprite("logo"));
  logo.addChild(sparkleField({ width: 780, height: 220, count: 16, size: [0.2, 0.5] }));
  gsap.to(logo, { y: cfg.logo.y - 6, duration: 2.2, ease: "sine.inOut", yoyo: true, repeat: -1 });

  // ---- ways box
  const ways = add(new Container());
  ways.position.set(cfg.ways.x, cfg.ways.y);
  ways.addChild(sprite("box")).scale.set(cfg.ways.sx, cfg.ways.sy);
  const waysText = ways.addChild(bm(WAYS_LABEL, "ElephantNumbers", cfg.ways.textSize, { y: -2, maxWidth: 230 * cfg.ways.sx }));

  // ---- the wooden hangers and signs
  const hangers = [];
  for (const key of ["hanger", "hangerBuy", "hangerDouble"]) {
    if (!cfg[key]) continue;
    const h = add(sprite("Wooden-frame", cfg[key]));
    h.scale.set(cfg[key].sx, cfg[key].sy);
    h.homeY = cfg[key].y;
    hangers.push(h);
  }
  // Text y values centre the letters on each sign's inner panel, which sits
  // 4-7 px above the middle of its picture (the art has a shadow at the bottom).
  // Inner panels (picture px): buy-free 333x271, bet-bg 334x109, bet 348x145.
  const buy = add(sign("buy-free", cfg.buy, [["BUY\nFREE\nSPINS", "ElephantGold", 88, -7, { leading: 78, maxWidth: 290 }]], open("buy")));
  const buyPrice = add(sign("bet-bg", cfg.buyPrice, [["", "ElephantWhite", 80, -3, { tint: 0xd0281c, maxWidth: 280 }]], open("buy")));
  const betSign = add(sign("bet", cfg.betSign, [
    ["BET", "ElephantGold", 76, -46, {}],
    ["", "ElephantGold", 76, 31, { maxWidth: 300 }],
  ], open("bet")));

  // double chance: the card, its words and the ON / OFF switch
  const double = add(new Container());
  double.position.set(cfg.double.x, cfg.double.y);
  double.scale.set(cfg.double.scale);
  double.addChild(sprite("double"));
  // inner panel 306x276 (picture px), centred 4 px above the middle
  double.addChild(
    bm("DOUBLE", "ElephantGold", 80, { y: -100, maxWidth: 270 }),
    bm("CHANCE TO\nWIN FEATURE", "ElephantGold", 48, { y: -22, leading: 46, maxWidth: 270 }),
  );
  const doubleSwitch = double.addChild(arrowToggle({ x: 0, y: 84, onTap: () => state().toggleDoubleChance() }));

  // ---- free spins: two boards on the hanger, and the TUMBLE WIN box in the logo's place
  const fs = cfg.freeSpins;
  const multiplierBoard = add(infoBoard(sprite("bet"), fs.multiplier, "MULTIPLIER", "x1", { titleY: -44, valueY: 30, width: 320 }));
  // free_game_left.png: a tall teal card (194×272): FREE SPINS over the count
  const spinsBoard = add(infoBoard(new Sprite(image("freeGameLeft")), fs.spinsLeft, "FREE\nSPINS", "0",
    { titleSize: 40, titleY: -70, valueSize: 96, valueY: 50, width: 160 }));
  [multiplierBoard, spinsBoard].forEach((b) => (b.visible = false));
  // tumble_win_box.png (405×169, cream panel inside): TUMBLE WIN over the amount
  const tumbleBox = add(new Container());
  tumbleBox.position.set(fs.tumbleWin.x, fs.tumbleWin.y);
  tumbleBox.scale.set(fs.tumbleWin.scale);
  const tumbleArt = tumbleBox.addChild(new Sprite(image("tumbleWinBox")));
  tumbleArt.anchor.set(0.5);
  tumbleBox.addChild(bm("TUMBLE WIN", "ElephantGold", 40, { y: -34, maxWidth: 320 }));
  const tumbleAmount = tumbleBox.addChild(bm("", "ElephantNumbers", 70, { y: 22, maxWidth: 330 }));
  tumbleBox.visible = false;
  const baseSigns = [buy, buyPrice, betSign, double];

  // ---- menu, info, sound
  const menu = add(button(sprite("menu"), open("settings"), cfg.menu));
  const info = add(button(sprite("info"), open("rules"), cfg.info));
  let soundButton = null;
  if (cfg.sound) soundButton = add(buildSoundButton(cfg.sound, () => state().toggleAllSound()));

  // ---- credit / bet, message
  const credit = add(buildReadout(cfg.credit, "CREDIT"));
  const bet = add(buildReadout(cfg.bet, "BET"));
  const message = add(bm(HINT, "ElephantWhite", cfg.message.size, { x: cfg.message.x, y: cfg.message.y, maxWidth: landscape ? 560 : 1150 }));

  // ---- spin cluster
  const dial = add(buildSpeedDial(cfg.dial, () => state().cycleSpeed()));
  const spinFace = new Container();
  const spinGlow = spinFace.addChild(glowPulse(sprite("spinn1"), { color: 0xffe08a, scale: 1.25, alpha: [0.15, 0.45], seconds: 1.4 }));
  const spinImage = spinFace.addChild(sprite("spinn1"));
  const spin = add(button(spinFace, () => actions.spinPressed?.(), { ...cfg.spin, click: false }));
  spin.hitArea = new Circle(0, 0, spinImage.texture.width / 2); // round button: square corners don't count
  const minus = add(button(sprite("spin-remove"), open("bet"), cfg.minus));
  const plus = add(button(sprite("add-spin"), open("bet"), cfg.plus));
  const autoplayFace = new Container();
  autoplayFace.addChild(sprite("autoplay"));
  const autoplayLabel = autoplayFace.addChild(bm("AUTOPLAY", "ElephantWhite", 96, { maxWidth: 480 }));
  // while autoplay runs it is the STOP button (with the spins left)
  const openAutoplay = open("autoplay");
  const autoplay = add(button(autoplayFace, () => (state().autoplayLeft > 0 ? actions.stopAutoplay?.() : openAutoplay()), cfg.autoplay));

  let spinTween = null;
  const setSpinning = (on) => {
    if (on && !spinTween) {
      spinTween = gsap.to(spinImage, { rotation: `+=${Math.PI * 2}`, duration: 0.6, ease: "none", repeat: -1 });
      spinGlow.visible = false;
    } else if (!on && spinTween) {
      spinTween.kill();
      spinTween = null;
      spinGlow.visible = true;
      // finish the turn and settle with a small overshoot
      const target = Math.ceil(spinImage.rotation / (Math.PI * 2)) * Math.PI * 2;
      gsap.to(spinImage, { rotation: target, duration: 0.45, ease: "back.out(2)" });
    }
  };

  // a value that changes gets a small pop
  const bump = (view) => gsap.fromTo(view.scale, { x: view.scale.x * 1.1, y: view.scale.y * 1.1 }, { x: view.scale.x, y: view.scale.y, duration: 0.3, ease: "back.out(3)" });
  let lastTotal = null;

  // free spins on / off: the base signs go, the hanger slides down onto the
  // FREE SPINS / MULTIPLIER boards (and back). first = no animation (HUD rebuilt mid free spins)
  let inFreeSpins = null;
  const setFreeSpinsMode = (on, first) => {
    if (on === inFreeSpins) return;
    inFreeSpins = on;
    const seconds = first ? 0 : 0.5;
    baseSigns.forEach((view) => {
      gsap.killTweensOf(view);
      if (on) gsap.to(view, { alpha: 0, duration: seconds * 0.6, onComplete: () => (view.visible = false) });
      else {
        view.visible = true;
        gsap.to(view, { alpha: 1, duration: seconds, delay: seconds * 0.6 });
      }
    });
    hangers.forEach((h) => {
      gsap.killTweensOf(h);
      gsap.to(h, { y: h.homeY + (on ? fs.hangerDrop : 0), duration: seconds, delay: on ? seconds * 0.4 : 0, ease: on ? "bounce.out" : "power2.inOut" });
    });
    [multiplierBoard, spinsBoard].forEach((board, i) => {
      gsap.killTweensOf(board.scale);
      if (on) {
        board.visible = true;
        gsap.fromTo(board.scale, { x: 0, y: 0 }, { x: board.homeScale, y: board.homeScale, duration: seconds || 0.001, delay: seconds * (0.8 + i * 0.15), ease: "back.out(2)" });
      } else {
        gsap.to(board.scale, { x: 0, y: 0, duration: seconds * 0.5, ease: "back.in(2)", onComplete: () => (board.visible = false) });
      }
    });
  };

  // the round's tumble win replaces the logo while it is set (free spins)
  let showingTumble = false;
  const setTumbleWin = (cents) => {
    const on = cents !== null && cents !== undefined;
    if (on) {
      const text = money(cents);
      if (tumbleAmount.text !== text) {
        gsap.killTweensOf(tumbleAmount.scale);
        setBm(tumbleAmount, text);
        if (showingTumble) bump(tumbleAmount);
      }
    }
    if (on === showingTumble) return;
    showingTumble = on;
    gsap.killTweensOf([logo, tumbleBox]);
    const [show, hide] = on ? [tumbleBox, logo] : [logo, tumbleBox];
    gsap.to(hide, { alpha: 0, duration: 0.25, onComplete: () => (hide.visible = false) });
    show.visible = true;
    show.alpha = 0;
    gsap.to(show, { alpha: 1, duration: 0.3, delay: 0.15 });
    if (show === logo) gsap.to(logo, { y: cfg.logo.y - 6, duration: 2.2, ease: "sine.inOut", yoyo: true, repeat: -1, delay: 0.45 });
  };

  const render = (s) => {
    setFreeSpinsMode(Boolean(s.freeSpins), inFreeSpins === null);
    if (s.freeSpins) {
      spinsBoard.setValue(s.freeSpins.left);
      multiplierBoard.setValue(`x${s.freeSpins.multiplier}`);
    }
    setTumbleWin(s.tumbleWinCents);
    credit.setValue(money(s.creditCents));
    const total = selectTotal(s);
    bet.setValue(money(total));
    setBm(buyPrice.lines[0], moneyWhole(selectBuyCost(s)));
    setBm(betSign.lines[1], money(total));
    if (lastTotal !== null && lastTotal !== total) bump(betSign.lines[1]);
    lastTotal = total;
    setBm(waysText, s.ways === null ? WAYS_LABEL : s.ways.toLocaleString("en-US"));
    doubleSwitch.setOn(s.doubleChance);
    dial.setSpeed(s.speed);
    soundButton?.setOn(s.settings.ambientMusic || s.settings.soundFx);

    const m = s.message;
    setBm(message, m === IDLE_MESSAGE || !m?.main ? HINT : [m.gold, m.main, m.sub].filter(Boolean).join(" "));

    const auto = s.autoplayLeft > 0;
    const idle = s.phase === "idle" && !auto;   // between autoplay rounds counts as busy
    const betOpen = s.betPanelOpen;
    setBm(autoplayLabel, auto ? `STOP (${s.autoplayLeft})` : "AUTOPLAY");
    [menu, info, buy, buyPrice].forEach((view) => view.setEnabled(idle));
    buy.setEnabled(idle && !s.doubleChance); // no buying while double chance is on
    buyPrice.setEnabled(idle && !s.doubleChance);
    [betSign, minus, plus].forEach((view) => view.setEnabled(idle && !betOpen));
    autoplay.setEnabled(auto || (idle && !betOpen));
    doubleSwitch.setEnabled(idle);
    // while the reels spin SPIN stays pressable: it stops them (quick stop)
    spin.setEnabled((idle || auto || s.phase === "spinning") && !betOpen);
    setSpinning(s.phase === "spinning");
  };

  render(state());
  const unsubscribe = store.subscribe(render);

  const destroy = () => {
    unsubscribe();
    spinTween?.kill();
    destroyTree(root);
  };
  // where the free spins multiplier flies to (game.js: actions.hudAnchor)
  destroy.anchors = { multiplier: multiplierBoard.value, tumbleWin: tumbleAmount };
  return destroy;
}
