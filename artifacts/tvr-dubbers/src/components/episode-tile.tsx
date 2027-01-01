import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { Play } from "lucide-react";
import { format, differenceInSeconds } from "date-fns";
import { useYouTubeViews } from "@/lib/youtube-views";
import { useT } from "@/lib/i18n";
import { episodePath } from "@/lib/episode-meta";

// Image that loads when it comes near the screen, or straight away when `eager`.
export function LazyImage({ src, alt, className, eager = false }: { src: string; alt: string; className?: string; eager?: boolean }) {
  const [isLoaded, setIsLoaded] = useState(eager);
  const imgRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (eager) setIsLoaded(true);
  }, [eager]);

  useEffect(() => {
    if (isLoaded) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setIsLoaded(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    if (imgRef.current) observer.observe(imgRef.current);
    return () => observer.disconnect();
  }, [isLoaded]);

  return (
    <div ref={imgRef} className={`overflow-hidden bg-black/40 ${className || "relative"}`}>
      {isLoaded && src ? (
        <img src={src} alt={alt} draggable={false} className="w-full h-full object-cover" loading={eager ? "eager" : "lazy"} decoding="async" />
      ) : (
        <div className="absolute inset-0 bg-white/5 animate-pulse" />
      )}
    </div>
  );
}

export type TileEpisode = {
  id: number;
  episodeNumber: number | string;
  season?: number | null;
  title: string;
  genre?: string | null;
  thumbnailUrl?: string | null;
  createdAt: string | Date;
  viewCount: number;
};

type SpotlightHandler = (e: ReactMouseEvent<HTMLElement>) => void;

// A card is a real link to the episode's page, so Google can follow it. A plain
// tap still opens the pop-up right here, without loading a page.
function episodeLink(ep: TileEpisode, onSelect: (id: number) => void) {
  return {
    href: import.meta.env.BASE_URL.replace(/\/$/, "") + episodePath(ep.id, ep),
    // the browser's own link dragging would take over a swipe or mouse drag
    draggable: false,
    onClick: (e: ReactMouseEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // a new tab or window was asked for
      e.preventDefault();
      onSelect(ep.id);
    },
    // Enter follows a link by itself; Space does not
    onKeyDown: (e: ReactKeyboardEvent) => {
      if (e.key !== " ") return;
      e.preventDefault();
      onSelect(ep.id);
    },
  };
}

