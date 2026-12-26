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
 * The same ring around a pill button, made thicker than the library default (1px
 * looked like a plain black border on phones). No halo: it showed as a smudge.
 */
export function MetalPill({ children }: { children: ReactElement }) {
  return (
    <MetalFx variant="button" preset="chromatic" theme="dark" ringCssPx={4} disableGlow className="rounded-full" paused={prefersReducedMotion()} style={{ background: "#0b1220" }}>
      <div className="w-full rounded-full p-[4px]">{children}</div>
    </MetalFx>
  );
}
