import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChalkR } from "@/components/chalk-r";
import { getMotionProfile } from "@/lib/motion";

export const INTRO_SEEN_KEY = "tvr_intro_seen_v1";

export function hasSeenIntro(): boolean {
  try {
    return localStorage.getItem(INTRO_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markIntroSeen() {
  try {
    localStorage.setItem(INTRO_SEEN_KEY, "1");
  } catch {
    /* ignore */
  }
}

const TV = ["T", "V"];
const DUBBERS = ["D", "U", "B", "B", "E", "R", "S"];
// Where each overlay letter lands among the 10 letters of the top-bar title
// "TVR DUBBERS" (spaces not counted): T0 V1 R2 D3 U4 B5 B6 E7 R8 S9.
const SLOT = { R: 2, TV: [0, 1], DUBBERS: [3, 4, 5, 6, 7, 8, 9] };
const FLICKERS = ["flick-a", "flick-b", "flick-c"];

/**
 * First-visit intro: chalk "R" writes itself, "TV" and "DUBBERS" flicker on like
 * tube-light signs, then every letter flies to the title in the top-left corner.
 */
export function IntroSplash({ onDone }: { onDone: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const flownRef = useRef(false);
  const [go, setGo] = useState(false);
  const profile = getMotionProfile();

  // hide the real title while the intro owns the screen
  useLayoutEffect(() => {
    document.documentElement.classList.add("intro-active");
    return () => document.documentElement.classList.remove("intro-active");
  }, []);

  // TV lights up first (right after the R is written), DUBBERS a moment later, each tube on its own random flicker
  const flicker = useMemo(
    () =>
      [...TV, ...DUBBERS].map((_, i) => ({
        cls: FLICKERS[Math.floor(Math.random() * FLICKERS.length)],
        base: i < TV.length ? 1.75 : 2.4,
        delay: Math.random() * (i < TV.length ? 0.45 : 0.7),
        dur: 0.75 + Math.random() * 0.5,
      })),
    [],
  );

  // The R stays dead centre; the TV sign sits to its left, so shift the whole sign by half the TV width.
  const tvRef = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setShift((tvRef.current?.offsetWidth ?? 0) / 2);
    measure();
    (document as Document & { fonts?: FontFaceSet }).fonts?.ready.then(measure);
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [go]);

  // start once the display font is ready (or after a short wait)
  useEffect(() => {
    let cancelled = false;
    const ready = (document as Document & { fonts?: FontFaceSet }).fonts;
    const wait = new Promise<void>((resolve) => setTimeout(resolve, 2500));
    const load = ready ? ready.load("900 64px 'Cinzel Decorative'").then(() => undefined).catch(() => undefined) : Promise.resolve();
    Promise.race([load, wait]).then(() => {
      if (!cancelled) setGo(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const finish = () => {
    document.documentElement.classList.remove("intro-active");
    window.setTimeout(onDone, 320);
  };

  const fly = () => {
    const root = rootRef.current;
    if (!root || flownRef.current) return;
    flownRef.current = true;
    markIntroSeen();
    root.classList.add("intro-fly");

    const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-site-title] [data-letter]"));
    const letters = Array.from(root.querySelectorAll<HTMLElement>("[data-slot]"));
    const dur = 1150 * profile.speed;
    const bg = root.querySelector<HTMLElement>("[data-bg]");
    bg?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur * 0.7, delay: dur * 0.45, fill: "forwards", easing: "ease-in" });

    let lastEnd = 0;
    letters.forEach((el, i) => {
      const target = targets[Number(el.dataset.slot)];
      if (!target || targets.length !== 10) {
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: "forwards" });
        lastEnd = Math.max(lastEnd, 420);
        return;
      }
      const a = el.getBoundingClientRect();
      const b = target.getBoundingClientRect();
      const dx = b.left + b.width / 2 - (a.left + a.width / 2);
      const dy = b.top + b.height / 2 - (a.top + a.height / 2);
      const scale = a.width > 0 ? b.width / a.width : 0.2;
      const delay = i * 45;
      el.animate(
        [
          { transform: "translate(0,0) scale(1)" },
          { transform: `translate(${dx}px,${dy}px) scale(${scale})` },
        ],
        { duration: dur, delay, easing: "cubic-bezier(.7,0,.2,1)", fill: "forwards" },
      );
      el.animate([{ textShadow: getComputedStyle(el).textShadow }, { textShadow: "0 0 0 rgba(0,0,0,0)" }], {
        duration: dur * 0.8,
        delay: delay + dur * 0.2,
        fill: "forwards",
      });
      lastEnd = Math.max(lastEnd, dur + delay);
    });

    window.setTimeout(finish, lastEnd + 80);
  };

  // run the whole intro on a timer, with a safety net so it can never get stuck
  useEffect(() => {
    if (!go) return;
    const flyAt = window.setTimeout(fly, 4500 * profile.speed);
    const safety = window.setTimeout(() => {
      document.documentElement.classList.remove("intro-active");
      onDone();
    }, 10500);
    return () => {
      window.clearTimeout(flyAt);
      window.clearTimeout(safety);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go]);

  const skip = () => {
    rootRef.current?.classList.add("intro-skipped");
    fly();
  };

  return (
    <div
      ref={rootRef}
      role="presentation"
      onClick={skip}
      className={`intro-root fixed inset-0 z-[10000] cursor-pointer select-none ${go ? "intro-go" : ""}`}
      style={{ ["--s" as string]: profile.speed }}
    >
      <div data-bg className="absolute inset-0 intro-bg" />
      <div className="absolute inset-0 flex items-center justify-center px-4">
        <div
          className="relative"
          style={{
            fontSize: "clamp(84px, 22vw, 200px)",
            fontFamily: "'Cinzel Decorative', serif",
            lineHeight: 1,
            transform: `translateX(${-shift}px)`,
          }}
        >
          {/* row 1: [TV] to the left of the chalk [R] */}
          <div className="flex items-end justify-center">
            <span ref={tvRef} className="inline-flex" style={{ letterSpacing: "0.02em", marginRight: "0.02em" }}>
              {TV.map((ch, i) => (
                <span
                  key={ch}
                  data-slot={SLOT.TV[i]}
                  className={`intro-neon ${flicker[i].cls}`}
                  style={{ ["--fd" as string]: `${flicker[i].dur}s`, ["--fdelay" as string]: `${flicker[i].delay}s`, ["--fbase" as string]: `${flicker[i].base}s` }}
                >
                  {ch}
                </span>
              ))}
            </span>
            <span data-slot={SLOT.R} className="intro-r relative inline-block">
              <span className="intro-r-glyph">R</span>
              <ChalkR className="absolute" />
            </span>
          </div>
          {/* row 2: [DUBBERS] under TVR, spread to the same width */}
          <div className="mt-[0.08em] flex justify-between" style={{ fontSize: "0.36em", marginTop: "0.2em" }}>
            {DUBBERS.map((ch, i) => {
              const f = flicker[TV.length + i];
              return (
                <span
                  key={i}
                  data-slot={SLOT.DUBBERS[i]}
                  className={`intro-neon ${f.cls}`}
                  style={{ ["--fd" as string]: `${f.dur}s`, ["--fdelay" as string]: `${f.delay}s`, ["--fbase" as string]: `${f.base}s` }}
                >
                  {ch}
                </span>
              );
            })}
          </div>
        </div>
      </div>
      <p className="intro-hint absolute bottom-6 left-0 right-0 text-center text-xs tracking-widest text-cyan-200/40">
        TAP TO SKIP
      </p>
    </div>
  );
}
