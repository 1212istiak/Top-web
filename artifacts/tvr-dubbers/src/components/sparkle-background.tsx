import { useEffect, useRef, useState } from "react";

// Living sky.
//
// Dark mode  : twinkling stars. Now and then one or two of them go supernova,
//              or two stars spiral into each other like neutron stars, or a
//              shooting star (sometimes two) crosses the sky, or a meteor shower
//              passes. On desktop the cursor ATTRACTS stars; move it too fast
//              and the stars slip away from it.
// Light mode : the sky and the sun's rays follow the viewer's local time
//              (white and bright in the morning, yellow at noon, golden in the
//              afternoon, orange-coral in the evening, cool silver at night).
//              Tap a cloud and it slowly zooms away into the distance.
//
// Everything is drawn on one canvas. Glows are pre-rendered sprites (no
// shadowBlur), the pixel ratio is capped and everything pauses with the tab.

type Star = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bvx: number; // base drift, px per second
  bvy: number;
  size: number;
  opacity: number;
  fade: number;
  min: number;
  max: number;
  bright: boolean;
  hiddenUntil: number; // seconds on the scene clock
  fadeIn: number; // 0..1, ramps back up after a supernova respawn
};

type Cloud = {
  sprite: HTMLCanvasElement;
  scale: number;
  x: number;
  baseY: number;
  speed: number;
  bobAmp: number;
  bobFreq: number;
  phase: number;
  alpha: number;
  state: "idle" | "leaving" | "entering";
  t: number;
  rect: { x: number; y: number; w: number; h: number };
};

type Streak = { x: number; y: number; vx: number; vy: number; len: number; life: number; age: number; w: number };
type Effect = { update: (dt: number) => boolean; draw: () => void };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

const hex = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
const rgb = (c: [number, number, number], a = 1) =>
  `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${a})`;

// Light-mode palette by local hour. No purple anywhere on purpose.
const DAY = [
  { h: 0, top: "#a6c0e2", bot: "#cddcf0", sun: "#d6e4ff", sunA: 0.16, rayA: 0.06 }, // night: cool silver
  { h: 5.5, top: "#b9d4f4", bot: "#ffe6cf", sun: "#ffd7a6", sunA: 0.3, rayA: 0.12 }, // dawn
  { h: 8, top: "#a9d3ff", bot: "#eef7ff", sun: "#ffffff", sunA: 0.62, rayA: 0.2 }, // morning: bright white
  { h: 12, top: "#a3d1ff", bot: "#fff5d2", sun: "#ffd93d", sunA: 0.62, rayA: 0.2 }, // noon: yellow
  { h: 16, top: "#aed1f6", bot: "#ffe8b4", sun: "#ffbf47", sunA: 0.52, rayA: 0.17 }, // afternoon: golden
  { h: 18.5, top: "#a7c4e8", bot: "#ffcfa6", sun: "#ff9558", sunA: 0.5, rayA: 0.16 }, // evening: orange-coral
  { h: 20.5, top: "#9db8dc", bot: "#f0b9a2", sun: "#ef8a6c", sunA: 0.28, rayA: 0.09 }, // dusk
  { h: 24, top: "#a6c0e2", bot: "#cddcf0", sun: "#d6e4ff", sunA: 0.16, rayA: 0.06 },
];

const palette = (hour: number) => {
  let i = 0;
  while (i < DAY.length - 2 && hour >= DAY[i + 1].h) i++;
  const a = DAY[i];
  const b = DAY[i + 1];
  const t = clamp01((hour - a.h) / (b.h - a.h));
  return {
    top: mix(hex(a.top), hex(b.top), t),
    bot: mix(hex(a.bot), hex(b.bot), t),
    sun: mix(hex(a.sun), hex(b.sun), t),
    sunA: lerp(a.sunA, b.sunA, t),
    rayA: lerp(a.rayA, b.rayA, t),
  };
};

const localHour = () => {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
};

