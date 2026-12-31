import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { Minimize } from "lucide-react";

const MIN = 0.5;
const MAX = 4;
const IDLE = 3000; // buttons fade this long after the last tap
const DIAL_IDLE = 3000; // the dial closes this long after the finger lifts
const PEEK = 6000; // after a tap, a zoomed video stays at normal size this long
const clampZoom = (z: number) => Math.min(MAX, Math.max(MIN, z));
const label = (z: number) => `${Number(z.toFixed(1))}×`;

/** How much the picture must grow to leave no black around the screen. */
function fillScale(target: HTMLElement) {
  const picture =
    target instanceof HTMLVideoElement && target.videoWidth ? target.videoWidth / target.videoHeight : 16 / 9;
  const screen = target.clientWidth / target.clientHeight;
  return Math.max(screen / picture, picture / screen);
}

/**
 * The buttons over our full screen: zoom and exit, bottom right. They fade to
 * almost nothing and come back when the video is tapped.
 *
 * Zooming scales the whole player, its own buttons and captions included, and
 * nothing inside an embedded player can be scaled on its own. So a tap on a
 * zoomed video puts it back to normal size for a moment, to use them.
 */
export function FullscreenControls({
  frame,
  target,
  lifted,
  onExit,
}: {
  frame: RefObject<HTMLDivElement | null>;
  target: HTMLElement;
  lifted: boolean;
  onExit: () => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [dial, setDial] = useState(false);
  const [awake, setAwake] = useState(true);
  const [taps, setTaps] = useState(0);
  const [peek, setPeek] = useState(0); // counts taps while shown at normal size; 0 = zoomed
  const dialOpen = useRef(dial);
  dialOpen.current = dial;

  const wake = useCallback(() => {
    setAwake(true);
    setTaps((n) => n + 1); // restarts the fade timer
  }, []);

  useEffect(() => {
    target.style.transform = zoom === 1 || peek ? "" : `scale(${zoom})`;
    // gliding suits a tap; under a sliding finger it would only lag
    target.style.transition = dial ? "" : "transform 200ms ease";
  }, [target, zoom, peek, dial]);
  // Leaving full screen puts the player back to normal size
  useEffect(() => () => void (target.style.transform = target.style.transition = ""), [target]);

  useEffect(() => {
    if (!peek) return;
    const timer = setTimeout(() => setPeek(0), PEEK);
    return () => clearTimeout(timer);
  }, [peek]);

  useEffect(() => {
    if (!awake || dial) return;
    const timer = setTimeout(() => setAwake(false), IDLE);
    return () => clearTimeout(timer);
  }, [awake, dial, taps]);

  // A tap on an embedded player never reaches this page. What does show is the
  // page losing focus to the player, so take the focus back to see the next one.
  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    let later: ReturnType<typeof setTimeout>;
    let closedDialAt = 0;
    let ownTouchAt = 0;
    const tappedVideo = () => {
      wake();
      // a tap that closes the dial is only that; so is its second report
      if (dialOpen.current) {
        dialOpen.current = false;
        closedDialAt = Date.now();
        setDial(false);
      } else if (Date.now() - closedDialAt > 1000) {
        setPeek((n) => n + 1);
      }
    };
    const onOwn = (e: Event) => {
      if ((e.target as Element).closest("[data-fullscreen-controls]")) ownTouchAt = Date.now();
    };
    const onBlur = () => {
      clearTimeout(later);
      later = setTimeout(() => {
        const now = document.activeElement;
        if (!(now instanceof HTMLIFrameElement) || !box.contains(now)) return;
        tappedVideo();
        box.focus({ preventScroll: true });
      }, 250);
    };
    // a video file, or the black around it, is our own and reports taps itself
    const onDown = (e: Event) => {
      if (!(e.target as Element).closest("[data-fullscreen-controls]")) tappedVideo();
    };
    // Backup for browsers that don't move focus: a tap in the player still counts
    // as "the user just did something" for this page
    let was = !!navigator.userActivation?.isActive;
    const poll = setInterval(() => {
      const is = !!navigator.userActivation?.isActive;
      // our own buttons count as activity too, but not as a tap on the video
      if (is && !was) {
        if (Date.now() - ownTouchAt > 1000) tappedVideo();
        else wake();
      }
      was = is;
    }, 250);
    box.focus({ preventScroll: true });
    window.addEventListener("blur", onBlur);
    box.addEventListener("pointerdown", onDown);
    // a finger only counts as activity when it lifts, which can be seconds later
    box.addEventListener("pointerdown", onOwn, true);
    box.addEventListener("pointerup", onOwn, true);
    return () => {
      clearTimeout(later);
      clearInterval(poll);
      window.removeEventListener("blur", onBlur);
      box.removeEventListener("pointerdown", onDown);
      box.removeEventListener("pointerdown", onOwn, true);
      box.removeEventListener("pointerup", onOwn, true);
    };
  }, [frame, wake]);

  const closeDial = useCallback(() => {
    setDial(false);
    setAwake(false); // done zooming: straight back to faint
  }, []);

  const round =
    "flex h-11 min-w-11 items-center justify-center rounded-full border border-white/30 bg-black/60 px-2 text-sm font-semibold text-white";

  return (
    <div data-fullscreen-controls>
      {dial ? (
        <ZoomDial value={zoom} fill={fillScale(target)} onChange={setZoom} onDone={closeDial} />
      ) : (
        <div
          data-awake={awake}
          className={`absolute bottom-[calc(env(safe-area-inset-bottom)+12px)] right-[calc(env(safe-area-inset-right)+12px)] z-10 flex gap-3 transition-opacity duration-300 ${awake ? "opacity-100" : "opacity-20"}`}
        >
          <button
            type="button"
            aria-label="Zoom"
            className={round}
            onClick={() => {
              setPeek(0); // the dial shows the zoom it is changing
              setDial(true);
            }}
          >
            {label(zoom)}
          </button>
          <button type="button" aria-label="Exit full screen" className={round} onClick={onExit}>
            <Minimize className="h-5 w-5" />
          </button>
        </div>
      )}
      {lifted && awake && !dial && (
        <span className="pointer-events-none absolute inset-x-0 bottom-[12%] mx-auto hidden w-fit rounded-full bg-black/70 px-3 py-1 text-xs text-white portrait:block">
          Turn your phone sideways
        </span>
      )}
    </div>
  );
}

