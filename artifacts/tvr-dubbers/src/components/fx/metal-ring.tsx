import type { ReactElement } from "react";

// Liquid metal ring drawn with CSS only (see .metal-ring in index.css). The
// WebGL version showed up as a plain black border on a real phone, so this one
// needs no graphics support beyond ordinary gradients.

/** Ring around a round button. */
export function MetalRing({ children }: { children: ReactElement }) {
  return <span className="metal-ring">{children}</span>;
}

/** Ring around a full-width pill button. */
export function MetalPill({ children }: { children: ReactElement }) {
  return <div className="metal-ring metal-ring-pill">{children}</div>;
}
