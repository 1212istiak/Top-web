import { useEffect, useState } from "react";
import { ChalkR } from "@/components/chalk-r";
import { useT } from "@/lib/i18n";

/** Shown when someone opens the site with no internet: a loading animation that says so. */
export function OfflineSplash({ onContinue }: { hasSaved?: boolean; onContinue: () => void }) {
  const t = useT();
  const [leaving, setLeaving] = useState(false);

  // No buttons: the animation plays for a moment, then she is simply in the site (saved pages if any).
  useEffect(() => {
    const id = window.setTimeout(() => {
      setLeaving(true);
      window.setTimeout(onContinue, 350);
    }, 2200);
    return () => window.clearTimeout(id);
  }, [onContinue]);

  // connection came back: leave the splash and let the site refresh itself
  useEffect(() => {
    const back = () => {
      setLeaving(true);
      window.setTimeout(onContinue, 350);
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [onContinue]);

  return (
    <div
      role="alert"
      className={`fixed inset-0 z-[10000] flex flex-col items-center justify-center gap-5 px-6 text-center intro-bg transition-opacity duration-300 ${
        leaving ? "opacity-0" : "opacity-100"
      }`}
    >
      <div className="relative h-36 w-28 sm:h-44 sm:w-36" style={{ filter: "drop-shadow(0 0 14px rgba(34,211,238,0.55))" }}>
        <ChalkR loop className="absolute inset-0 h-full w-full" />
      </div>
      <h2
        className="text-2xl font-bold tracking-[0.2em] text-cyan-100 sm:text-3xl offline-pulse"
        style={{ fontFamily: "'Orbitron', sans-serif" }}
      >
        {t("offline.title")}
      </h2>
      <p className="max-w-xs text-sm text-cyan-100/60">
        {t("offline.sub")}
      </p>
    </div>
  );
}