const INTERACTIVE = "a,button,input,textarea,select,label,video,iframe,[role=button],[role=switch],[role=dialog],.liquid-tile,[data-no-cloud]";

export function SparkleBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Phones can wipe every canvas when graphics memory runs short. A new
  // generation sets the whole sky up again.
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const lowEnd = (navigator.hardwareConcurrency || 4) < 4;
    const finePointer = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false;
    const dpr = Math.min(window.devicePixelRatio || 1, lowEnd ? 1.5 : 2);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let phone = width < 768;
    let raf = 0;
    let visible = !document.hidden;
    let clock = 0; // scene time in seconds (does not run while the tab is hidden)
    let last = performance.now();

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      phone = width < 768;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); // absolute, so resizes never stack scales
    };
    resize();

    // ---------- glow sprites (drawn once, stamped many times) ----------
    const makeGlow = (c: [number, number, number], size = 64) => {
      const g = document.createElement("canvas");
      g.width = g.height = size;
      const x = g.getContext("2d");
      if (x) {
        const gr = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        gr.addColorStop(0, rgb([255, 255, 255], 1));
        gr.addColorStop(0.18, rgb(c, 0.85));
        gr.addColorStop(0.5, rgb(c, 0.22));
        gr.addColorStop(1, rgb(c, 0));
        x.fillStyle = gr;
        x.fillRect(0, 0, size, size);
      }
      return g;
    };
    const glowCyan = makeGlow([150, 228, 255]);
    const glowWhite = makeGlow([230, 240, 255]);
    const glowWarm = makeGlow([255, 150, 92]);
    const stamp = (sprite: HTMLCanvasElement, x: number, y: number, r: number, a: number) => {
      if (a <= 0.003 || r <= 0.2) return;
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
    };

    // ---------- stars ----------
    // 50 on every screen: with fewer, a phone rarely gets two close enough to link
    const starCount = lowEnd ? 20 : 50;
    // stars drift a little slower on a phone and faster on a big screen
    const drift = phone ? 0.7 : 1.5;
    const stars: Star[] = Array.from({ length: starCount }).map((_, i) => {
      const bright = i % 5 === 0;
      const fast = i % 4 === 1;
      const heading = Math.random() * Math.PI * 2;
      const pace = (0.4 + Math.random() * 0.6) * 60;
      const bvx = (fast ? Math.cos(heading) * pace : (Math.random() - 0.5) * 12) * drift;
      const bvy = (fast ? Math.sin(heading) * pace : (Math.random() - 0.5) * 12) * drift;
      const min = bright ? 0.55 : 0.25;
      const max = bright ? 1 : 0.95;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: bvx,
        vy: bvy,
        bvx,
        bvy,
        size: bright ? 1.6 + Math.random() * 1.2 : 0.6 + Math.random() * 1.2,
        opacity: min + Math.random() * (max - min),
        fade: (Math.random() < 0.5 ? -1 : 1) * (bright ? 0.7 : 0.25 + Math.random() * 0.35),
        min,
        max,
        bright,
        hiddenUntil: 0,
        fadeIn: 1,
      };
    });

    // ---------- clouds (light mode) ----------
    const CLOUD_W = 280;
    const CLOUD_H = 120;
    const makeCloudSprite = () => {
      const c = document.createElement("canvas");
      c.width = Math.ceil(CLOUD_W * dpr);
      c.height = Math.ceil(CLOUD_H * dpr);
      const g = c.getContext("2d");
      if (!g) return c;
      g.scale(dpr, dpr);
      const puff = (x: number, y: number, r: number, col: string, a: number) => {
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(${col}, ${a})`);
        gr.addColorStop(0.6, `rgba(${col}, ${a * 0.65})`);
        gr.addColorStop(1, `rgba(${col}, 0)`);
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      };
      const n = 6 + Math.floor(Math.random() * 4);
      const puffs = Array.from({ length: n }).map((_, i) => {
        const t = (i + 0.5) / n;
        const mid = 1 - Math.abs(t - 0.5) * 2;
        const r = CLOUD_H * (0.24 + 0.2 * mid) * (0.85 + Math.random() * 0.3);
        return {
          x: CLOUD_W * (0.14 + 0.72 * t) + (Math.random() - 0.5) * CLOUD_W * 0.05,
          y: CLOUD_H * 0.58 - r * (0.25 + 0.45 * mid) + (Math.random() - 0.5) * CLOUD_H * 0.06,
          r,
        };
      });
      puffs.forEach((q) => puff(q.x, q.y + q.r * 0.3, q.r * 1.05, "150, 178, 214", 0.3));
      puffs.forEach((q) => puff(q.x, q.y, q.r, "255, 255, 255", 0.96));
      return c;
    };
    const newCloud = (spread: boolean): Cloud => {
      const scale = 0.55 + Math.random() * 1.1;
      const speed = (6 + Math.random() * 20) * (Math.random() < 0.2 ? -1 : 1);
      return {
        sprite: makeCloudSprite(),
        scale,
        x: spread ? Math.random() * (width + CLOUD_W * 2) - CLOUD_W : speed > 0 ? -CLOUD_W * scale - 40 : width + 40,
        baseY: Math.random() * height * 0.95 - CLOUD_H * 0.3,
        speed,
        bobAmp: 4 + Math.random() * 16,
        bobFreq: 0.08 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.55 + Math.random() * 0.4,
        state: spread ? "idle" : "entering",
        t: 0,
        rect: { x: 0, y: 0, w: 0, h: 0 },
      };
    };
    const clouds: Cloud[] = Array.from({ length: lowEnd ? 4 : phone ? 5 : 7 }).map(() => newCloud(true));

    // ---------- dark-mode events ----------
    const streaks: Streak[] = [];
    const effects: Effect[] = [];
    let majorBusy = 0; // supernovas / neutron pairs currently running
    let nextEventAt = reduced ? Infinity : 4;

    const addStreak = (opts?: { shower?: boolean; angle?: number }) => {
      const shower = !!opts?.shower;
      const speed = (shower ? rand(650, 1050) : rand(850, 1350)) * (phone ? 0.72 : 1);
      let ang: number;
      let x: number;
      let y: number;
      if (shower) {
        ang = (opts?.angle ?? Math.PI * 0.7) + rand(-0.05, 0.05); // all roughly parallel, falling down-left
        x = rand(width * 0.15, width * 1.25);
        y = -30;
      } else {
        const rightward = Math.random() < 0.5;
        ang = rightward ? rand(0.35, 0.7) : Math.PI - rand(0.35, 0.7);
        x = rightward ? rand(-20, width * 0.55) : rand(width * 0.45, width + 20);
        y = rand(-10, height * 0.4);
      }
      streaks.push({
        x,
        y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        len: shower ? rand(60, 120) : rand(130, 220) * (phone ? 0.7 : 1),
        life: shower ? rand(0.7, 1.2) : rand(0.9, 1.4),
        age: 0,
        w: shower ? 1 : 1.6,
      });
    };

    const shootingStars = () => {
      const n = Math.random() < 0.4 ? 2 : 1;
      for (let i = 0; i < n; i++) window.setTimeout(addStreak, i * 380);
    };

    const meteorShower = () => {
      const total = phone ? rand(11, 15) : rand(18, 26);
      const dur = phone ? 4.2 : 5;
      const angle = Math.PI * rand(0.66, 0.76);
      let age = 0;
      let spawned = 0;
      effects.push({
        update: (dt) => {
          age += dt;
          while (spawned < total && spawned / total < age / dur) {
            addStreak({ shower: true, angle });
            spawned++;
          }
          return age < dur;
        },
        draw: () => {},
      });
    };

    const supernova = (delay: number) => {
      const candidates = stars.filter((s) => s.bright && s.hiddenUntil <= clock && s.x > 20 && s.x < width - 20);
      const star = candidates[Math.floor(Math.random() * candidates.length)] ?? stars[0];
      let age = -delay;
      let begun = false;
      const maxR = phone ? 120 : 200;
      const total = 6.2;
      let sx = 0;
      let sy = 0;
      majorBusy++;
      effects.push({
        update: (dt) => {
          age += dt;
          if (age >= 0 && !begun) {
            begun = true;
            sx = star.x;
            sy = star.y;
            star.vx = star.bvx;
            star.vy = star.bvy;
          }
          if (begun && age < 1.65) {
            star.x = sx;
            star.y = sy; // the doomed star holds still while it swells
          }
          if (begun && age >= 1.6) star.hiddenUntil = clock + 7;
          if (age >= total) {
            majorBusy--;
            star.fadeIn = 0;
            return false;
          }
          return true;
        },
        draw: () => {
          if (age < 0) return;
          const cx = sx;
          const cy = sy;
          if (age < 1.4) {
            const t = age / 1.4;
            const pulse = 1 + 0.12 * Math.sin(age * 22);
            stamp(glowWhite, cx, cy, (6 + 34 * t * t) * pulse, 0.5 + 0.5 * t);
            ctx.fillStyle = rgb(mix([255, 255, 255], [190, 230, 255], t), 1);
            ctx.beginPath();
            ctx.arc(cx, cy, star.size * (1 + 2 * t), 0, Math.PI * 2);
            ctx.fill();
          } else {
            const f = age - 1.4;
            if (f < 0.35) {
              const k = 1 - f / 0.35;
              stamp(glowWhite, cx, cy, maxR * (0.35 + 0.7 * (f / 0.35)), k);
              ctx.fillStyle = `rgba(235, 245, 255, ${0.085 * k})`;
              ctx.fillRect(0, 0, width, height);
            }
            const u = clamp01(f / 4);
            const r = maxR * easeOut(u);
            const fade = 1 - u;
            stamp(glowWarm, cx, cy, maxR * (0.3 + 0.5 * u), 0.34 * fade);
            stamp(glowCyan, cx, cy, maxR * (0.18 + 0.35 * u), 0.3 * fade);
            ctx.strokeStyle = `rgba(190, 236, 255, ${0.55 * fade})`;
            ctx.lineWidth = 1.5 + 2 * fade;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = `rgba(255, 190, 140, ${0.28 * fade})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
            ctx.stroke();
          }
        },
      });
    };

    const neutronPair = () => {
      const cx = rand(width * 0.2, width * 0.8);
      const cy = rand(height * 0.18, height * 0.62);
      const R0 = phone ? 30 : 46;
      const spiral = 6; // seconds of orbiting before they merge
      const total = 7.4;
      let age = 0;
      let ang = Math.random() * Math.PI * 2;
      let beam = 0;
      majorBusy++;
      const radius = () => lerp(R0, R0 * 0.16, easeOut(clamp01(age / spiral)) * 0.55 + clamp01(age / spiral) * 0.45);
      effects.push({
        update: (dt) => {
          age += dt;
          const r = radius();
          const omega = Math.min(15, 2.1 * Math.pow(R0 / Math.max(r, 4), 1.5));
          ang += omega * dt;
          beam += 7 * dt;
          if (age >= total) {
            majorBusy--;
            return false;
          }
          return true;
        },
        draw: () => {
          const env = clamp01(age / 0.8) * (age > spiral ? 0 : 1);
          if (env > 0) {
            const r = radius();
            for (let k = 0; k < 2; k++) {
              const a = ang + k * Math.PI;
              const bx = cx + Math.cos(a) * r;
              const by = cy + Math.sin(a) * r;
              // lighthouse beam of the pulsar
              const ba = beam + k * 1.7;
              const bl = phone ? 60 : 95;
              const gr = ctx.createLinearGradient(bx, by, bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
              gr.addColorStop(0, `rgba(170, 235, 255, ${0.5 * env})`);
              gr.addColorStop(1, "rgba(170, 235, 255, 0)");
              ctx.strokeStyle = gr;
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(bx, by);
              ctx.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
              ctx.stroke();
              stamp(glowCyan, bx, by, 13, 0.9 * env);
              ctx.fillStyle = `rgba(255, 255, 255, ${env})`;
              ctx.beginPath();
              ctx.arc(bx, by, 2.1, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          if (age >= spiral) {
            const f = (age - spiral) / (total - spiral);
            if (f < 0.25) stamp(glowWhite, cx, cy, 60 * (1 - f / 0.25) + 18, 1 - f / 0.25);
            ctx.strokeStyle = `rgba(190, 236, 255, ${0.5 * (1 - f)})`;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(cx, cy, (phone ? 70 : 110) * easeOut(f), 0, Math.PI * 2);
            ctx.stroke();
          }
        },
      });
    };

    const pickEvent = () => {
      const roll = Math.random();
      if (majorBusy > 0 || roll < 0.42) return shootingStars();
      if (roll < 0.58) return meteorShower();
      if (roll < 0.83) {
        supernova(0);
        if (Math.random() < 0.3) supernova(0.9);
        return;
      }
      neutronPair();
    };

    // test hook: open the site with ?skydebug to trigger events by hand
    if (location.search.includes("skydebug")) {
      (window as unknown as Record<string, unknown>).__tvrSky = {
        fire: (kind: string) => {
          if (kind === "supernova") supernova(0);
          else if (kind === "neutron") neutronPair();
          else if (kind === "shower") meteorShower();
          else shootingStars();
        },
      };
    }

    // ---------- cursor (desktop) ----------
    const mouse = { x: -9999, y: -9999, active: false, speed: 0, t: 0 };
    const onMove = (e: MouseEvent) => {
      const now = performance.now();
      if (mouse.active) {
        const dtm = Math.max(8, now - mouse.t);
        const inst = (Math.hypot(e.clientX - mouse.x, e.clientY - mouse.y) / dtm) * 1000;
        mouse.speed = lerp(mouse.speed, inst, 0.35);
      }
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.t = now;
      mouse.active = true;
    };
    const onLeave = () => {
      mouse.active = false;
      mouse.speed = 0;
    };

    // ---------- tap a cloud: it zooms away ----------
    let down: { x: number; y: number; t: number } | null = null;
    const onPointerDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
    };
    const onPointerUp = (e: PointerEvent) => {
      const d = down;
      down = null;
      if (!d || document.documentElement.classList.contains("dark")) return;
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10 || performance.now() - d.t > 500) return;
      const target = e.target as Element | null;
      if (target?.closest?.(INTERACTIVE)) return;
      for (let i = clouds.length - 1; i >= 0; i--) {
        const c = clouds[i];
        const r = c.rect;
        if (c.state !== "leaving" && e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y + r.h * 0.15 && e.clientY <= r.y + r.h * 0.9) {
          c.state = "leaving";
          c.t = 0;
          break;
        }
      }
    };

    // ---------- light mode ----------
    let pal = palette(localHour());
    let palAt = 0;
    let rot = Math.random() * 6;
    const RAYS = 11;

    const drawDay = (dt: number) => {
      if (clock - palAt > 20) {
        pal = palette(localHour());
        palAt = clock;
      }
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, rgb(pal.top));
      sky.addColorStop(1, rgb(pal.bot));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // the sun travels across the sky with the hour
      const hr = localHour();
      const t = clamp01((hr - 6) / 12);
      const sx = width * (0.14 + 0.72 * t);
      const sy = height * (0.3 - 0.24 * Math.sin(Math.PI * t));
      const R = Math.max(width, height) * 1.15;
      rot += (reduced ? 0 : 0.018) * dt;

      const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, R * 0.5);
      glow.addColorStop(0, rgb(pal.sun, pal.sunA));
      glow.addColorStop(0.22, rgb(pal.sun, pal.sunA * 0.34));
      glow.addColorStop(1, rgb(pal.sun, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      const rg = ctx.createRadialGradient(0, 0, 10, 0, 0, R);
      rg.addColorStop(0, rgb(pal.sun, pal.rayA * 1.6));
      rg.addColorStop(1, rgb(pal.sun, 0));
      ctx.fillStyle = rg;
      for (let i = 0; i < RAYS; i++) {
        const a = (i / RAYS) * Math.PI * 2;
        const half = 0.05 + 0.03 * ((i * 7) % 3);
        ctx.globalAlpha = 0.65 + 0.35 * Math.sin(clock * 0.6 + i * 1.9);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a - half) * R, Math.sin(a - half) * R);
        ctx.lineTo(Math.cos(a + half) * R, Math.sin(a + half) * R);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      // shiny core
      stamp(glowWhite, sx, sy, phone ? 70 : 110, Math.min(1, pal.sunA * 1.5));

      clouds.forEach((c, i) => {
        const w = CLOUD_W * c.scale;
        const h = CLOUD_H * c.scale;
        c.x += c.speed * dt;
        c.phase += c.bobFreq * dt;
        if (c.state === "idle") {
          if (c.speed > 0 && c.x > width + 40) c.x = -w - 40;
          if (c.speed < 0 && c.x < -w - 40) c.x = width + 40;
        }
        const y = c.baseY + Math.sin(c.phase * Math.PI * 2) * c.bobAmp;
        let zoom = 1;
        let a = c.alpha;
        let dy = 0;
        if (c.state === "leaving") {
          c.t += dt / 3.4; // slow
          const e = easeOut(clamp01(c.t));
          zoom = 1 - 0.8 * e;
          a = c.alpha * (1 - e);
          dy = -26 * e; // drifts up toward the horizon as it recedes
          if (c.t >= 1) clouds[i] = newCloud(false);
        } else if (c.state === "entering") {
          c.t += dt / 2.2;
          a = c.alpha * clamp01(c.t);
          if (c.t >= 1) c.state = "idle";
        }
        const dw = w * zoom;
        const dh = h * zoom;
        const dx = c.x + (w - dw) / 2;
        const dyy = y + (h - dh) / 2 + dy;
        c.rect = { x: dx, y: dyy, w: dw, h: dh };
        if (a > 0.005) {
          ctx.globalAlpha = a;
          ctx.drawImage(c.sprite, dx, dyy, dw, dh);
        }
      });
      ctx.globalAlpha = 1;
    };

    // ---------- dark mode ----------
    const REACH = 230;
    const drawNight = (dt: number) => {
      ctx.fillStyle = "#020408";
      ctx.fillRect(0, 0, width, height);

      // cursor speed settles back to zero when the cursor stops
      mouse.speed *= Math.exp(-dt * 5);
      const grip = clamp01(1 - (mouse.speed - 450) / 1700); // fast cursor = no grip
      const attract = finePointer && mouse.active && !reduced && !lowEnd;
      const relax = 1 - Math.exp(-dt / 1.7);

      for (const p of stars) {
        if (p.hiddenUntil > clock) continue;
        if (p.fadeIn < 1) p.fadeIn = Math.min(1, p.fadeIn + dt / 2.2);

        if (attract) {
          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d < REACH && d > 0.5) {
            const k = (1 - d / REACH) * grip * Math.min(1, d / 46);
            const acc = 760 * k;
            p.vx += ((dx / d) * acc + (-dy / d) * acc * 0.3) * dt;
            p.vy += ((dy / d) * acc + (dx / d) * acc * 0.3) * dt;
          }
        }
        // glide back to the star's own drift; inertia carries it past the cursor first
        p.vx += (p.bvx - p.vx) * relax;
        p.vy += (p.bvy - p.vy) * relax;
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > 620) {
          p.vx *= 620 / sp;
          p.vy *= 620 / sp;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.x < 0) p.x = width;
        else if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        else if (p.y > height) p.y = 0;

        p.opacity += p.fade * dt;
        if (p.opacity <= p.min) {
          p.opacity = p.min;
          p.fade = Math.abs(p.fade);
        } else if (p.opacity >= p.max) {
          p.opacity = p.max;
          p.fade = -Math.abs(p.fade);
        }
        const o = p.opacity * p.fadeIn;
        if (p.bright) stamp(glowCyan, p.x, p.y, 9 + p.size * 2, 0.55 * o);
        ctx.fillStyle = `rgba(255, 255, 255, ${o})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // constellation lines between stars that drift close together
      if (!lowEnd) {
        const LINK = 110;
        ctx.lineWidth = 0.6;
        for (let i = 0; i < stars.length; i++) {
          const a = stars[i];
          if (a.hiddenUntil > clock) continue;
          for (let j = i + 1; j < stars.length; j++) {
            const b = stars[j];
            if (b.hiddenUntil > clock) continue;
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < LINK * LINK) {
              ctx.strokeStyle = `rgba(148, 233, 255, ${(1 - Math.sqrt(d2) / LINK) * 0.18})`;
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
        }
      }

      // events
      if (!reduced) {
        if (clock >= nextEventAt) {
          pickEvent();
          nextEventAt = clock + (phone ? rand(9, 19) : rand(7, 15));
        }
        for (let i = effects.length - 1; i >= 0; i--) {
          if (!effects[i].update(dt)) effects.splice(i, 1);
        }
        effects.forEach((e) => e.draw());

        ctx.lineCap = "round";
        for (let i = streaks.length - 1; i >= 0; i--) {
          const s = streaks[i];
          s.age += dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.age >= s.life || s.y > height + 60 || s.x < -260 || s.x > width + 260) {
            streaks.splice(i, 1);
            continue;
          }
          const env = Math.sin(Math.PI * (s.age / s.life));
          const sp = Math.hypot(s.vx, s.vy);
          const tx = s.x - (s.vx / sp) * s.len;
          const ty = s.y - (s.vy / sp) * s.len;
          const gr = ctx.createLinearGradient(tx, ty, s.x, s.y);
          gr.addColorStop(0, "rgba(160, 225, 255, 0)");
          gr.addColorStop(1, `rgba(245, 252, 255, ${0.95 * env})`);
          ctx.strokeStyle = gr;
          ctx.lineWidth = s.w;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(s.x, s.y);
          ctx.stroke();
          stamp(glowWhite, s.x, s.y, 8, 0.8 * env);
        }
      }
    };

    // ---------- main loop ----------
    let acc = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!visible) {
        last = now;
        return;
      }
      let dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (reduced) {
        // keep it calm: redraw a few times a second, nothing moves
        acc += dt;
        if (acc < 0.25) return;
        dt = 0;
        acc = 0;
      }
      clock += dt;
      // a graphics reset also drops the scale, which would draw the sky into
      // the top left corner only, so set it again on every frame
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (document.documentElement.classList.contains("dark")) drawNight(dt);
      else drawDay(dt);
    };
    raf = requestAnimationFrame(frame);

    const onVisibility = () => {
      visible = !document.hidden;
      last = performance.now();
    };

    // the sprites (glows, clouds) are blank after a reset too: rebuild them
    const onRestored = () => setGeneration((g) => g + 1);
    canvas.addEventListener("contextrestored", onRestored);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    if (finePointer) {
      window.addEventListener("mousemove", onMove, { passive: true });
      document.documentElement.addEventListener("mouseleave", onLeave);
    }

    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("contextrestored", onRestored);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("mousemove", onMove);
      document.documentElement.removeEventListener("mouseleave", onLeave);
    };
  }, [generation]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 w-full h-full -z-10 pointer-events-none"
      style={{ willChange: "transform" }}
    />
  );
}
