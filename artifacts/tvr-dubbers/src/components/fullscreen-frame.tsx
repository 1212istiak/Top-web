import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { FullscreenControls } from "@/components/fullscreen-controls";

/** What a button outside the player can ask of it. */
export type PlayerControls = { fullscreen: () => void };

/** Our full screen is for phones and tablets: a computer keeps the player's own. */
export function canZoom() {
  return (
    window.matchMedia("(pointer: coarse)").matches &&
    (!!document.fullscreenEnabled || "showPopover" in HTMLElement.prototype)
  );
}

/**
 * Without this, full screen stops short of the camera notch. It is only on
 * while full screen is, so the rest of the site keeps its usual safe edges.
 */
function coverNotch(on: boolean) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) return;
  const base = meta.content.replace(/,\s*viewport-fit=cover/, "");
  meta.content = on ? `${base}, viewport-fit=cover` : base;
}

/**
 * The box around a video player that owns full screen.
 *
 * The pop-up has its own full screen button that puts this box full screen.
 * iPhone, and some in-app browsers, have no full screen for a box, so there it
 * is lifted over the whole window instead.
 *
 * Embedded players belong to other sites: when one of them goes full screen by
 * itself, the browser sends every touch to it, so nothing of ours can be used on
 * top. Where the browser allows it, this takes full screen over with the box
 * right after the player's own button. It also turns the screen sideways, so it
 * works with auto-rotate off and in the installed app.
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
    coverNotch(true);
    // The popover layer shows the box above everything without moving it in the
    // page, so the video keeps playing
    const lift = () => {
      if (!box.showPopover || box.hasAttribute("popover")) return;
      box.setAttribute("popover", "manual");
      box.showPopover();
      setLifted(true);
    };
    if (document.fullscreenEnabled) box.requestFullscreen({ navigationUI: "hide" }).catch(lift);
    else lift();
  }, []);
  const leave = () => {
    if (!lifted) return void document.exitFullscreen().catch(() => {});
    frame.current?.removeAttribute("popover");
    coverNotch(false);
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
        coverNotch(true);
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
            coverNotch(true);
            await box.requestFullscreen({ navigationUI: "hide" });
          } catch {
            coverNotch(false); // left the small player; tapping full screen again retries
          } finally {
            handingOver = false;
          }
        } else {
          turnSideways();
        }
      } else if (!handingOver) {
        ours = false;
        coverNotch(false);
        setFull(false);
        release();
      }
    };

    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      coverNotch(false);
      release();
    };
  }, []);

  return (
    <div
      ref={frame}
      tabIndex={-1}
      data-player-frame
      className="relative h-full w-full overflow-hidden bg-black outline-none"
    >
      {children(ref)}
      {(full || lifted) && target && (
        <FullscreenControls frame={frame} target={target} lifted={lifted} onExit={leave} />
      )}
    </div>
  );
}
