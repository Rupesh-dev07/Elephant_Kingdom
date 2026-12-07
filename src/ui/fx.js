// Particle and light effects for the popups and buttons. Everything runs on
// Ticker.shared and cleans itself up when its container is destroyed.
// Positions are relative to the container's (0,0), usually a popup's centre.
import {
  Container,
  Graphics,
  Particle,
  ParticleContainer,
  Sprite,
  Texture,
  Ticker,
} from "pixi.js";
import gsap from "gsap";

const rand = ([min, max]) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export const FX_GOLD = [0xffe9a0, 0xffc94a, 0xfff6d6, 0xffb02e];
export const FX_PINK = [0xff8fd0, 0xffc2e6, 0xff5fb8, 0xffe0f2];

// ---- textures, drawn once on a canvas and shared ---------------------------

const cache = {};

function canvasTexture(key, size, draw) {
  if (cache[key]) return cache[key];
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d"), size);
  cache[key] = Texture.from(canvas);
  return cache[key];
}

/** soft round glow dot (white, tinted per particle) */
export const dotTexture = () =>
  canvasTexture("dot", 64, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.8)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

/** four-point twinkle star with a soft core */
export const starTexture = () =>
  canvasTexture("star", 96, (ctx, s) => {
    const c = s / 2;
    const core = ctx.createRadialGradient(c, c, 0, c, c, s * 0.22);
    core.addColorStop(0, "rgba(255,255,255,1)");
    core.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    const long = c * 0.98;
    const thin = c * 0.09;
    ctx.moveTo(c, c - long);
    ctx.quadraticCurveTo(c + thin, c - thin, c + long, c);
    ctx.quadraticCurveTo(c + thin, c + thin, c, c + long);
    ctx.quadraticCurveTo(c - thin, c + thin, c - long, c);
    ctx.quadraticCurveTo(c - thin, c - thin, c, c - long);
    ctx.fill();
  });

/** lotus petal: a pointed oval with a light centre line */
export const petalTexture = () =>
  canvasTexture("petal", 64, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, 0);
    g.addColorStop(0, "#ff4fae");
    g.addColorStop(0.5, "#ffd2ec");
    g.addColorStop(1, "#ff4fae");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(s / 2, 2);
    ctx.bezierCurveTo(s * 0.95, s * 0.3, s * 0.85, s * 0.85, s / 2, s - 2);
    ctx.bezierCurveTo(s * 0.15, s * 0.85, s * 0.05, s * 0.3, s / 2, 2);
    ctx.fill();
  });

/** a soft white bar fading at both sides: the button shine */
const shineTexture = () =>
  canvasTexture("shine", 128, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, 0);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.5, "rgba(255,255,255,0.85)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

/** runs update(dtSeconds) every frame until the container is destroyed */
function animate(container, update) {
  const tick = (ticker) => update(Math.min(ticker.deltaMS, 50) / 1000);
  Ticker.shared.add(tick);
  container.on("destroyed", () => Ticker.shared.remove(tick));
}

// ---- effects ----------------------------------------------------------------

/**
 * Twinkling stars scattered over a width x height box (or just along its
 * edges with edge > 0: a band that many px wide). They drift up slowly and
 * pulse; additive, so they glow over the frame.
 */
export function sparkleField({
  width,
  height,
  count = 40,
  edge = 0,
  colors = FX_GOLD,
  size = [0.12, 0.38],
  rise = [6, 26],
  alpha = 1,
} = {}) {
  const container = new ParticleContainer({
    dynamicProperties: { vertex: true, position: true, color: true },
  });
  container.blendMode = "add";
  const place = (s) => {
    if (edge > 0) {
      // a random point in the band around the box's border
      const side = Math.floor(Math.random() * 4);
      const along = Math.random();
      const into = Math.random() * edge - edge / 2;
      if (side < 2) {
        s.x = (along - 0.5) * width;
        s.y = (side === 0 ? -height / 2 : height / 2) + into;
      } else {
        s.x = (side === 2 ? -width / 2 : width / 2) + into;
        s.y = (along - 0.5) * height;
      }
    } else {
      s.x = (Math.random() - 0.5) * width;
      s.y = (Math.random() - 0.5) * height;
    }
  };
  const stars = Array.from({ length: count }, () => {
    const p = new Particle({ texture: starTexture(), anchorX: 0.5, anchorY: 0.5 });
    container.addParticle(p);
    const s = { p, life: 0, age: 0 };
    const reset = (first) => {
      place(s);
      s.life = rand([1.2, 2.8]);
      s.age = first ? Math.random() * s.life : 0;
      s.size = rand(size);
      s.vy = -rand(rise);
      s.spin = (Math.random() - 0.5) * 1.5;
      p.tint = pick(colors);
      p.rotation = Math.random() * Math.PI;
    };
    s.reset = reset;
    reset(true);
    return s;
  });
  animate(container, (dt) => {
    for (const s of stars) {
      s.age += dt;
      if (s.age >= s.life) s.reset(false);
      const t = s.age / s.life;
      const pulse = Math.sin(t * Math.PI); // 0 -> 1 -> 0 over its life
      s.p.x = s.x;
      s.p.y = s.y + s.vy * s.age;
      s.p.rotation += s.spin * dt;
      s.p.scaleX = s.p.scaleY = s.size * (0.3 + 0.7 * pulse);
      s.p.alpha = pulse * alpha;
    }
  });
  return container;
}

