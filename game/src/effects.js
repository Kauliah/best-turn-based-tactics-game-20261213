// effects.js — particles, floating combat text and screen shake.
// Purely cosmetic: it uses its own RNG so it can never change a combat roll.

import { tileCenter, makeRng } from "./config.js";

export function makeEffects(seed) {
  return {
    particles: [],
    floaters: [],
    projectiles: [],
    shake: 0,
    rng: makeRng(seed + 99991),
  };
}

export function burst(fx, tileX, tileY, color, count = 16, speed = 130) {
  const { cx, cy } = tileCenter(tileX, tileY);
  for (let i = 0; i < count; i++) {
    const angle = fx.rng() * Math.PI * 2;
    const v = speed * (0.35 + fx.rng() * 0.85);
    fx.particles.push({
      x: cx, y: cy - 8,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - 55,
      life: 0,
      ttl: 0.45 + fx.rng() * 0.5,
      size: 2 + fx.rng() * 3.4,
      color,
      gravity: 260,
    });
  }
}

export function emberDrift(fx, tileX, tileY) {
  const { cx, cy } = tileCenter(tileX, tileY);
  for (let i = 0; i < 5; i++) {
    fx.particles.push({
      x: cx + (fx.rng() - 0.5) * 44,
      y: cy + 16,
      vx: (fx.rng() - 0.5) * 22,
      vy: -34 - fx.rng() * 42,
      life: 0,
      ttl: 0.8 + fx.rng() * 0.7,
      size: 1.6 + fx.rng() * 2.4,
      color: fx.rng() > 0.5 ? "#ffb347" : "#ff7847",
      gravity: -30,
    });
  }
}

export function healSparkles(fx, tileX, tileY) {
  const { cx, cy } = tileCenter(tileX, tileY);
  for (let i = 0; i < 18; i++) {
    fx.particles.push({
      x: cx + (fx.rng() - 0.5) * 46,
      y: cy + 20 - fx.rng() * 10,
      vx: (fx.rng() - 0.5) * 16,
      vy: -52 - fx.rng() * 46,
      life: 0,
      ttl: 0.7 + fx.rng() * 0.6,
      size: 2 + fx.rng() * 2.6,
      color: fx.rng() > 0.4 ? "#7dffb0" : "#eaffd0",
      gravity: -24,
    });
  }
}

export function addFloater(fx, tileX, tileY, text, color, big = false) {
  const { cx, cy } = tileCenter(tileX, tileY);
  fx.floaters.push({
    x: cx, y: cy - 34, text, color,
    life: 0, ttl: big ? 1.5 : 1.15, big,
  });
}

export function addProjectile(fx, from, to, color, kind = "arrow") {
  const a = tileCenter(from.x, from.y);
  const b = tileCenter(to.x, to.y);
  fx.projectiles.push({
    x0: a.cx, y0: a.cy - 18, x1: b.cx, y1: b.cy - 14,
    t: 0, ttl: 0.34, color, kind,
  });
}

export function shakeScreen(fx, amount) {
  fx.shake = Math.max(fx.shake, amount);
}

export function updateEffects(fx, dt) {
  for (const p of fx.particles) {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
  }
  fx.particles = fx.particles.filter((p) => p.life < p.ttl);
  for (const f of fx.floaters) {
    f.life += dt;
    f.y -= 34 * dt;
  }
  fx.floaters = fx.floaters.filter((f) => f.life < f.ttl);
  for (const pr of fx.projectiles) pr.t += dt;
  fx.projectiles = fx.projectiles.filter((pr) => pr.t < pr.ttl);
  fx.shake = Math.max(0, fx.shake - dt * 26);
}

export function drawEffects(ctx, fx) {
  for (const p of fx.particles) {
    const alpha = 1 - p.life / p.ttl;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const pr of fx.projectiles) {
    const t = Math.min(1, pr.t / pr.ttl);
    const x = pr.x0 + (pr.x1 - pr.x0) * t;
    const y = pr.y0 + (pr.y1 - pr.y0) * t - Math.sin(t * Math.PI) * 26;
    ctx.save();
    ctx.strokeStyle = pr.color;
    ctx.fillStyle = pr.color;
    ctx.lineWidth = 3;
    if (pr.kind === "bolt") {
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const angle = Math.atan2(pr.y1 - pr.y0, pr.x1 - pr.x0);
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(-11, 0);
      ctx.lineTo(9, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(13, 0);
      ctx.lineTo(5, -4);
      ctx.lineTo(5, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  for (const f of fx.floaters) {
    const alpha = f.life < f.ttl - 0.35 ? 1 : Math.max(0, (f.ttl - f.life) / 0.35);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "800 " + (f.big ? 30 : 21) + "px 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 5;
    ctx.strokeStyle = "rgba(10,14,20,0.85)";
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
}
