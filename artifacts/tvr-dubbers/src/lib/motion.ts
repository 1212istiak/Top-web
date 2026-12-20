import { useSyncExternalStore } from "react";

// One animation set, scaled per device (phone = small vertical screen,
// desktop = big horizontal screen). Every animated piece reads these numbers
// instead of hard-coding its own timing and travel distance.
export type MotionProfile = {
  isPhone: boolean;
  /** multiplies durations (1 = desktop pace, lower = snappier) */
  speed: number;
  /** multiplies travel distances in px */
  distance: number;
  /** inertia lag after scrolling stops, in seconds */
  inertiaSeconds: number;
  /** max px the content may trail behind the real scroll position */
  inertiaMaxLag: number;
};

const PHONE: MotionProfile = { isPhone: true, speed: 0.8, distance: 0.55, inertiaSeconds: 0.3, inertiaMaxLag: 90 };
const DESKTOP: MotionProfile = { isPhone: false, speed: 1, distance: 1, inertiaSeconds: 0.3, inertiaMaxLag: 160 };

const QUERY = "(max-width: 767px)";

export function getMotionProfile(): MotionProfile {
  if (typeof window === "undefined") return DESKTOP;
  return window.matchMedia(QUERY).matches ? PHONE : DESKTOP;
}

function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function useMotionProfile(): MotionProfile {
  return useSyncExternalStore(
    subscribe,
    () => getMotionProfile(),
    () => DESKTOP,
  );
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
