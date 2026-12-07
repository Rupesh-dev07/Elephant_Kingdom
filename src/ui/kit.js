// Small widgets shared by the HUD and the popups.
import {
  BitmapText,
  ColorMatrixFilter,
  Container,
  FillGradient,
  Graphics,
  Rectangle,
  Sprite,
  Text,
} from "pixi.js";
import gsap from "gsap";
import { FONT, tex } from "../assets.js";
import { addShine, ripple } from "./fx.js";
import { sound } from "../audio/sound.js";

export function sprite(name, { x = 0, y = 0, scale = 1, anchor = 0.5 } = {}) {
  const view = new Sprite(tex(name));
  view.anchor.set(anchor);
  view.position.set(x, y);
  view.scale.set(scale);
  return view;
}

const verticalGradient = (stops) =>
  new FillGradient({
    type: "linear",
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    textureSpace: "local",
    colorStops: stops.map((color, i) => ({
      offset: i / (stops.length - 1),
      color,
    })),
  });

export const GOLD = () => verticalGradient(["#ffe27a", "#ffb31a", "#e8791a"]);
export const TEAL = () => verticalGradient(["#7df0ff", "#27b9d6", "#1887a8"]);
export const WIN_GOLD = () => verticalGradient(["#ffd86b", "#f09a1a", "#9c4a0c"]);

export const OUTLINE = { color: "#3b2410", width: 5, join: "round" };

export function text(
  value,
  {
    x = 0,
    y = 0,
    size = 32,
    font = "sans",
    fill = "#ffffff",
    stroke,
    anchor = 0.5,
    anchorX,
    anchorY,
    bold = false,
    wrap,
    align = "center",
    leading,
    shadow = false,
  } = {},
) {
  const view = new Text({
    text: value,
    style: {
      fontFamily: FONT[font],
      fontSize: size,
      fontWeight: bold ? "bold" : "normal",
      fill,
      align,
      ...(stroke ? { stroke } : {}),
      ...(wrap ? { wordWrap: true, wordWrapWidth: wrap } : {}),
      ...(leading ? { lineHeight: leading } : {}),
      ...(shadow
        ? {
          dropShadow: {
            color: "#000000",
            alpha: 0.6,
            blur: 4,
            distance: 3,
            angle: Math.PI / 2,
          },
        }
        : {}),
    },
  });
  view.anchor.set(anchorX ?? anchor, anchorY ?? anchor);
  view.position.set(x, y);
  return view;
}

/**
 * Bitmap text (fonts made by tools/bitmap-fonts, loaded in assets.js):
 * ElephantGold, ElephantNumbers, ElephantSilver, ElephantWhite, ElephantBody.
 * maxWidth shrinks it (never grows) to fit; wrap word-wraps at that width.
 */
export function bm(
  value,
  font,
  size,
  { x = 0, y = 0, anchor = 0.5, anchorX, anchorY, tint, align = "center", wrap, leading, maxWidth } = {},
) {
  const view = new BitmapText({
    text: value,
    style: {
      fontFamily: font,
      fontSize: size,
      align,
      ...(leading ? { lineHeight: leading } : {}),
      ...(wrap ? { wordWrap: true, wordWrapWidth: wrap } : {}),
    },
  });
  view.anchor.set(anchorX ?? anchor, anchorY ?? anchor);
  view.position.set(x, y);
  if (tint !== undefined) view.tint = tint;
  view.maxWidth = maxWidth;
  if (maxWidth) fitWidth(view, maxWidth);
  return view;
}

/** shrinks a view (never grows it) so it is at most maxWidth wide */
export function fitWidth(view, maxWidth) {
  view.scale.set(1);
  if (view.width > maxWidth) view.scale.set(maxWidth / view.width);
  return view;
}

/** sets a bitmap text's value and keeps it inside its maxWidth */
export function setBm(view, value) {
  if (view.text === value) return;
  view.text = value;
  if (view.maxWidth) fitWidth(view, view.maxWidth);
}

let brightFilter = null;
let greyFilter = null;
const hoverFilter = () => {
  if (!brightFilter) {
    brightFilter = new ColorMatrixFilter();
    brightFilter.brightness(1.18, false);
  }
  return brightFilter;
};
const disabledFilter = () => {
  if (!greyFilter) {
    greyFilter = new ColorMatrixFilter();
    greyFilter.desaturate();
  }
  return greyFilter;
};

/**
 * Wraps a view in a pressable button. The animation runs on an inner
 * container, so the hit area does not shrink under the pointer.
 *   hover:    grows a little and brightens
 *   press:    squashes down; release springs back with a small overshoot
 *   tap:      no ripple unless ripple: true
 *   disabled: greyed out and dimmed
 * click: false = no click sound (e.g. Spin, which has its own)
 */