/**
 * One-shot burst of glowing sparks flying out from (0,0) in a ring, slowing
 * and falling a little; removes itself when the last spark is gone.
 */
export function burst({
  count = 60,
  speed = [300, 900],
  life = [0.6, 1.2],
  size = [0.15, 0.5],
  colors = FX_GOLD,
  gravity = 260,
  spreadX = 1,
  spreadY = 1,
} = {}) {
  const container = new ParticleContainer({
    dynamicProperties: { vertex: true, position: true, color: true },
  });
  container.blendMode = "add";
  const sparks = Array.from({ length: count }, () => {
    const angle = Math.random() * Math.PI * 2;
    const v = rand(speed);
    const p = new Particle({
      texture: Math.random() < 0.5 ? starTexture() : dotTexture(),
      anchorX: 0.5,
      anchorY: 0.5,
      tint: pick(colors),
    });
    container.addParticle(p);
    return {
      p,
      vx: Math.cos(angle) * v * spreadX,
      vy: Math.sin(angle) * v * spreadY,
      life: rand(life),
      age: 0,
      size: rand(size),
    };
  });
  let alive = count;
  animate(container, (dt) => {
    if (alive === 0) return;
    alive = 0;
    for (const s of sparks) {
      if (s.age >= s.life) continue;
      s.age += dt;
      const drag = Math.exp(-2.2 * dt);
      s.vx *= drag;
      s.vy = s.vy * drag + gravity * dt;
      s.p.x += s.vx * dt;
      s.p.y += s.vy * dt;
      const t = Math.min(1, s.age / s.life);
      s.p.scaleX = s.p.scaleY = s.size * (1 - t * 0.6);
      s.p.alpha = 1 - t;
      if (t < 1) alive += 1;
    }
    if (alive === 0) queueMicrotask(() => !container.destroyed && container.destroy());
  });
  return container;
}

/**
 * Lotus petals drifting down across a width x height box (centred on 0,0),
 * swaying and turning. rate = petals per second.
 */
export function petalRain({ width, height, rate = 14, max = 90, size = [0.35, 0.8] } = {}) {
  const container = new ParticleContainer({
    dynamicProperties: { vertex: true, position: true, rotation: true, color: true },
  });
  const live = [];
  const free = [];
  let owed = 0;
  const spawn = () => {
    let p = free.pop();
    if (!p) {
      if (live.length >= max) return;
      p = new Particle({ texture: petalTexture(), anchorX: 0.5, anchorY: 0.5 });
    }
    container.addParticle(p);
    p.x = (Math.random() - 0.5) * width;
    p.y = -height / 2 - 40;
    p.vy = rand([90, 190]);
    p.swayAmp = rand([30, 90]);
    p.swaySpeed = rand([1, 2.4]);
    p.phase = Math.random() * Math.PI * 2;
    p.baseX = p.x;
    p.age = 0;
    p.size = rand(size);
    p.spin = (Math.random() - 0.5) * 3;
    p.flipSpeed = rand([2, 5]);
    p.tint = pick([0xffffff, 0xffd6ee, 0xffb3dc]);
    live.push(p);
  };
  animate(container, (dt) => {
    owed += rate * dt;
    while (owed >= 1) {
      spawn();
      owed -= 1;
    }
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      p.age += dt;
      p.y += p.vy * dt;
      p.x = p.baseX + Math.sin(p.age * p.swaySpeed + p.phase) * p.swayAmp;
      p.rotation += p.spin * dt;
      // a falling petal turning over: its width follows cos
      p.scaleX = p.size * Math.max(0.2, Math.abs(Math.cos(p.age * p.flipSpeed)));
      p.scaleY = p.size;
      p.alpha = Math.min(1, p.age * 2);
      if (p.y > height / 2 + 60) {
        container.removeParticle(p);
        live.splice(i, 1);
        free.push(p);
      }
    }
  });
  container.setRate = (perSecond) => (rate = perSecond);
  return container;
}

