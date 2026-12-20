// Registers the service worker (fast repeat visits, offline shell) and tells
// the page when a newer version of the site is waiting.
export const SW_UPDATE_EVENT = "tvr-sw-update";

let waiting: ServiceWorker | null = null;

export function applySiteUpdate() {
  if (waiting) {
    waiting.postMessage({ type: "SKIP_WAITING" });
  } else {
    window.location.reload();
  }
}

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;

  const url = `${import.meta.env.BASE_URL}sw.js`;
  const scope = import.meta.env.BASE_URL;

  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(url, { scope })
      .then((reg) => {
        const announce = (worker: ServiceWorker | null) => {
          // Only a *replacement* is an update; the very first install is not.
          if (worker && navigator.serviceWorker.controller) {
            waiting = worker;
            window.dispatchEvent(new Event(SW_UPDATE_EVENT));
          }
        };

        if (reg.waiting) announce(reg.waiting);

        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          worker?.addEventListener("statechange", () => {
            if (worker.state === "installed") announce(worker);
          });
        });

        // Look for a new version whenever the visitor comes back to the tab.
        document.addEventListener("visibilitychange", () => {
          if (!document.hidden) reg.update().catch(() => undefined);
        });
      })
      .catch(() => undefined);
  });

  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
}
