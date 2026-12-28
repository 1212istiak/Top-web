import type { RefObject } from "react";
import { Maximize, ZoomIn } from "lucide-react";
import { canZoom, type PlayerControls } from "@/components/fullscreen-frame";
import { cn } from "@/lib/utils";

/**
 * The button under the video on phones: full screen with our zoom controls.
 * A direct tap on our own button always works; an embedded player's full screen
 * button doesn't hand over to us in every browser.
 */
export function ZoomButton({ player, className }: { player: RefObject<PlayerControls | null>; className?: string }) {
  if (!canZoom()) return null;
  return (
    <button
      type="button"
      data-zoom-button
      onClick={() => player.current?.fullscreen()}
      className={cn(
        "flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold liquid-pill liquid-raised",
        className,
      )}
    >
      <Maximize className="h-4 w-4" />
      Full screen with zoom
      <ZoomIn className="h-4 w-4" />
    </button>
  );
}
