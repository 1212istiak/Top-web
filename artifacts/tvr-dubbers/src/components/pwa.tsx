import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, RefreshCw, WifiOff } from "lucide-react";
import { useT } from "@/lib/i18n";
import { SW_UPDATE_EVENT, applySiteUpdate } from "@/lib/register-sw";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

let deferredPrompt: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as InstallEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notify();
  });
}

function useInstallEvent() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => deferredPrompt,
    () => null,
  );
}

/** "Install app" button. Only appears where the browser says the site can be installed. */
export function InstallButton({ className = "" }: { className?: string }) {
  const t = useT();
  const event = useInstallEvent();
  if (!event) return null;

  return (
    <button
      type="button"
      onClick={async () => {
        await event.prompt();
        await event.userChoice.catch(() => undefined);
        deferredPrompt = null;
        notify();
      }}
      aria-label={t("nav.install")}
      title={t("nav.install")}
      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full liquid-pill px-3 text-xs font-semibold text-foreground ${className}`}
    >
      <Download className="h-3.5 w-3.5 text-cyan-400" />
      <span className="hidden lg:inline">{t("nav.install")}</span>
    </button>
  );
}

/** "A new version is ready" banner, shown when the service worker finds a newer build. */
export function UpdateBanner() {
  const t = useT();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const on = () => setReady(true);
    window.addEventListener(SW_UPDATE_EVENT, on);
    return () => window.removeEventListener(SW_UPDATE_EVENT, on);
  }, []);

  if (!ready) return null;
  return (
    <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-[9990] flex -translate-x-1/2 items-center gap-3 rounded-full liquid-pill liquid-static px-4 py-2 text-sm text-foreground shadow-xl animate-in fade-in slide-in-from-top-4">
      <RefreshCw className="h-4 w-4 text-cyan-400" />
      <span>{t("pwa.update")}</span>
      <button
        type="button"
        onClick={applySiteUpdate}
        className="rounded-full bg-cyan-600 px-3 py-1 text-xs font-bold text-white hover:bg-cyan-500"
      >
        {t("pwa.refresh")}
      </button>
    </div>
  );
}

/** Small pill that appears while the phone is offline. */
export function OfflinePill() {
  const t = useT();
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && !navigator.onLine);

  useEffect(() => {
    const off = () => setOffline(true);
    const on = () => setOffline(false);
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, []);

  if (!offline) return null;
  return (
    <div className="fixed left-1/2 top-24 z-[9980] flex -translate-x-1/2 items-center gap-2 rounded-full liquid-pill liquid-static px-4 py-1.5 text-xs font-medium text-foreground shadow-lg animate-in fade-in">
      <WifiOff className="h-3.5 w-3.5 text-amber-400" />
      {t("offline.pill")}
    </div>
  );
}
