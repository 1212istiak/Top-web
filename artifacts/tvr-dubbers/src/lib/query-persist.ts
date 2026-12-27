import type { QueryClient } from "@tanstack/react-query";

// Keeps the public data (episodes, settings, trailer) on the device so a
// returning visitor sees the site instantly, even before the network answers
// and even offline. Fresh data still loads in the background and replaces it.
const KEY = "tvr_qcache_v1";
const MAX_AGE_MS = 14 * 24 * 3600 * 1000;
// Anything private or per-visitor never goes into the saved copy.
const SKIP = /admin|comment|reaction|jerin|auth|token/i;

export function hydrateQueries(client: QueryClient): boolean {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw) as { t: number; items: [string, unknown][] };
    if (!saved?.items?.length || Date.now() - saved.t > MAX_AGE_MS) return false;
    for (const [key, data] of saved.items) {
      // Keep the real age of the saved copy, so it is not treated as freshly loaded.
      client.setQueryData(JSON.parse(key), data, { updatedAt: saved.t });
    }
    return true;
  } catch {
    return false;
  }
}

export function hasSavedQueries(): boolean {
  try {
    return !!localStorage.getItem(KEY);
  } catch {
    return false;
  }
}

export function persistQueries(client: QueryClient): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const save = () => {
    try {
      const items: [string, unknown][] = [];
      client
        .getQueryCache()
        .getAll()
        .forEach((q) => {
          if (q.state.status !== "success" || q.state.data === undefined) return;
          const key = JSON.stringify(q.queryKey);
          if (SKIP.test(key)) return;
          items.push([key, q.state.data]);
        });
      if (items.length) localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), items }));
    } catch {
      /* storage full or unavailable: the site just loads normally */
    }
  };

  const unsubscribe = client.getQueryCache().subscribe(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(save, 800);
  });

  return () => {
    if (timer) clearTimeout(timer);
    unsubscribe();
  };
}
