import type { ReactElement } from "react";
import { MetalFx } from "metal-fx";
import { useHtmlTheme } from "@/hooks/use-html-theme";

/** Liquid metal ring (libraries.dev) around a round button. Without WebGL2 the plain button shows. */
export function MetalRing({ children, onDark = false }: { children: ReactElement; onDark?: boolean }) {
  const theme = useHtmlTheme();
  return (
    <MetalFx variant="circle" preset="chromatic" innerShadow strength={0.9} theme={onDark ? "dark" : theme}>
      {children}
    </MetalFx>
  );
}
