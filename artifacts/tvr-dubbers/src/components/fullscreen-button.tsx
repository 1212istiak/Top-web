import type { RefObject } from "react";
import { Maximize } from "lucide-react";
import { canZoom, type PlayerControls } from "@/components/fullscreen-frame";
import { Button } from "@/components/ui/button";

/** Full screen, with zoom, from the pop-up itself (phones and tablets). */
export function FullscreenButton({
  player,
  className,
}: {
  player: RefObject<PlayerControls | null>;
  className?: string;
}) {
  if (!canZoom()) return null;
  return (
    <Button
      variant="secondary"
      aria-label="Full screen"
      data-fullscreen-button
      className={className}
      onClick={() => player.current?.fullscreen()}
    >
      <Maximize className="h-4 w-4" />
    </Button>
  );
}