export function button(view, onTap, { x = 0, y = 0, scale = 1, click = true, ripple: withRipple = false } = {}) {
  const root = new Container();
  const inner = new Container();
  inner.addChild(view);
  root.addChild(inner);
  root.position.set(x, y);
  root.scale.set(scale);
  root.eventMode = "static";
  root.cursor = "pointer";

  let enabled = true;
  let over = false;
  const to = (s, duration, ease = "power2.out") =>
    gsap.to(inner.scale, { x: s, y: s, duration, ease, overwrite: true });

  root.on("pointerover", () => {
    over = true;
    if (!enabled) return;
    to(1.06, 0.15);
    inner.filters = [hoverFilter()];
  });
  root.on("pointerout", () => {
    over = false;
    to(1, 0.2);
    if (enabled) inner.filters = null;
  });
  root.on("pointerdown", () => enabled && to(0.9, 0.07, "power1.out"));
  const release = () => enabled && to(over ? 1.06 : 1, 0.45, "back.out(3)");
  root.on("pointerup", release);
  root.on("pointerupoutside", release);
  root.on("pointertap", () => {
    if (!enabled) return;
    if (click) sound.play("click");
    if (withRipple) {
      const b = view.getLocalBounds();
      ripple(inner, {
        x: b.x + b.width / 2,
        y: b.y + b.height / 2,
        radius: Math.max(b.width, b.height) * 0.55,
        width: Math.max(4, b.width * 0.03),
      });
    }
    onTap();
  });
  root.on("destroyed", () => gsap.killTweensOf(inner.scale));

  root.setEnabled = (value) => {
    if (enabled === value) return;
    enabled = value;
    root.cursor = value ? "pointer" : "default";
    root.alpha = value ? 1 : 0.6;
    inner.filters = value ? (over ? [hoverFilter()] : null) : [disabledFilter()];
    if (!value) to(1, 0.15);
  };
  root.inner = inner;
  return root;
}

/** a picture button whose picture gets a light sweep every few seconds */
export function shinyButton(name, onTap, opts = {}) {
  const face = new Container();
  face.addChild(sprite(name));
  addShine(face, opts.shine);
  return button(face, onTap, opts);
}

/**
 * − [ value ] +   (bet popup, settings total bet)
 * box: the value box picture, spread: px from the centre to each button
 */
export function stepper({ x = 0, y = 0, spread = 175, box = "Sys_box", boxScale = 1, buttonScale = 0.7, textSize = 52, onStep }) {
  const root = new Container();
  root.position.set(x, y);
  root.addChild(sprite(box, { scale: boxScale }));
  const boxWidth = tex(box).width * boxScale;
  const value = root.addChild(bm("", "ElephantWhite", textSize, { maxWidth: boxWidth - 30 }));
  const minus = button(sprite("minus"), () => onStep(-1), { x: -spread, scale: buttonScale });
  const plus = button(sprite("plus"), () => onStep(1), { x: spread, scale: buttonScale });
  root.addChild(minus, plus);
  root.setValue = (label) => {
    if (value.text === label) return;
    setBm(value, label);
    // the new value pops in
    const s = value.scale.x;
    gsap.fromTo(value, { alpha: 0.4 }, { alpha: 1, duration: 0.2 });
    gsap.fromTo(value.scale, { x: s * 1.18, y: s * 1.18 }, { x: s, y: s, duration: 0.3, ease: "back.out(3)" });
  };
  root.on("destroyed", () => gsap.killTweensOf([value, value.scale]));
  root.minus = minus;
  root.plus = plus;
  return root;
}

/**
 * Settings switch: teal with the elephant knob when on, grey when off. The
 * two pictures cross-fade and the switch gives a little bounce.
 */
export function toggle({ x, y, scale = 1, onTap }) {
  const face = new Container();
  const on = face.addChild(sprite("Sys_sound_Fx"));
  const off = face.addChild(sprite("disable_buttom"));
  const root = button(face, onTap, { x, y, scale, ripple: false });
  let current = null;
  root.setOn = (value) => {
    if (current === value) return;
    const first = current === null;
    current = value;
    if (first) {
      on.alpha = value ? 1 : 0;
      off.alpha = value ? 0 : 1;
      return;
    }
    gsap.to(on, { alpha: value ? 1 : 0, duration: 0.18 });
    gsap.to(off, { alpha: value ? 0 : 1, duration: 0.18 });
    gsap.fromTo(face.scale, { x: 1.12, y: 0.9 }, { x: 1, y: 1, duration: 0.5, ease: "elastic.out(1, 0.5)" });
  };
  root.on("destroyed", () => gsap.killTweensOf([on, off, face.scale]));
  return root;
}