/** Full episode card (thumbnail, badges, title, date, views). Same look in the grid and in the rows. */
export function EpisodeTile({
  ep,
  lastWatchedId,
  onSelect,
  onSpotlightMove,
  focusable = true,
  eager = false,
  wide = false,
}: {
  ep: TileEpisode;
  lastWatchedId: string | null;
  onSelect: (id: number) => void;
  onSpotlightMove: SpotlightHandler;
  focusable?: boolean;
  eager?: boolean;
  /** 4:3 thumbnail, used inside the side-scroll rows so titles get more room */
  wide?: boolean;
}) {
  const t = useT();
  const { viewsFor } = useYouTubeViews();
  const isNew = differenceInSeconds(new Date(), new Date(ep.createdAt)) < 48 * 3600;
  const isLastWatched = lastWatchedId === ep.id.toString();

  return (
    <a
      {...episodeLink(ep, onSelect)}
      tabIndex={focusable ? 0 : -1}
      aria-label={`Play episode ${ep.episodeNumber}: ${ep.title}`}
      onMouseMove={onSpotlightMove}
      className="group focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 liquid-tile rounded-3xl overflow-hidden cursor-pointer relative flex flex-col spotlight h-full p-2.5"
    >
      <div className={`liquid-thumb relative overflow-hidden rounded-2xl ${wide ? "aspect-[4/3]" : "aspect-video"}`}>
        <LazyImage src={ep.thumbnailUrl || ""} alt={ep.title} eager={eager} className="absolute inset-0" />

        <div className="absolute inset-0 bg-black/20 group-hover:bg-transparent transition-colors"></div>

        <div className="absolute top-3 left-3 flex flex-col gap-2">
          {isNew && (
            <span className="bg-red-600 text-white text-[10px] font-bold px-2 py-1 rounded shadow-lg uppercase tracking-wider animate-pulse">
              {t("eps.new")}
            </span>
          )}
          {ep.genre && (
            <span className="bg-black/60 backdrop-blur text-white text-[10px] font-medium px-2 py-1 rounded border border-white/10 uppercase tracking-wider">
              {ep.genre}
            </span>
          )}
        </div>

        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
          <div className="w-12 h-12 rounded-full bg-cyan-500/90 shadow-[0_0_20px_rgba(8,145,178,0.8)] flex items-center justify-center transform scale-50 group-hover:scale-100 transition-transform duration-300">
            <Play className="h-5 w-5 text-white fill-current ml-1" />
          </div>
        </div>
      </div>

      <div className="px-2 pt-3.5 pb-2 flex-1 flex flex-col">
        <div className="flex justify-between items-start mb-2">
          <span className="text-sm font-display font-bold text-cyan-400">
            {t("eps.episode")} {ep.episodeNumber}
          </span>
          {isLastWatched && (
            <span className="text-[10px] bg-green-500/20 text-green-400 px-2 py-0.5 rounded uppercase tracking-widest font-semibold border border-green-500/20">
              {t("eps.resume")}
            </span>
          )}
        </div>
        <h4 className="font-title font-bold tracking-normal text-foreground text-xl leading-tight line-clamp-2 min-h-[2.5em] group-hover:text-cyan-300 transition-colors">
          {ep.title}
        </h4>

        <div className="mt-auto pt-4 flex items-center justify-between text-xs text-muted-foreground font-medium">
          <span>{format(new Date(ep.createdAt), "MMM d, yyyy")}</span>
          <span>
            {viewsFor(ep.id, ep.viewCount).toLocaleString()} {t("eps.views")}
          </span>
        </div>
      </div>
    </a>
  );
}

/** Special-episode card: thumbnail with the title laid over it. */
export function SpecialTile({
  ep,
  onSelect,
  onSpotlightMove,
  focusable = true,
  eager = false,
  wide = false,
}: {
  ep: TileEpisode;
  onSelect: (id: number) => void;
  onSpotlightMove: SpotlightHandler;
  focusable?: boolean;
  eager?: boolean;
  /** 4:3 thumbnail, used inside the side-scroll rows so titles get more room */
  wide?: boolean;
}) {
  const t = useT();
  return (
    <a
      className="group block relative focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 liquid-tile liquid-wide rounded-2xl overflow-hidden cursor-pointer spotlight p-1.5"
      {...episodeLink(ep, onSelect)}
      tabIndex={focusable ? 0 : -1}
      aria-label={`Play episode ${ep.episodeNumber}: ${ep.title}`}
      onMouseMove={onSpotlightMove}
    >
      <div className={`liquid-thumb relative rounded-xl overflow-hidden ${wide ? "aspect-[4/3]" : "aspect-video"}`}>
        <LazyImage src={ep.thumbnailUrl || ""} alt={ep.title} eager={eager} className="absolute inset-0" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent opacity-80 group-hover:opacity-100 transition-opacity"></div>
        <div className="absolute bottom-0 left-0 p-3 w-full">
          <p className="text-xs font-bold text-cyan-400 mb-1">
            {t("eps.ep")} {ep.episodeNumber}
          </p>
          <p className="text-base font-title font-bold tracking-wide text-white line-clamp-1 group-hover:text-cyan-100 transition-colors">
            {ep.title}
          </p>
        </div>
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
          <div className="w-10 h-10 rounded-full liquid-pill liquid-pill-active liquid-static flex items-center justify-center">
            <Play className="h-4 w-4 text-white fill-current ml-0.5" />
          </div>
        </div>
      </div>
    </a>
  );
}
