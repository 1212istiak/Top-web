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

  const flicker = useMemo(
    () =>
      [...TV, ...DUBBERS].map(() => ({
        cls: FLICKERS[Math.floor(Math.random() * FLICKERS.length)],
        delay: Math.random() * 0.75,
        dur: 0.8 + Math.random() * 0.5,
      })),
    [],
  );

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
    const flyAt = window.setTimeout(fly, 3300 * profile.speed);
    const safety = window.setTimeout(() => {
      document.documentElement.classList.remove("intro-active");
      onDone();
    }, 9000);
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
          className="flex flex-wrap items-end justify-center gap-x-[0.3em] gap-y-[0.12em] text-center"
          style={{ fontSize: "clamp(104px, 29vw, 230px)", fontFamily: "'Cinzel Decorative', serif", lineHeight: 1 }}
        >
          <span data-slot={SLOT.R} className="intro-r relative inline-block">
            <span className="intro-r-glyph">R</span>
            <ChalkR className="absolute" />
          </span>
          <span className="inline-flex" style={{ fontSize: "0.42em", letterSpacing: "0.05em" }}>
            {TV.map((ch, i) => (
              <span
                key={ch}
                data-slot={SLOT.TV[i]}
                className={`intro-neon ${flicker[i].cls}`}
                style={{ ["--fd" as string]: `${flicker[i].dur}s`, ["--fdelay" as string]: `${flicker[i].delay}s` }}
              >
                {ch}
              </span>
            ))}
          </span>
          <span className="inline-flex" style={{ fontSize: "0.42em", letterSpacing: "0.05em" }}>
            {DUBBERS.map((ch, i) => (
              <span
                key={i}
                data-slot={SLOT.DUBBERS[i]}
                className={`intro-neon ${flicker[TV.length + i].cls}`}
                style={{
                  ["--fd" as string]: `${flicker[TV.length + i].dur}s`,
                  ["--fdelay" as string]: `${flicker[TV.length + i].delay}s`,
                }}
              >
                {ch}
              </span>
            ))}
          </span>
        </div>
      </div>
      <p className="intro-hint absolute bottom-6 left-0 right-0 text-center text-xs tracking-widest text-cyan-200/40">
        TAP TO SKIP
      </p>
    </div>
  );
}