/** the DOUBLE CHANCE switch: ON / OFF pill with the gold arrow knob sliding across */
export function arrowToggle({ x, y, scale = 1, onTap }) {
  const face = new Container();
  const on = face.addChild(sprite("on"));
  const off = face.addChild(sprite("off"));
  // The pill's teal channel is 200x45 (picture px), centred 1.5 px above the
  // middle of the "on" / "off" art. The knob is sized to fill half of it.
  const CHANNEL = { width: 200, height: 45, y: -1.5 };
  const knobScale = (CHANNEL.height + 4) / tex("arrow_Max").height;
  const knob = face.addChild(sprite("arrow_Max", { y: CHANNEL.y }));
  knob.scale.set(knobScale);
  const travel = (CHANNEL.width - tex("arrow_Max").width * knobScale) / 2;
  const root = button(face, onTap, { x, y, scale, ripple: false });
  let current = null;
  root.setOn = (value) => {
    if (current === value) return;
    const first = current === null;
    current = value;
    on.visible = value;
    off.visible = !value;
    // the art's arrow points left: on = knob right pointing left, off = knob left pointing right
    knob.scale.x = value ? knobScale : -knobScale;
    const target = value ? travel : -travel;
    if (first) knob.x = target;
    else gsap.to(knob, { x: target, duration: 0.3, ease: "back.out(2)" });
  };
  root.on("destroyed", () => gsap.killTweensOf(knob));
  return root;
}

/** autoplay option: box (ticked / empty) + two-line gold label */
export function checkbox({ x, y, lines, scale = 0.09, labelSize = 44, onTap }) {
  const face = new Container();
  const empty = face.addChild(sprite("Autoplay_box", { scale }));
  const ticked = face.addChild(sprite("box1", { scale }));
  const half = (tex("Autoplay_box").width * scale) / 2;
  face.addChild(
    bm(lines, "ElephantGold", labelSize, {
      x: half + 14,
      anchorX: 0,
      align: "left",
      leading: labelSize * 0.82,
    }),
  );
  const root = button(face, onTap, { x, y, ripple: false });
  let current = null;
  root.setChecked = (value) => {
    if (current === value) return;
    const first = current === null;
    current = value;
    empty.visible = !value;
    ticked.visible = value;
    if (!first && value) {
      gsap.fromTo(ticked.scale, { x: scale * 1.35, y: scale * 1.35 }, { x: scale, y: scale, duration: 0.35, ease: "back.out(3)" });
    }
  };
  root.on("destroyed", () => gsap.killTweensOf(ticked.scale));
  return root;
}

/**
 * Horizontal slider on the teal track: gold fill + flower knob. onChange
 * receives integer values within [min, max].
 */
export function slider({ x, y, scale = 1, min, max, onChange }) {
  const root = new Container();
  root.position.set(x, y);
  root.scale.set(scale);
  root.addChild(sprite("slider-outer"));
  const fill = root.addChild(sprite("slider-uper", { y: 12 }));
  const half = tex("slider-uper").width / 2 - 6; // the knob's travel either side
  const fillMask = root.addChild(new Graphics());
  fill.mask = fillMask;
  const knob = root.addChild(sprite("sliderup", { y: 12, scale: 0.95 }));

  let current = min;
  const draw = () => {
    const px = -half + ((current - min) / (max - min)) * half * 2;
    knob.x = px;
    fillMask.clear().rect(-half - 10, -50, px + half + 10, 100).fill(0xffffff);
  };

  const fromPointer = (event) => {
    const local = root.toLocal(event.global);
    const ratio = Math.max(0, Math.min(1, (local.x + half) / (half * 2)));
    const value = Math.round(min + ratio * (max - min));
    if (value !== current) onChange(value);
  };

  root.hitArea = new Rectangle(-half - 60, -70, half * 2 + 120, 140);
  root.eventMode = "static";
  root.cursor = "pointer";
  let dragging = false;
  const grab = (on) =>
    gsap.to(knob.scale, { x: on ? 1.15 : 0.95, y: on ? 1.15 : 0.95, duration: 0.2, ease: "back.out(2)" });
  root.on("pointerdown", (event) => {
    dragging = true;
    grab(true);
    fromPointer(event);
  });
  root.on("globalpointermove", (event) => dragging && fromPointer(event));
  const release = () => {
    if (dragging) grab(false);
    dragging = false;
  };
  root.on("pointerup", release);
  root.on("pointerupoutside", release);
  root.on("destroyed", () => gsap.killTweensOf(knob.scale));

  root.setValue = (value) => {
    current = value;
    draw();
  };
  return root;
}

/**
 * Destroys a container after killing every gsap tween on it and on anything
 * inside it (and their scale / position). A tween still running on a
 * destroyed view throws on every frame and stops all other gsap animation.
 */
export function destroyTree(root) {
  if (!root || root.destroyed) return;
  const targets = [];
  const walk = (node) => {
    targets.push(node, node.scale, node.position);
    node.children?.forEach(walk);
  };
  walk(root);
  gsap.killTweensOf(targets);
  root.destroy({ children: true });
}

/** Full-screen scrim that also blocks input to whatever sits behind it. */
export function dim(alpha, onTap) {
  const scrim = new Graphics()
    .rect(-6000, -6000, 15000, 15000)
    .fill({ color: 0x000000, alpha });
  scrim.eventMode = "static";
  if (onTap) scrim.on("pointertap", onTap);
  return scrim;
}
