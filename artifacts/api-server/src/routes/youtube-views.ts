import { Router, type IRouter } from "express";
import { db, episodesTable } from "@workspace/db";
import { logger } from "../lib/logger";

// Live YouTube view counts, using the episode's YouTube link, or a server that is itself a YouTube video.
// The video id is read from whatever was pasted in the admin (embed code or any YouTube link).
// Counts are remembered per video for one minute, and the episode list is read on every request,
// so a newly added episode is looked up straight away instead of waiting for an old answer to expire.
// One YouTube Data API call covers up to 50 videos and costs 1 of the 10,000 daily quota units.
const router: IRouter = Router();

const TTL_MS = 60 * 1000;
// video id -> the last answer from YouTube (views is null if YouTube has not given a number)
const cache = new Map<string, { at: number; views: number | null }>();
let inflight: Promise<void> | null = null;
let lastAnswer: { views: Record<string, number>; updatedAt: string | null } = { views: {}, updatedAt: null };

export function extractYouTubeId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m =
    raw.match(/youtube(?:-nocookie)?\.com\/(?:embed|shorts|live|v)\/([\w-]{11})/i) ||
    raw.match(/youtube(?:-nocookie)?\.com\/watch\?[^"'\s>]*?v=([\w-]{11})/i) ||
    raw.match(/youtu\.be\/([\w-]{11})/i);
  return m ? m[1] : null;
}

const isDue = (videoId: string) => {
  const hit = cache.get(videoId);
  return !hit || Date.now() - hit.at >= TTL_MS;
};

async function refresh(ids: string[], key: string): Promise<void> {
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const fresh = new Map<string, number>();
    try {
      const url = `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${chunk.join(",")}&key=${encodeURIComponent(key)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`YouTube API ${res.status}`);
      const json = (await res.json()) as { items?: { id: string; statistics?: { viewCount?: string } }[] };
      for (const item of json.items ?? []) {
        const views = Number(item.statistics?.viewCount);
        if (Number.isFinite(views)) fresh.set(item.id, views);
      }
    } catch (err) {
      // Keep the last good numbers; the next try is after TTL_MS, so the quota is not burnt.
      logger.warn({ err }, "YouTube view count refresh failed");
    }
    const at = Date.now();
    for (const id of chunk) cache.set(id, { at, views: fresh.get(id) ?? cache.get(id)?.views ?? null });
  }
}

async function load(): Promise<Record<string, number>> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return {};
  const rows = await db
    .select({ id: episodesTable.id, y: episodesTable.youtubeUrl, p: episodesTable.primaryServerUrl, b: episodesTable.backupServerUrl })
    .from(episodesTable);
  const videoOf = new Map<number, string>();
  for (const r of rows) {
    const vid = extractYouTubeId(r.y) || extractYouTubeId(r.p) || extractYouTubeId(r.b);
    if (vid) videoOf.set(r.id, vid);
  }

  // Only one YouTube refresh at a time; visitors arriving together share it.
  while (inflight) await inflight;
  const due = [...new Set(videoOf.values())].filter(isDue);
  if (due.length) {
    inflight = refresh(due, key).finally(() => {
      inflight = null;
    });
    await inflight;
  }

  const out: Record<string, number> = {};
  for (const [episodeId, videoId] of videoOf) {
    const views = cache.get(videoId)?.views;
    if (views != null) out[String(episodeId)] = views;
  }
  return out;
}

router.get("/episodes/youtube-views", async (_req, res) => {
  // The browser must ask again every time, or it keeps showing an old number.
  res.set("Cache-Control", "no-store");
  try {
    lastAnswer = { views: await load(), updatedAt: new Date().toISOString() };
    return res.json(lastAnswer);
  } catch (err) {
    logger.warn({ err }, "YouTube view counts unavailable");
    return res.json({ ...lastAnswer, stale: true });
  }
});

export default router;