// The dial is the edge of a wheel whose centre is off the screen. These are the
// numbers for the sideways phone, where it sits on the right; upright, the same
// drawing is turned to sit along the bottom.
const DEPTH = 150; // how far it reaches into the screen
const SPAN = 440; // its length along the edge
const CX = 240;
const CY = SPAN / 2;
const RADIUS = 230;
const TICK = 218; // outer end of the tick marks
const LABEL = 184; // where the numbers sit
const PER_DOUBLING = 44; // degrees of wheel between 1× and 2×
const DRAG_PER_DOUBLING = 120; // pixels of finger movement for the same
const SLOP = 12; // a finger that moves less than this has only tapped
const MINOR = [0.6, 0.7, 0.8, 0.9, 1.2, 1.4, 1.6, 1.8, 2.4, 2.8, 3.2, 3.6];

/** A point on the wheel, `turn` degrees from the pointer (bigger zoom is higher). */
const at = (turn: number, r: number) => {
  const a = (turn * Math.PI) / 180;
  return [CX - r * Math.cos(a), CY - r * Math.sin(a)];
};

function useUpright() {
  const [upright, setUpright] = useState(() => window.matchMedia("(orientation: portrait)").matches);
  useEffect(() => {
    const query = window.matchMedia("(orientation: portrait)");
    const update = () => setUpright(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return upright;
}

/** A zoom wheel like a camera's: slide it, or tap a number. */
function ZoomDial({
  value,
  fill,
  onChange,
  onDone,
}: {
  value: number;
  fill: number;
  onChange: (z: number) => void;
  onDone: () => void;
}) {
  const upright = useUpright();
  const drag = useRef<{ x: number; y: number; from: number; moved: boolean } | null>(null);
  const latest = useRef(value);
  latest.current = value;
  const [holding, setHolding] = useState(false);

  useEffect(() => {
    if (holding) return;
    const timer = setTimeout(onDone, DIAL_IDLE);
    return () => clearTimeout(timer);
  }, [holding, value, onDone]);

  const set = (z: number) => {
    latest.current = clampZoom(z);
    onChange(latest.current);
  };

  // "Full" is where the picture just reaches every edge of the screen
  const full = fill > 1.08 && fill < 1.85 ? fill : null;
  const marks = [
    { z: 0.5, name: "0.5" },
    { z: 1, name: "1" },
    ...(full ? [{ z: full, name: full.toFixed(1), note: "full" }] : []),
    { z: 2, name: "2" },
    { z: 4, name: "4" },
  ];
  const minor = MINOR.filter((z) => !full || Math.abs(z - full) > 0.08);
  const snap = (z: number, near: number) =>
    marks.find((m) => Math.abs(Math.log2(z / m.z)) < near)?.z ?? z;
  const turnOf = (z: number) => Math.log2(z / value) * PER_DOUBLING;
  // drawing coordinates -> where that is in the box on screen
  const place = (x: number, y: number) => (upright ? [SPAN - y, x] : [x, y]);
  const [boxWidth, boxHeight] = upright ? [SPAN, DEPTH] : [DEPTH, SPAN];

  const down = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, y: e.clientY, from: Math.log2(value), moved: false };
    setHolding(true);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= SLOP) return;
      d.moved = true;
      // keeps the slide going if the finger leaves the wheel
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    // slide down (or left, when upright) to bring the bigger numbers round
    const along = upright ? d.x - e.clientX : e.clientY - d.y;
    set(2 ** (d.from + along / DRAG_PER_DOUBLING));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    setHolding(false);
    if (!d) return;
    if (d.moved) return set(snap(latest.current, 0.05));
    if ((e.target as Element).closest("button")) return; // a number: its click does it
    // a tap on the wheel: turn to the spot that was touched
    const box = e.currentTarget.getBoundingClientRect();
    const bx = ((e.clientX - box.left) / box.width) * boxWidth;
    const by = ((e.clientY - box.top) / box.height) * boxHeight;
    const [x, y] = upright ? [by, SPAN - bx] : [bx, by];
    if (Math.hypot(x - CX, y - CY) > RADIUS) return onDone(); // beside the wheel
    const turn = (Math.asin(Math.max(-1, Math.min(1, (CY - y) / TICK))) * 180) / Math.PI;
    set(snap(clampZoom(value * 2 ** (turn / PER_DOUBLING)), 0.14));
  };
  const cancel = () => {
    drag.current = null;
    setHolding(false);
  };
  const pick = (e: MouseEvent, z: number) => {
    e.stopPropagation();
    set(z);
  };
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1 }[e.key];
    if (step) set(value + step);
  };

  return (
    <div
      data-zoom-dial
      className={`absolute z-10 touch-none select-none ${
        upright
          ? "bottom-0 left-1/2 aspect-[440/150] w-[min(100%,440px)] -translate-x-1/2"
          : "right-0 top-1/2 aspect-[150/440] h-[min(100%,440px)] -translate-y-1/2"
      }`}
      role="slider"
      tabIndex={0}
      aria-label="Zoom level"
      aria-orientation={upright ? "horizontal" : "vertical"}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      aria-valuenow={Number(value.toFixed(2))}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      onKeyDown={keys}
    >
      <svg viewBox={`0 0 ${boxWidth} ${boxHeight}`} className="pointer-events-none h-full w-full" aria-hidden>
        <g transform={upright ? `translate(${SPAN} 0) rotate(90)` : undefined}>
          <circle cx={CX} cy={CY} r={RADIUS} fill="rgba(20,20,22,0.62)" />
          {[...minor.map((z) => ({ z, major: false })), ...marks.map((m) => ({ z: m.z, major: true }))].map(
            ({ z, major }) => {
              const turn = turnOf(z);
              if (Math.abs(turn) > 75) return null;
              const [x1, y1] = at(turn, TICK);
              const [x2, y2] = at(turn, TICK - (major ? 17 : 13));
              return (
                <line
                  key={z}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={major ? "white" : "rgba(255,255,255,0.45)"}
                  strokeWidth={major ? 2.5 : 2}
                  strokeLinecap="round"
                />
              );
            },
          )}
          <line x1={CX - TICK - 4} x2={CX - TICK + 17} y1={CY} y2={CY} stroke="#facc15" strokeWidth="4" strokeLinecap="round" />
        </g>
      </svg>
      {marks.map((m) => {
        const turn = turnOf(m.z);
        if (Math.abs(turn) > 58) return null; // turned out of sight
        const [left, top] = place(...(at(turn, LABEL) as [number, number]));
        return (
          <button
            key={m.name}
            type="button"
            aria-label={`Zoom ${m.name}×`}
            className="absolute flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 touch-none flex-col items-center justify-center text-[15px] leading-none text-white"
            style={{ left: `${(left / boxWidth) * 100}%`, top: `${(top / boxHeight) * 100}%` }}
            onClick={(e) => pick(e, m.z)}
          >
            {m.name}
            {"note" in m && <span className="text-[10px] text-white/60">{m.note}</span>}
          </button>
        );
      })}
      <span
        className={`pointer-events-none absolute whitespace-nowrap rounded-full bg-black/65 px-3 py-0.5 text-sm font-semibold text-yellow-400 ${
          upright ? "bottom-full left-1/2 mb-1 -translate-x-1/2" : "right-full top-1/2 mr-1 -translate-y-1/2"
        }`}
      >
        {label(value)}
      </span>
    </div>
  );
}
