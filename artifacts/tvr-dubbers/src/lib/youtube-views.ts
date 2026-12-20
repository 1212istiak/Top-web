import { useQuery } from "@tanstack/react-query";

const API_BASE: string = import.meta.env.VITE_API_URL || "";

type Payload = { views: Record<string, number>; updatedAt: string | null };

/** Live YouTube view counts keyed by episode id. Empty until loaded (or if the backend has no key). */
export function useYouTubeViews() {
  const q = useQuery({
    queryKey: ["youtube-views"],
    queryFn: async (): Promise<Payload> => {
      const res = await fetch(`${API_BASE}/api/episodes/youtube-views`);
      if (!res.ok) throw new Error("views");
      return res.json();
    },
    staleTime: 5 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
    retry: 1,
  });
  const views = q.data?.views ?? {};
  /** YouTube's number when we have it, otherwise the site's own count. */
  const viewsFor = (id: number, fallback: number) => views[String(id)] ?? fallback;
  return { views, viewsFor };
}
