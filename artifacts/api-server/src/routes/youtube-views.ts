import { Router, type IRouter } from "express";
import { db, episodesTable } from "@workspace/db";

// Live YouTube view counts for episodes whose primary or backup server is a YouTube video.
// The video id is read from whatever was pasted in the admin (embed code or any YouTube link).
// One YouTube Data API call covers up to 50 videos, and the answer is cached for 10 minutes,
// so the daily quota is never a worry.
const router: IRouter = Router();

const TTL_MS = 10 * 60 * 1000;
let cache: { at: number; data: Record<string, number> } | null = null;
let inflight: Promise<Record<string, number>> | null = null;

export function extractYouTubeId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m =
    raw.match(/youtube(?:-nocookie)?\.com\/(?:embed|shorts|live|v)\/([\w-]{11})/i) ||
    raw.match(/youtube(?:-nocookie)?\.com\/watch\?[^"'\s>]*?v=([\w-]{11})/i) ||
    raw.match(/youtu\.be\/([\w-]{11})/i);
  return m ? m[1] : null;
}

async function load(): Promise<Record<string, number>> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return {};
  const rows = await db
    .select({ id: episodesTable.id, p: episodesTable.primaryServerUrl, b: episodesTable.backupServerUrl })
    .from(episodesTable);
  const byVideo = new Map<string, number[]>();
  for (const r of rows) {
    const vid = extractYouTubeId(r.p) || extractYouTubeId(r.b);
    if (!vid) continue;
    byVideo.set(vid, [...(byVideo.get(vid) ?? []), r.id]);
  }
  const ids = [...byVideo.keys()];
  const out: Record<string, number> = {};
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const url = `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${chunk.join(",")}&key=${encodeURIComponent(key)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`YouTube API ${res.status}`);
    const json = (await res.json()) as { items?: { id: string; statistics?: { viewCount?: string } }[] };
    for (const item of json.items ?? []) {
      const views = Number(item.statistics?.viewCount);
      if (!Number.isFinite(views)) continue;
      for (const epId of byVideo.get(item.id) ?? []) out[String(epId)] = views;
    }
  }
  return out;
}

router.get("/episodes/youtube-views", async (_req, res) => {
  try {
    if (cache && Date.now() - cache.at < TTL_MS) {
      res.set("Cache-Control", "public, max-age=300");
      return res.json({ views: cache.data, updatedAt: new Date(cache.at).toISOString() });
    }
    inflight ??= load().finally(() => {
      inflight = null;
    });
    const data = await inflight;
    cache = { at: Date.now(), data };
    res.set("Cache-Control", "public, max-age=300");
    return res.json({ views: data, updatedAt: new Date(cache.at).toISOString() });
  } catch {
    // Keep the last good numbers if YouTube is briefly unavailable.
    if (cache) return res.json({ views: cache.data, updatedAt: new Date(cache.at).toISOString(), stale: true });
    return res.json({ views: {}, updatedAt: null });
  }
});

export default router;
