import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { Minimize } from "lucide-react";

const MAX = 4;
const IDLE = 3000; // buttons fade this long after the last tap
const DIAL_IDLE = 1500; // the dial closes this long after the finger lifts
const clampZoom = (z: number) => Math.min(MAX, Math.max(1, z));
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

  const wake = useCallback(() => {
    setAwake(true);
    setTaps((n) => n + 1); // restarts the fade timer
  }, []);

  useEffect(() => {
    target.style.transform = zoom === 1 ? "" : `scale(${zoom})`;
  }, [target, zoom]);
  // Leaving full screen puts the player back to normal size
  useEffect(() => () => void (target.style.transform = ""), [target]);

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
    const tappedVideo = () => {
      setDial(false);
      wake();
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
      if (is && !was) wake();
      was = is;
    }, 250);
    box.focus({ preventScroll: true });
    window.addEventListener("blur", onBlur);
    box.addEventListener("pointerdown", onDown);
    return () => {
      clearTimeout(later);
      clearInterval(poll);
      window.removeEventListener("blur", onBlur);
      box.removeEventListener("pointerdown", onDown);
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
          <button type="button" aria-label="Zoom" className={round} onClick={() => setDial(true)}>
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

// The dial is the top of a wheel whose centre sits below the screen
const CX = 220;
const CY = 240;
const RADIUS = 230;
const TICK = 218; // outer end of the tick marks
const PER_DOUBLING = 44; // degrees of wheel between 1× and 2×
const angle = (z: number) => Math.log2(z) * PER_DOUBLING;
const at = (degrees: number, r: number) => {
  const a = (degrees * Math.PI) / 180;
  return [CX + r * Math.sin(a), CY - r * Math.cos(a)];
};

/** A zoom wheel like a camera's: turn it, or tap a number. */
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
  const drag = useRef<{ x: number; from: number; moved: boolean } | null>(null);
  const [holding, setHolding] = useState(false);

  useEffect(() => {
    if (holding) return;
    const timer = setTimeout(onDone, DIAL_IDLE);
    return () => clearTimeout(timer);
  }, [holding, value, onDone]);

  // "Full" is where the picture just reaches every edge of the screen
  const full = fill > 1.08 && fill < 1.85 ? fill : null;
  const marks = [
    { z: 1, name: "1" },
    ...(full ? [{ z: full, name: full.toFixed(1), note: "full" }] : []),
    { z: 2, name: "2" },
    { z: 4, name: "4" },
  ];
  const minor = [1.2, 1.4, 1.6, 1.8, 2.4, 2.8, 3.2, 3.6].filter((z) => !full || Math.abs(z - full) > 0.08);
  const snap = (z: number, near: number) =>
    marks.find((m) => Math.abs(Math.log2(z / m.z)) < near)?.z ?? z;

  // Screen pixels of drag for each doubling: the length of that arc
  const pxPerDoubling = (TICK * PER_DOUBLING * Math.PI) / 180;

  const down = (e: PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, from: Math.log2(value), moved: false };
    setHolding(true);
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 6) d.moved = true;
    // turning the wheel to the left brings the bigger numbers up
    if (d.moved) onChange(clampZoom(2 ** (d.from - dx / pxPerDoubling)));
  };
  const up = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    drag.current = null;
    setHolding(false);
    if (!d) return;
    if (d.moved) return onChange(snap(value, 0.05));
    // a tap: turn to the spot that was touched
    const box = e.currentTarget.getBoundingClientRect();
    const offset = ((e.clientX - box.left) / box.width) * 440 - CX;
    const turn = (Math.asin(Math.max(-1, Math.min(1, offset / TICK))) * 180) / Math.PI;
    onChange(snap(clampZoom(2 ** (Math.log2(value) + turn / PER_DOUBLING)), 0.14));
  };
  const cancel = () => {
    drag.current = null;
    setHolding(false);
  };
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1 }[e.key];
    if (step) onChange(clampZoom(value + step));
  };

  return (
    <div className="absolute inset-x-0 bottom-0 z-10 mx-auto flex w-full max-w-[440px] select-none flex-col items-center">
      <span className="pointer-events-none mb-1 rounded-full bg-black/65 px-3 py-0.5 text-sm font-semibold text-yellow-400">
        {label(value)}
      </span>
      <svg
        viewBox="0 0 440 130"
        className="w-full cursor-grab touch-none"
        role="slider"
        tabIndex={0}
        aria-label="Zoom level"
        aria-valuemin={1}
        aria-valuemax={MAX}
        aria-valuenow={Number(value.toFixed(2))}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onKeyDown={keys}
      >
        <circle cx={CX} cy={CY} r={RADIUS} fill="rgba(20,20,22,0.62)" />
        <g transform={`rotate(${-angle(value)} ${CX} ${CY})`}>
          {minor.map((z) => (
            <line
              key={z}
              transform={`rotate(${angle(z)} ${CX} ${CY})`}
              x1={CX}
              x2={CX}
              y1={CY - TICK}
              y2={CY - TICK + 13}
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="2"
              strokeLinecap="round"
            />
          ))}
          {marks.map((m) => {
            const [x, y] = at(angle(m.z), TICK - 36);
            return (
              <g key={m.name}>
                <line
                  transform={`rotate(${angle(m.z)} ${CX} ${CY})`}
                  x1={CX}
                  x2={CX}
                  y1={CY - TICK}
                  y2={CY - TICK + 17}
                  stroke="white"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <text
                  transform={`rotate(${angle(m.z)} ${x} ${y})`}
                  x={x}
                  y={y}
                  textAnchor="middle"
                  fill="white"
                  fontSize="17"
                >
                  {m.name}
                  {"note" in m && (
                    <tspan x={x} dy="15" fontSize="12" fill="rgba(255,255,255,0.6)">
                      {m.note}
                    </tspan>
                  )}
                </text>
              </g>
            );
          })}
        </g>
        <line x1={CX} x2={CX} y1={CY - TICK - 4} y2={CY - TICK + 17} stroke="#facc15" strokeWidth="4" strokeLinecap="round" />
      </svg>
    </div>
  );
}
