// The address, title and description of an episode's page. Used by the site and
// by the Cloudflare worker (worker/index.ts), so keep it free of imports.

export const SITE = {
  url: "https://tvr.dubbers.workers.dev",
  title: "TVR Dubbers – Battle Through the Heavens Bangla Dub (BTTH)",
  description:
    "Watch Battle Through the Heavens (BTTH) in Bangla dub by TVR Dubbers (The Voice of Rockstar'z). Quality dubbing, made by fans, for fans.",
};

export type EpisodeInfo = {
  id: number;
  title: string;
  episodeNumber: number | string;
  season?: number | null;
  isSpecial?: boolean | null;
};

/** The id comes first; the words after it are only there for people to read. */
export function episodePath(id: number, episode?: EpisodeInfo | null) {
  if (!episode) return `/episode/${id}`;
  return `/episode/${id}-season-${episode.season ?? 1}-episode-${episode.episodeNumber}`;
}

export function parseEpisodeId(path: string): number | null {
  const found = /^\/episode\/([1-9]\d{0,8})(?:-[a-z0-9-]*)?\/?$/.exec(path);
  return found ? Number(found[1]) : null;
}

export function episodeMeta(episode: EpisodeInfo) {
  const name = episode.title.replace(/\s+/g, " ").trim();
  // special episodes can come from other shows, so no series name for them
  if (episode.isSpecial) {
    return {
      title: `${name} | Bangla Dub | TVR Dubbers`,
      description: `Watch "${name}" in Bangla dub by TVR Dubbers (The Voice of Rockstar'z).`,
    };
  }
  const number = `Season ${episode.season ?? 1} Episode ${episode.episodeNumber}`;
  return {
    title: `BTTH ${number} Bangla Dub: ${name} | TVR Dubbers`,
    description: `Watch Battle Through the Heavens (BTTH) ${number} in Bangla dub: ${name}. By TVR Dubbers (The Voice of Rockstar'z).`,
  };
}
