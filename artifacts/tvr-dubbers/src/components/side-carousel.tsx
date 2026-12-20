import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getMotionProfile, prefersReducedMotion } from "@/lib/motion";
import { useT } from "@/lib/i18n";

/**
 * "Side scroll reveal": one endless row of tiles. The middle tile is shown
 * at 120% and fully visible; the tile on each side shows only its inner 30%.
 * When the row scrolls into view it spins fast and settles on the first tile
 * ("auto side scroll"), timed so the viewer never sees the start of the spin.
 * A hard swipe moves the row as hard as it was thrown, however many tiles
 * (or laps) that is.
 *
 * Rows with 3+ tiles loop. Two tiles are repeated to fill the loop. One tile
 * stays put and does not loop.
 */

const CENTER_SCALE = 1.2;
const SIDE_SCALE = 0.88;
const PEEK = 0.3; // share of a side tile that shows
const MAX_ROW_WIDTH = 1100; // on big screens the row stops growing and keeps its ratio

type Geometry = { rowWidth: number; tileWidth: number; step: number; sideStep: number };

function computeGeometry(containerWidth: number): Geometry {
  const rowWidth = Math.min(containerWidth, MAX_ROW_WIDTH);
  const gap = Math.max(8, rowWidth * 0.028);
  // centre half-width + gap + the visible 30% of a side tile must fill half the row
  const tileWidth = (rowWidth / 2 - gap) / (CENTER_SCALE / 2 + PEEK * SIDE_SCALE);
  const step = (CENTER_SCALE / 2 + SIDE_SCALE / 2) * tileWidth + gap;
  const sideStep = SIDE_SCALE * tileWidth + gap;
  return { rowWidth, tileWidth, step, sideStep };
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

function wrapOffset(i: number, pos: number, n: number) {
  let d = mod(i - pos, n);
  if (d > n / 2) d -= n;
  return d;
}

export type CarouselTileState = { isCenter: boolean; eager: boolean };

type Props<T> = {
  items: T[];
  getKey: (item: T) => string | number;
  renderItem: (item: T, state: CarouselTileState) => ReactNode;
  ariaLabel: string;
};

export function SideCarousel<T>({ items, getKey, renderItem, ariaLabel }: Props<T>) {
  const t = useT();
  const wrapRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<(HTMLDivElement | null)[]>([]);

  // two tiles are repeated so the row has enough to loop
  const slots = items.length === 2 ? [...items, ...items] : items;
  const n = slots.length;
  const loop = n >= 3;

  const [geom, setGeom] = useState<Geometry>(() => computeGeometry(360));
  const [rowHeight, setRowHeight] = useState(0);
  const [tileTop, setTileTop] = useState(12);
  const [active, setActive] = useState(0);

  const s = useRef({
    pos: 0,
    vel: 0,
    target: 0,
    mode: "idle" as "idle" | "drag" | "momentum" | "snap" | "intro",
    raf: 0,
    last: 0,
    introStart: 0,
    introFrom: 0,
    introDuration: 1150,
    dragged: false,
    introDone: false,
  });
  const geomRef = useRef(geom);
  geomRef.current = geom;
  const nRef = useRef(n);
  nRef.current = n;

  // ---- place every tile for the current position (no React work per frame) ----
  const apply = useCallback(() => {
    const { pos } = s.current;
    const g = geomRef.current;
    const count = nRef.current;
    const mid = g.rowWidth / 2;
    for (let i = 0; i < count; i++) {
      const el = tileRefs.current[i];
      if (!el) continue;
      if (count < 3) {
        // a lone tile: centred, not looping
        el.style.transform = `translate3d(${mid - g.tileWidth / 2}px,0,0) scale(1.1)`;
        el.style.opacity = "1";
        el.style.zIndex = "10";
        el.style.visibility = "visible";
        continue;
      }
      const d = wrapOffset(i, pos, count);
      const ad = Math.abs(d);
      const x = Math.sign(d) * (ad <= 1 ? ad * g.step : g.step + (ad - 1) * g.sideStep);
      const scale = ad <= 1 ? CENTER_SCALE - (CENTER_SCALE - SIDE_SCALE) * ad : SIDE_SCALE;
      const opacity = ad <= 1 ? 1 - 0.28 * ad : Math.max(0, 0.72 - 0.5 * (ad - 1));
      el.style.transform = `translate3d(${mid + x - g.tileWidth / 2}px,0,0) scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
      el.style.zIndex = String(Math.round(100 - ad * 10));
      el.style.visibility = ad > 2.2 ? "hidden" : "visible";
    }
  }, []);

  const settleActive = useCallback(() => {
    const count = nRef.current;
    if (count < 1) return;
    setActive(mod(Math.round(s.current.pos), count));
  }, []);

  // ---- animation loop ----
  const frame = useCallback(
    (now: number) => {
      const st = s.current;
      const dt = Math.min((now - st.last) / 1000, 0.05);
      st.last = now;

      if (st.mode === "momentum") {
        st.pos += st.vel * dt;
        st.vel *= Math.exp(-dt / 0.4);
        if (Math.abs(st.vel) < 0.7) {
          st.target = Math.round(st.pos + st.vel * 0.3);
          st.mode = "snap";
        }
      } else if (st.mode === "snap") {
        st.pos += (st.target - st.pos) * (1 - Math.exp(-dt / 0.09));
        if (Math.abs(st.target - st.pos) < 0.0008) {
          st.pos = st.target;
          st.mode = "idle";
        }
      } else if (st.mode === "intro") {
        const t01 = (now - st.introStart) / st.introDuration;
        if (t01 >= 1) {
          st.pos = 0;
          st.mode = "idle";
        } else {
          const e = 1 - Math.pow(1 - t01, 4); // ease out: fast, then settles
          st.pos = st.introFrom * (1 - e);
        }
      }

      apply();
      if (st.mode === "idle") {
        st.pos = mod(st.pos, Math.max(nRef.current, 1));
        apply();
        settleActive();
        return;
      }
      st.raf = requestAnimationFrame(frame);
    },
    [apply, settleActive],
  );

  const run = useCallback(
    (mode: "momentum" | "snap" | "intro") => {
      const st = s.current;
      st.mode = mode;
      st.last = performance.now();
      cancelAnimationFrame(st.raf);
      st.raf = requestAnimationFrame(frame);
    },
    [frame],
  );

  const goTo = useCallback(
    (index: number) => {
      const st = s.current;
      const count = nRef.current;
      if (count < 3) return;
      // shortest way round the loop
      const base = Math.round(st.pos);
      st.target = base + wrapOffset(index, base, count);
      run("snap");
    },
    [run],
  );

  const nudge = useCallback(
    (dir: 1 | -1) => {
      const st = s.current;
      if (nRef.current < 3) return;
      st.target = Math.round(st.mode === "snap" ? st.target : st.pos) + dir;
      run("snap");
    },
    [run],
  );

  // ---- size from the row's own width ----
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setGeom(computeGeometry(el.clientWidth || 360));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // row height follows the first tile (scaled up for the 120% centre tile)
  useLayoutEffect(() => {
    const first = tileRefs.current[0];
    if (!first) return;
    const update = () => {
      const h = first.offsetHeight;
      const row = Math.ceil(h * CENTER_SCALE) + 28;
      setRowHeight(row);
      setTileTop(Math.round((row - h) / 2));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(first);
    return () => ro.disconnect();
  }, [geom.tileWidth, n]);

  useLayoutEffect(() => {
    apply();
  }, [geom, n, apply]);

  // ---- auto side scroll: spin in just before the row scrolls into view ----
  useEffect(() => {
    const el = wrapRef.current;
    const st = s.current;
    if (!el || !loop) return;

    const dist = Math.max(8, n);
    if (!prefersReducedMotion() && !st.introDone) {
      st.pos = mod(-dist, n) - n; // parked a few laps behind, out of sight
      st.introFrom = st.pos; // spins forward to 0
      apply();
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting) || st.introDone) return;
        st.introDone = true;
        observer.disconnect();
        if (prefersReducedMotion()) {
          st.pos = 0;
          apply();
          settleActive();
          return;
        }
        st.introFrom = -dist;
        st.pos = -dist;
        st.introStart = performance.now();
        st.introDuration = 1150 * getMotionProfile().speed;
        run("intro");
      },
      // fires while the row is still ~40% of a screen below the fold
      { rootMargin: "0px 0px 40% 0px", threshold: 0 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(st.raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loop, n]);

  // ---- touch / mouse drag with throw ----
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !loop) return;
    const st = s.current;
    let startX = 0;
    let startY = 0;
    let startPos = 0;
    let pointerId: number | null = null;
    let locked = false;
    let samples: { x: number; t: number }[] = [];

    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      locked = false;
      st.dragged = false;
      samples = [{ x: e.clientX, t: performance.now() }];
    };

    const move = (e: PointerEvent) => {
      if (pointerId !== e.pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!locked) {
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
        locked = true;
        st.dragged = true;
        cancelAnimationFrame(st.raf);
        st.mode = "drag";
        startPos = st.pos;
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
        el.classList.add("is-dragging");
      }
      st.pos = startPos - dx / geomRef.current.step;
      apply();
      const now = performance.now();
      samples.push({ x: e.clientX, t: now });
      while (samples.length > 2 && now - samples[0].t > 90) samples.shift();
    };

    const up = (e: PointerEvent) => {
      if (pointerId !== e.pointerId) return;
      pointerId = null;
      el.classList.remove("is-dragging");
      if (!locked) return;
      const first = samples[0];
      const last = samples[samples.length - 1];
      const span = Math.max(last.t - first.t, 1) / 1000;
      const pxPerSec = (last.x - first.x) / span;
      // A hard flick carries on, but gently: scaled down and capped so it never feels like a runaway.
      st.vel = Math.max(-6, Math.min(6, (-pxPerSec / geomRef.current.step) * 0.5));
      if (Math.abs(st.vel) > 0.8 && performance.now() - last.t < 120) {
        run("momentum");
      } else {
        st.target = Math.round(st.pos);
        run("snap");
      }
      // swallow the click that follows a drag
      window.setTimeout(() => {
        st.dragged = false;
      }, 0);
    };

    // trackpad / shift+wheel sideways scroll
    let wheelTimer: ReturnType<typeof setTimeout> | undefined;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      cancelAnimationFrame(st.raf);
      st.mode = "drag";
      st.pos += e.deltaX / geomRef.current.step;
      apply();
      if (wheelTimer) clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        st.target = Math.round(st.pos);
        run("snap");
      }, 110);
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      if (wheelTimer) clearTimeout(wheelTimer);
    };
  }, [loop, apply, run]);

  if (n === 0) return null;

  return (
    <div
      ref={wrapRef}
      role="group"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={loop ? 0 : -1}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          nudge(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          nudge(-1);
        }
      }}
      className="side-carousel group/carousel relative -mx-4 sm:mx-auto outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 rounded-3xl"
      style={{
        maxWidth: MAX_ROW_WIDTH,
        height: rowHeight || undefined,
        overflowX: "clip",
        touchAction: "pan-y",
        cursor: loop ? "grab" : "default",
      }}
    >
      {slots.map((item, i) => {
        const isCenter = loop ? i === active : true;
        const near = Math.abs(wrapOffset(i, active, n)) <= 4;
        return (
          <div
            key={`${getKey(item)}-${i}`}
            ref={(el) => {
              tileRefs.current[i] = el;
            }}
            className="absolute left-0 will-change-transform"
            style={{ width: geom.tileWidth, top: tileTop, transformOrigin: "50% 50%" }}
            aria-hidden={!isCenter}
            onClickCapture={(e) => {
              if (s.current.dragged) {
                e.stopPropagation();
                e.preventDefault();
                return;
              }
              if (loop && !isCenter) {
                e.stopPropagation();
                e.preventDefault();
                goTo(i);
              }
            }}
          >
            {renderItem(item, { isCenter, eager: n <= 24 || near })}
          </div>
        );
      })}

      {loop && (
        <>
          <button
            type="button"
            aria-label={t("eps.prev")}
            onClick={() => nudge(-1)}
            className="absolute left-2 top-1/2 z-[200] hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full liquid-pill text-foreground opacity-0 transition-opacity group-hover/carousel:opacity-100 focus-visible:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:flex"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label={t("eps.next")}
            onClick={() => nudge(1)}
            className="absolute right-2 top-1/2 z-[200] hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full liquid-pill text-foreground opacity-0 transition-opacity group-hover/carousel:opacity-100 focus-visible:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:flex"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}
    </div>
  );
}
