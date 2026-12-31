/* TVR Dubbers service worker.
 * - page shell: network first, saved copy when offline
 * - built files (hashed, never change): saved after first load
 * - images and fonts: shown from the saved copy, refreshed quietly
 * Video players are separate pages (Dailymotion / Rumble) and are never touched.
 */
const BUILD = "__BUILD_ID__";
const SHELL = "tvr-shell-" + BUILD;
const FILES = "tvr-files-v1";
const IMAGES = "tvr-images-v1";
const SCOPE = self.registration.scope;
const KEEP = [SHELL, FILES, IMAGES];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) =>
        cache.addAll([SCOPE, SCOPE + "manifest.webmanifest", SCOPE + "favicon.ico", SCOPE + "logo.png"]),
      )
      .catch(() => undefined),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

async function trim(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length > max) {
    await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
  }
}

async function networkFirstShell(request) {
  const cache = await caches.open(SHELL);
  try {
    const fresh = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("slow")), 5000)),
    ]);
    // an episode page carries its own title, so it isn't kept as the site's page
    const isPage = fresh.headers.get("content-type")?.includes("text/html");
    if (fresh.ok && isPage && !new URL(request.url).pathname.includes("/episode/")) {
      cache.put(SCOPE, fresh.clone());
    }
    return fresh;
  } catch (err) {
    const saved = await cache.match(SCOPE);
    if (saved) return saved;
    throw err;
  }
}

async function cacheFirst(request, name) {
  const cache = await caches.open(name);
  const saved = await cache.match(request);
  if (saved) return saved;
  const fresh = await fetch(request);
  if (fresh && (fresh.ok || fresh.type === "opaque")) cache.put(request, fresh.clone());
  return fresh;
}

async function staleWhileRevalidate(request, name, max) {
  const cache = await caches.open(name);
  const saved = await cache.match(request);
  const refresh = fetch(request)
    .then((fresh) => {
      if (fresh && (fresh.ok || fresh.type === "opaque")) {
        cache.put(request, fresh.clone());
        trim(name, max);
      }
      return fresh;
    })
    .catch(() => undefined);
  return saved || (await refresh) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (request.mode === "navigate") {
    event.respondWith(networkFirstShell(request));
    return;
  }

  const sameOrigin = url.origin === self.location.origin;

  if (sameOrigin && url.pathname.includes("/assets/")) {
    event.respondWith(cacheFirst(request, FILES));
    return;
  }

  if (request.destination === "image") {
    event.respondWith(staleWhileRevalidate(request, IMAGES, 200));
    return;
  }

  if (
    url.hostname === "fonts.googleapis.com" ||
    url.hostname === "fonts.gstatic.com" ||
    request.destination === "font"
  ) {
    event.respondWith(staleWhileRevalidate(request, FILES, 60));
    return;
  }
  // Everything else (the API, video embeds) goes straight to the network.
});
