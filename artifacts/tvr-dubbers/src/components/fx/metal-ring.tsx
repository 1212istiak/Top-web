import type { ReactElement } from "react";
import { MetalFx } from "metal-fx";
import { useHtmlTheme } from "@/hooks/use-html-theme";
import { prefersReducedMotion } from "@/lib/motion";

/** Liquid metal ring (libraries.dev) around a round button. Without WebGL2 the plain button shows. */
export function MetalRing({ children, onDark = false }: { children: ReactElement; onDark?: boolean }) {
  const theme = useHtmlTheme();
  return (
    <MetalFx variant="circle" preset="chromatic" innerShadow strength={0.9} theme={onDark ? "dark" : theme} paused={prefersReducedMotion()}>
      {children}
    </MetalFx>
  );
}

/**
 * The same ring around a pill button. The ring is thin, so it gets a dark bezel
 * to shine against; the button sits inside it and keeps its own colour.
 */
export function MetalPill({ children }: { children: ReactElement }) {
  return (
    <MetalFx variant="button" preset="chromatic" theme="dark" className="rounded-full" paused={prefersReducedMotion()} style={{ background: "#0b1220" }}>
      <div className="w-full rounded-full p-[5px]">{children}</div>
    </MetalFx>
  );
}
