import { useEffect, useRef, type ReactNode } from "react";
import { getMotionProfile, prefersReducedMotion } from "@/lib/motion";

// Tiles and text trail the real scroll position by a moment. The page still
// scrolls natively; this layer is only nudged the other way by however far the
// smoothed position has fallen behind, so it starts after a moment and keeps
// gliding for about 0.3s after the finger or wheel stops. The sticky top bar
// and the star / cloud background sit outside this layer and are not affected.
export function InertiaLayer({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || getMotionProfile().isPhone) return; // phones scroll natively: lag felt like lost touches

    let target = window.scrollY;
    let current = target;
    let last = performance.now();
    let raf = 0;
    let running = false;

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const profile = getMotionProfile();
      // time constant: about 95% of the gap is closed after `inertiaSeconds`
      const tau = profile.inertiaSeconds / 3;
      current += (target - current) * (1 - Math.exp(-dt / tau));

      if (Math.abs(target - current) < 0.25) {
        current = target;
        el.style.transform = "";
        running = false;
        return;
      }

      const lag = Math.max(-profile.inertiaMaxLag, Math.min(profile.inertiaMaxLag, target - current));
      el.style.transform = `translate3d(0, ${lag.toFixed(2)}px, 0)`;
      raf = requestAnimationFrame(tick);
    };

    const onScroll = () => {
      target = window.scrollY;
      if (!running) {
        running = true;
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };

    // keep the smoothed position honest if the page jumps while nothing is running
    const onResize = () => {
      if (!running) {
        target = window.scrollY;
        current = target;
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(raf);
      el.style.transform = "";
    };
  }, []);

  return (
    <div ref={ref} className="inertia-layer">
      {children}
    </div>
  );
}
