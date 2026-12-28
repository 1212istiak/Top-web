import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from "react";
import { Maximize, Minimize, ZoomIn } from "lucide-react";

/** What a button outside the player can ask of it. */
export type PlayerControls = { fullscreen: () => void };

/** Zoom is for phones and tablets: a computer keeps the player's own full screen. */
export function canZoom() {
  return (
    window.matchMedia("(pointer: coarse)").matches &&
    (!!document.fullscreenEnabled || "showPopover" in HTMLElement.prototype)
  );
}

/**
 * The box around a video player that owns full screen.
 *
 * The pop-up has its own "Full screen with zoom" button that puts this box full
 * screen. iPhone, and some in-app browsers, have no full screen for a box, so
 * there it is lifted over the whole window instead.
 *
 * Embedded players belong to other sites: when one of them goes full screen by
 * itself, the browser sends every touch to it, so nothing of ours can be used on
 * top. Right after the player's own full screen button, this takes full screen
 * over with the box instead, which makes room for zoom. It also turns the
 * screen sideways, so it works with auto-rotate off and in the installed app.
 *
 * A plain video file can't be taken over like that (the browser uses up the tap
 * on its own button), so it gets a full screen button of ours instead.
 */
export function FullscreenFrame({
  controls,
  children,
}: {
  controls?: Ref<PlayerControls>;
  children: (ref: (el: HTMLElement | null) => void) => ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const player = useRef<HTMLElement | null>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [full, setFull] = useState(false);
  // filling the window where the browser has no full screen for us
  const [lifted, setLifted] = useState(false);

  const ref = useCallback((el: HTMLElement | null) => {
    player.current = el;
    setTarget(el);
  }, []);

  const enter = useCallback(() => {
    const box = frame.current;
    if (!box) return;
    // The popover layer shows the box above everything without moving it in the
    // page, so the video keeps playing
    const lift = () => {
      if (!box.showPopover || box.hasAttribute("popover")) return;
      box.setAttribute("popover", "manual");
      box.showPopover();
      setLifted(true);
    };
    if (document.fullscreenEnabled) box.requestFullscreen().catch(lift);
    else lift();
  }, []);
  const leave = () => {
    if (!lifted) return void document.exitFullscreen().catch(() => {});
    frame.current?.removeAttribute("popover");
    setLifted(false);
  };
  useImperativeHandle(controls, () => ({ fullscreen: enter }), [enter]);

  useEffect(() => {
    // Desktop and iPhone can't lock rotation and just ignore it
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (o: "landscape") => Promise<void> })
      | undefined;
    let locked = false;
    let ours = false;
    let handingOver = false;

    const turnSideways = () => {
      const video = player.current;
      // A tall video file is better left upright
      if (video instanceof HTMLVideoElement && video.videoHeight > video.videoWidth) return;
      if (!orientation?.lock) return;
      locked = true;
      orientation.lock("landscape").catch(() => {
        locked = false;
      });
    };
    const release = () => {
      if (!locked) return;
      locked = false;
      try {
        orientation!.unlock();
      } catch {
        /* nothing was locked */
      }
    };

    const onChange = async () => {
      const box = frame.current;
      const now = document.fullscreenElement;
      if (box && now === box) {
        ours = true;
        setFull(true);
        turnSideways();
      } else if (box && now && now === player.current) {
        if (ours) {
          // The player's button was pressed while already full screen: leave
          await document.exitFullscreen().catch(() => {});
          if (document.fullscreenElement === box) await document.exitFullscreen().catch(() => {});
        } else if (!handingOver && canZoom() && navigator.userActivation?.isActive) {
          handingOver = true;
          try {
            await document.exitFullscreen();
            await box.requestFullscreen();
          } catch {
            /* left the small player; tapping full screen again retries */
          } finally {
            handingOver = false;
          }
        } else {
          turnSideways();
        }
      } else if (!handingOver) {
        ours = false;
        setFull(false);
        release();
      }
    };

    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      release();
    };
  }, []);

  return (
    <div ref={frame} data-player-frame className="relative h-full w-full overflow-hidden bg-black">
      {children(ref)}
      {target instanceof HTMLVideoElement && canZoom() && !full && !lifted && (
        <button
          type="button"
          aria-label="Full screen"
          className="absolute right-2 top-2 z-[5] rounded-full border border-white/40 bg-black/60 p-2 text-white"
          onClick={enter}
        >
          <Maximize className="h-4 w-4" />
        </button>
      )}
      {(full || lifted) && target && <FullscreenZoom target={target} onExit={leave} />}
      {lifted && (
        <span className="pointer-events-none absolute inset-x-0 bottom-[12%] mx-auto hidden w-fit rounded-full bg-black/70 px-3 py-1 text-xs text-white portrait:block">
          Turn your phone sideways
        </span>
      )}
    </div>
  );
}

