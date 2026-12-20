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
        className="absolute left-0.5 top-0.5 h-7 w-[1.85rem] rounded-full bg-cyan-600 shadow-[0_0_10px_rgba(8,145,178,0.7)] transition-transform duration-300 ease-out"
        style={{ transform: isBn ? "translateX(100%)" : "translateX(0)" }}
      />
      <span className={`relative z-10 w-1/2 text-center transition-colors ${!isBn ? "text-white" : "text-muted-foreground"}`}>EN</span>
      <span
        className={`relative z-10 w-1/2 text-center transition-colors ${isBn ? "text-white" : "text-muted-foreground"}`}
        style={{ fontFamily: "'Hind Siliguri', 'Noto Sans Bengali', sans-serif" }}
      >
        বাং
      </span>
    </button>
  );
}
