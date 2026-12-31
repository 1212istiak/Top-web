import { useCallback, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { episodeMeta, episodePath, parseEpisodeId, SITE, type EpisodeInfo } from "@/lib/episode-meta";

// marks a history step that opening the pop-up added, so closing can undo it
const OPENED = { episodePopup: true };

function setHead(title: string, description: string, url: string) {
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  document.querySelector('link[rel="canonical"]')?.setAttribute("href", url);
}

/**
 * The episode pop-up follows the address bar: /episode/17-season-5-episode-22
 * opens that episode, so it can be shared, refreshed and left with "back".
 * `fresh` is true once the list has come from the server, not from the saved copy.
 */
export function useEpisodeRoute(episodes: EpisodeInfo[] | undefined, fresh: boolean) {
  const [path, navigate] = useLocation();
  const activeId = parseEpisodeId(path);
  const episode = episodes?.find((e) => e.id === activeId);
  const leaving = useRef<number | undefined>(undefined);

  const open = useCallback(
    (id: number) => {
      const target = episodePath(id, episodes?.find((e) => e.id === id));
      // one history step for the whole pop-up: going to another episode swaps it
      if (activeId === null) navigate(target, { state: OPENED });
      else navigate(target, { replace: true, state: window.history.state });
    },
    [activeId, episodes, navigate],
  );

  const close = useCallback(() => {
    if (!window.history.state?.episodePopup) return navigate("/", { replace: true });
    if (leaving.current) return; // a second tap must not go back twice
    window.history.back();
    // an embedded player can leave steps of its own in the history, and then
    // "back" moves inside the player instead of closing the pop-up
    leaving.current = window.setTimeout(() => {
      leaving.current = undefined;
      navigate("/", { replace: true });
    }, 700);
  }, [navigate]);

  useEffect(() => {
    if (activeId !== null) return;
    window.clearTimeout(leaving.current);
    leaving.current = undefined;
  }, [activeId]);

  useEffect(() => {
    if (activeId === null || !fresh) return;
    // a removed episode goes home; a short or old address gets the proper one
    if (!episode) navigate("/", { replace: true });
    else if (path !== episodePath(activeId, episode)) {
      navigate(episodePath(activeId, episode), { replace: true, state: window.history.state });
    }
  }, [activeId, episode, fresh, path, navigate]);

  useEffect(() => {
    if (!episode) return;
    const meta = episodeMeta(episode);
    setHead(meta.title, meta.description, SITE.url + episodePath(episode.id, episode));
    return () => setHead(SITE.title, SITE.description, `${SITE.url}/`);
  }, [episode]);

  return { activeId, open, close };
}