const MAX = 4;
type View = { scale: number; x: number; y: number };
const NORMAL: View = { scale: 1, x: 0, y: 0 };

/** How much the picture must grow to leave no black around the screen. */
function fillScale(target: HTMLElement) {
  const picture =
    target instanceof HTMLVideoElement && target.videoWidth ? target.videoWidth / target.videoHeight : 16 / 9;
  const screen = target.clientWidth / target.clientHeight;
  return Math.max(screen / picture, picture / screen);
}

/** Keeps the zoomed picture from being dragged off the screen. */
function clamp({ scale, x, y }: View, target: HTMLElement): View {
  const s = Math.min(MAX, Math.max(1, scale));
  const maxX = ((s - 1) * target.clientWidth) / 2;
  const maxY = ((s - 1) * target.clientHeight) / 2;
  return { scale: s, x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
}

/**
 * "Zoom" and "Exit" buttons over the full screen video. Touches on an embedded player
 * never reach this page, so while adjusting, a clear layer takes the pinch and
 * drag; "Done" hands the screen back to the player and keeps the zoom.
 */
function FullscreenZoom({ target, onExit }: { target: HTMLElement; onExit: () => void }) {
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [adjusting, setAdjusting] = useState(false);
  const [dim, setDim] = useState(false);
  const [view, setView] = useState<View>(NORMAL);

  useEffect(() => {
    target.style.transform = view.scale === 1 ? "" : `translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
  }, [target, view]);
  // Leaving full screen puts the player back to normal size
  useEffect(() => () => void (target.style.transform = ""), [target]);

  // Fade the button after a moment so it doesn't sit on the picture
  useEffect(() => {
    setDim(false);
    if (adjusting) return;
    const timer = setTimeout(() => setDim(true), 3500);
    return () => clearTimeout(timer);
  }, [adjusting]);

  const move = (e: PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    if (!before) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, now);
    // one finger drags, two fingers pinch (and drag by their midpoint)
    const ratio = other
      ? Math.hypot(now.x - other.x, now.y - other.y) / (Math.hypot(before.x - other.x, before.y - other.y) || 1)
      : 1;
    const share = other ? 0.5 : 1;
    setView((v) =>
      clamp({ scale: v.scale * ratio, x: v.x + (now.x - before.x) * share, y: v.y + (now.y - before.y) * share }, target),
    );
  };
  const lift = (e: PointerEvent) => pointers.current.delete(e.pointerId);
  // Act when the finger lifts: right after a quick swipe the browser can drop
  // the click that would follow. The click with detail 0 is the keyboard.
  const press = (run: () => void) => ({
    onPointerUp: run,
    onClick: (e: MouseEvent) => e.detail === 0 && run(),
  });

  const button = "rounded-full border border-white/40 bg-black/60 px-4 py-1.5 text-sm font-semibold text-white";
  const zoomed = view.scale === 1 ? "Zoom" : `Zoom ${view.scale.toFixed(1)}×`;

  if (!adjusting) {
    return (
      <div
        data-fullscreen-zoom
        className={`absolute left-1/2 top-2 z-10 flex -translate-x-1/2 gap-2 whitespace-nowrap transition-opacity duration-700 ${dim ? "opacity-70" : "opacity-100"}`}
      >
        <button type="button" className={`${button} flex items-center gap-1.5`} onClick={() => setAdjusting(true)}>
          <ZoomIn className="h-4 w-4" />
          {zoomed}
        </button>
        <button type="button" aria-label="Exit full screen" className={button} onClick={onExit}>
          <Minimize className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div
      data-fullscreen-zoom
      className="absolute inset-0 z-10 flex touch-none select-none flex-col items-center gap-1.5 pt-2"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerMove={move}
      onPointerUp={lift}
      onPointerCancel={lift}
    >
      <div className="flex gap-2">
        <button type="button" className={button} {...press(() => setView(clamp({ scale: fillScale(target), x: 0, y: 0 }, target)))}>
          Fill screen
        </button>
        <button type="button" className={button} {...press(() => setView(NORMAL))}>
          Reset
        </button>
        <button
          type="button"
          className={button}
          {...press(() => {
            pointers.current.clear();
            setAdjusting(false);
          })}
        >
          Done
        </button>
      </div>
      <span className="pointer-events-none rounded-full bg-black/60 px-3 py-0.5 text-xs text-white">
        Pinch to zoom, drag to move · {view.scale.toFixed(1)}×
      </span>
    </div>
  );
}
