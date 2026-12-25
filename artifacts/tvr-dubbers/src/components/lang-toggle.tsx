import { useLang } from "@/hooks/use-lang";

/** English / Bengali switch for the top bar, sitting beside the dark / light switch. */
export function LangToggle({ className = "" }: { className?: string }) {
  const [lang, setLang] = useLang();
  const isBn = lang === "bn";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isBn}
      aria-label="Switch language between English and Bengali"
      onClick={() => setLang(isBn ? "en" : "bn")}
      className={`relative inline-flex h-8 w-[3.9rem] shrink-0 items-center rounded-full liquid-pill liquid-static p-0.5 text-[11px] font-bold outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${className}`}
    >
      <span
        aria-hidden="true"
        className="liquid-knob [--knob-h:1.75rem] [--knob:1.85rem] [--pad:2px] shadow-[0_0_10px_rgba(8,145,178,0.8)]"
        data-state={isBn ? "checked" : "unchecked"}
      />
      <span className={`relative z-10 w-1/2 text-center transition-colors ${!isBn ? "text-slate-900" : "text-muted-foreground"}`}>EN</span>
      <span
        className={`relative z-10 w-1/2 text-center transition-colors ${isBn ? "text-slate-900" : "text-muted-foreground"}`}
        style={{ fontFamily: "'Hind Siliguri', 'Noto Sans Bengali', sans-serif" }}
      >
        বাং
      </span>
    </button>
  );
}