/** light rays turning slowly behind something (additive, soft edged) */
export function rays({ radius = 700, count = 16, color = 0xffd27a, alpha = 0.35, seconds = 30, glowAlpha = 0.35, glowSize = 0.45 } = {}) {
  const root = new Container();
  const g = root.addChild(new Graphics());
  const step = (Math.PI * 2) / count;
  for (let i = 0; i < count; i++) {
    const a = i * step;
    const w = step * 0.28;
    g.moveTo(0, 0)
      .lineTo(Math.cos(a - w) * radius, Math.sin(a - w) * radius)
      .lineTo(Math.cos(a + w) * radius, Math.sin(a + w) * radius)
      .closePath();
  }
  g.fill({ color, alpha });
  // a glow in the middle so the rays don't start from a hard point
  const glow = root.addChild(new Sprite(dotTexture()));
  glow.anchor.set(0.5);
  glow.tint = color;
  glow.alpha = glowAlpha;
  glow.scale.set((radius * glowSize) / 32);
  root.blendMode = "add";
  gsap.to(root, { rotation: Math.PI * 2, duration: seconds, ease: "none", repeat: -1 });
  gsap.to(glow, { alpha: glowAlpha * 0.6, duration: 1.4, ease: "sine.inOut", yoyo: true, repeat: -1 });
  root.on("destroyed", () => gsap.killTweensOf([root, glow]));
  return root;
}

/**
 * A bright bar sweeping across `face` every `every` seconds, clipped to the
 * face's own picture (mask = a copy of its sprite). face must hold a Sprite
 * as its first child.
 */
export function addShine(face, { every = 3.2, delay = 0.6, alpha = 0.6, angle = 0.35 } = {}) {
  const base = face.children.find((c) => c instanceof Sprite);
  if (!base) return null;
  const mask = new Sprite(base.texture);
  mask.anchor.copyFrom(base.anchor);
  mask.position.copyFrom(base.position);
  mask.scale.copyFrom(base.scale);
  const w = base.width;
  const h = base.height;
  const bar = new Sprite(shineTexture());
  bar.anchor.set(0.5);
  bar.width = Math.max(60, w * 0.28);
  bar.height = h * 2.2;
  bar.rotation = angle;
  bar.alpha = alpha;
  bar.blendMode = "add";
  bar.mask = mask;
  face.addChild(mask, bar);
  const sweep = gsap.fromTo(
    bar,
    { x: base.x - w * 0.9 },
    { x: base.x + w * 0.9, duration: 0.9, ease: "sine.inOut", repeat: -1, repeatDelay: every, delay },
  );
  bar.on("destroyed", () => sweep.kill());
  return bar;
}

/** a soft glow behind a view that breathes in and out */
export function glowPulse(target, { color = 0xffc94a, scale = 1.6, alpha = [0.25, 0.6], seconds = 1.2 } = {}) {
  const glow = new Sprite(dotTexture());
  glow.anchor.set(0.5);
  glow.tint = color;
  glow.blendMode = "add";
  const b = target.getLocalBounds();
  glow.width = b.width * scale;
  glow.height = b.height * scale;
  glow.alpha = alpha[0];
  gsap.to(glow, { alpha: alpha[1], duration: seconds, ease: "sine.inOut", yoyo: true, repeat: -1 });
  glow.on("destroyed", () => gsap.killTweensOf(glow));
  return glow;
}

/** an expanding ring that fades: a tap / landing ripple */
export function ripple(parent, { x = 0, y = 0, radius = 80, color = 0xfff0b0, width = 6, seconds = 0.45 } = {}) {
  const ring = parent.addChild(new Graphics().circle(0, 0, radius).stroke({ color, width }));
  ring.position.set(x, y);
  ring.blendMode = "add";
  ring.scale.set(0.4);
  gsap.to(ring.scale, { x: 1.25, y: 1.25, duration: seconds, ease: "quad.out" });
  gsap.to(ring, {
    alpha: 0,
    duration: seconds,
    ease: "quad.in",
    onComplete: () => !ring.destroyed && ring.destroy(),
  });
  return ring;
}

