import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { episodeMeta, episodePath, type EpisodeInfo } from "@/lib/episode-meta";

/** Sends the episode's own link: the installed app has no address bar to copy from. */
export function ShareEpisode({ episode }: { episode: EpisodeInfo }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = window.location.origin + episodePath(episode.id, episode);
    try {
      if (navigator.share) return await navigator.share({ title: episodeMeta(episode).title, url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the share sheet was closed, or copying isn't allowed here */
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-xs font-medium text-foreground/80 hover:text-foreground"
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
      {copied ? "Link copied" : "Share"}
    </button>
  );
}