// ---- symbol explosion (tumbles) ----------------------------------------------

/**
 * A winning symbol bursting as a tumble removes it: a bright flash, a shock
 * ring and a spray of sparks, at (x, y) in `layer`; size = the cell's height
 * (the effect scales with it). Explosions are pooled: each one is built once,
 * reused, and handed back when it ends, so a big tumble allocates nothing new.
 * Resolves when it has finished.
 */
const EXPLOSION = { sparks: 14, life: [0.35, 0.7], speed: [260, 620], seconds: 0.55 };
const explosionPool = [];

function makeExplosion() {
  const root = new Container();
  const flash = root.addChild(new Sprite(dotTexture()));
  flash.anchor.set(0.5);
  flash.blendMode = "add";
  const ring = root.addChild(new Graphics().circle(0, 0, 50).stroke({ color: 0xfff1b8, width: 6 }));
  ring.blendMode = "add";
  const sparksLayer = root.addChild(new ParticleContainer({ dynamicProperties: { vertex: true, position: true, color: true } }));
  sparksLayer.blendMode = "add";
  const sparks = Array.from({ length: EXPLOSION.sparks }, (_, i) => {
    const p = new Particle({ texture: i % 2 ? starTexture() : dotTexture(), anchorX: 0.5, anchorY: 0.5 });
    sparksLayer.addParticle(p);
    return { p, vx: 0, vy: 0, life: 1, age: 0, size: 0.3 };
  });
  return { root, flash, ring, sparks };
}

export function explode(layer, x, y, size = 120) {
  const fx = explosionPool.pop() ?? makeExplosion();
  const { root, flash, ring, sparks } = fx;
  const k = size / 120;   // tuned on a 120 px cell
  root.position.set(x, y);
  root.alpha = 1;
  layer.addChild(root);
  // flash: a quick white-gold bloom
  flash.tint = 0xfff4c8;
  flash.scale.set(0.2 * k);
  flash.alpha = 1;
  gsap.to(flash.scale, { x: 2.4 * k, y: 2.4 * k, duration: 0.22, ease: "power2.out" });
  gsap.to(flash, { alpha: 0, duration: 0.35, delay: 0.08, ease: "power1.in" });
  // shock ring
  ring.scale.set(0.3 * k);
  ring.alpha = 0.9;
  gsap.to(ring.scale, { x: 1.6 * k, y: 1.6 * k, duration: 0.4, ease: "power2.out" });
  gsap.to(ring, { alpha: 0, duration: 0.4, ease: "power1.in" });
  // sparks
  for (const s of sparks) {
    const angle = Math.random() * Math.PI * 2;
    const v = rand(EXPLOSION.speed) * k;
    s.vx = Math.cos(angle) * v;
    s.vy = Math.sin(angle) * v - 120 * k;
    s.life = rand(EXPLOSION.life);
    s.age = 0;
    s.size = rand([0.15, 0.45]) * k;
    s.p.x = 0;
    s.p.y = 0;
    s.p.tint = pick(FX_GOLD);
    s.p.alpha = 1;
    s.p.scaleX = s.p.scaleY = s.size;
  }
  return new Promise((resolve) => {
    let elapsed = 0;
    const tick = (ticker) => {
      const dt = Math.min(ticker.deltaMS, 50) / 1000;
      elapsed += dt;
      for (const s of sparks) {
        if (s.age >= s.life) { s.p.alpha = 0; continue; }
        s.age += dt;
        s.vx *= Math.exp(-3 * dt);
        s.vy = s.vy * Math.exp(-3 * dt) + 600 * k * dt;   // a little gravity
        s.p.x += s.vx * dt;
        s.p.y += s.vy * dt;
        const left = 1 - s.age / s.life;
        s.p.alpha = left;
        s.p.scaleX = s.p.scaleY = s.size * (0.5 + left * 0.5);
      }
      if (elapsed < Math.max(EXPLOSION.seconds, EXPLOSION.life[1])) return;
      Ticker.shared.remove(tick);
      gsap.killTweensOf([flash, flash.scale, ring, ring.scale]);
      root.removeFromParent();
      explosionPool.push(fx);   // back for the next tumble
      resolve();
    };
    Ticker.shared.add(tick);
  });
}
