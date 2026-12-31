import { useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent } from "react";
import { useGetSettings, useGetTrailer, useListEpisodes } from "@workspace/api-client-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { VideoModal } from "@/components/video-modal";
import { SpecialPlaylist } from "@/components/special-playlist";
import { TrailerModal } from "@/components/trailer-modal";
import { Button } from "@/components/ui/button";
import { Play, Calendar, FolderOpen } from "lucide-react";
import { differenceInSeconds } from "date-fns";
import { SparkleBackground } from "@/components/sparkle-background";
import { Reveal } from "@/components/reveal";
import { Faq } from "@/components/faq";
import { TaglineReveal } from "@/components/tagline-reveal";
import { AnimatedText } from "@/components/animated-text";
import { InertiaLayer } from "@/components/inertia-layer";
import { SideCarousel } from "@/components/side-carousel";
import { EpisodeTile, SpecialTile, type TileEpisode } from "@/components/episode-tile";
import { useT } from "@/lib/i18n";
import { useEpisodeRoute } from "@/hooks/use-episode-route";
import { BorderBeam } from "border-beam";
import { MetalPill } from "@/components/fx/metal-ring";
import { useHtmlTheme } from "@/hooks/use-html-theme";

// The "Sort by Genre" switch: sits beside the genre pills, and moves to the top
// right of the All Episodes row once the page is sorted by genre.
function SortByGenreToggle({ on, onToggle, label }: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium liquid-pill ${
        on ? "liquid-pill-active" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      <span
        aria-hidden="true"
        className={`relative inline-block h-4 w-7 rounded-full transition-colors ${on ? "bg-white/40" : "bg-foreground/20"}`}
      >
        <span className="liquid-knob [--knob:12px] [--pad:2px]" data-state={on ? "checked" : "unchecked"} />
      </span>
      {label}
    </button>
  );
}

export function Home() {
  const t = useT();
  const htmlTheme = useHtmlTheme();
  const { data: settings } = useGetSettings();
  const { data: trailer } = useGetTrailer();
  const { data: allEpisodes, isLoading: isEpisodesLoading, isFetchedAfterMount, isSuccess } = useListEpisodes();
  const { data: specialEpisodes } = useListEpisodes({ special: "true" });

  const [showSpecialModal, setShowSpecialModal] = useState(false);
  const [showTrailerModal, setShowTrailerModal] = useState(false);
  const [selectedGenre, setSelectedGenre] = useState<string>("All");
  const [sortByGenre, setSortByGenre] = useState(false);

  // which episode is open comes from the address, so each one has its own link
  const {
    activeId: activeEpisodeId,
    open: setActiveEpisodeId,
    close: closeEpisode,
  } = useEpisodeRoute(allEpisodes, isSuccess && isFetchedAfterMount);

  const regularEpisodes = useMemo(() => allEpisodes?.filter((ep) => !ep.isSpecial) || [], [allEpisodes]);

  const genres = ["All", ...Array.from(new Set(regularEpisodes.map((ep) => ep.genre).filter(Boolean)))];

  const filteredEpisodes =
    selectedGenre === "All" ? regularEpisodes : regularEpisodes.filter((ep) => ep.genre === selectedGenre);

  // One row per genre, the genre with the most episodes first. Every episode has
  // a single genre; episodes without one only appear in the All Episodes row.
  const genreRows = useMemo(() => {
    const groups = new Map<string, typeof regularEpisodes>();
    regularEpisodes.forEach((ep) => {
      if (!ep.genre) return;
      groups.set(ep.genre, [...(groups.get(ep.genre) ?? []), ep]);
    });
    return Array.from(groups.entries())
      .map(([genre, episodes]) => ({ genre, episodes }))
      .sort((a, b) => b.episodes.length - a.episodes.length || a.genre.localeCompare(b.genre));
  }, [regularEpisodes]);

  // Countdown logic
  const [countdown, setCountdown] = useState<{ d: number; h: number; m: number; s: number } | null>(null);

  useEffect(() => {
    if (!settings?.countdownTargetDate) return;

    const target = new Date(settings.countdownTargetDate);

    const updateCountdown = () => {
      const diff = differenceInSeconds(target, new Date());
      if (diff <= 0) {
        setCountdown(null);
        return;
      }
      setCountdown({
        d: Math.floor(diff / (3600 * 24)),
        h: Math.floor((diff % (3600 * 24)) / 3600),
        m: Math.floor((diff % 3600) / 60),
        s: diff % 60,
      });
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [settings?.countdownTargetDate]);

  // Shortcuts from the installed app (#episodes, #special) once the content exists
  useEffect(() => {
    if (!window.location.hash || isEpisodesLoading) return;
    const el = document.querySelector(window.location.hash);
    if (el) window.setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 400);
  }, [isEpisodesLoading]);

  // Last watched
  const lastWatchedId = typeof localStorage !== "undefined" ? localStorage.getItem("tvr_last_watched") : null;

  // Pointer spotlight: track the cursor over cards so the .spotlight glow
  // follows it (consumed by the .spotlight::after gradient in index.css)
  const handleSpotlightMove = (e: ReactMouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
  };

  // Previous/next inside the list the episode belongs to (special episodes
  // navigate among themselves). The list is newest first, so "next" is the
  // entry before it and "previous" the entry after it.
  const getNeighbors = (id: number) => {
    const list = specialEpisodes?.some((e) => e.id === id) ? specialEpisodes : regularEpisodes;
    const i = list.findIndex((e) => e.id === id);
    if (i === -1) return { prev: null, next: null };
    return {
      next: i > 0 ? list[i - 1].id : null,
      prev: i < list.length - 1 ? list[i + 1].id : null,
    };
  };

  const latestEpisode = regularEpisodes[0];

  const renderEpisode = (ep: TileEpisode, state: { isCenter: boolean; eager: boolean }) => (
    <SpecialTile
      ep={ep}
      onSelect={setActiveEpisodeId}
      onSpotlightMove={handleSpotlightMove}
      focusable={state.isCenter}
      eager={state.eager}
    />
  );

  const sortToggle = (
    <SortByGenreToggle on={sortByGenre} onToggle={() => setSortByGenre((v) => !v)} label={t("eps.sortByGenre")} />
  );

  return (
    <div className="min-h-screen w-full relative selection:bg-cyan-500/30">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[10000] focus:rounded-full focus:bg-cyan-500 focus:px-5 focus:py-2 focus:text-sm focus:font-semibold focus:text-black"
      >
        Skip to content
      </a>
      <SparkleBackground />
      <Navbar onSelectEpisode={setActiveEpisodeId} />

      <InertiaLayer>
        <main id="main-content" tabIndex={-1} className="container mx-auto px-4 pb-10 focus:outline-none">
          {/* HERO SECTION */}
          <section className="py-20 md:py-32 flex flex-col items-center text-center space-y-8 animate-in fade-in duration-1000">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full liquid-pill liquid-static text-cyan-700 dark:text-cyan-300 text-sm font-medium tracking-wide">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span>
              </span>
              <AnimatedText text={t("hero.badge")} variant="right" delay={250} />
            </div>

            <h1
              className="text-5xl md:text-7xl lg:text-8xl font-display font-black color-cycle-text uppercase tracking-tighter leading-tight max-w-5xl"
              style={{ fontFamily: "'Cinzel Decorative', serif" }}
            >
              <AnimatedText text="Battle Through the Heavens" variant="down" delay={150} step={28} />
            </h1>

            <div className="flex flex-col sm:flex-row gap-4 pt-8">
              <MetalPill>
                <Button
                  size="lg"
                  className="w-full text-lg h-12 px-7 text-white rounded-full font-bold liquid-pill liquid-pill-active"
                  onClick={() => latestEpisode && setActiveEpisodeId(latestEpisode.id)}
                  disabled={!latestEpisode}
                >
                  <Play className="mr-2 h-5 w-5 fill-current" /> {t("hero.watchLatest")}
                </Button>
              </MetalPill>

              <BorderBeam size="md" theme={htmlTheme} active={!!(trailer?.primaryServerUrl || trailer?.backupServerUrl)} borderRadius={999}>
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full text-lg h-14 px-8 rounded-full font-bold liquid-pill text-foreground hover:text-foreground"
                  onClick={() => setShowTrailerModal(true)}
                  disabled={!trailer?.primaryServerUrl && !trailer?.backupServerUrl}
                >
                  <Calendar className="mr-2 h-5 w-5" /> {t("hero.upcoming")}
                </Button>
              </BorderBeam>
            </div>
          </section>

          {/* COUNTDOWN TIMER */}
          <Reveal className="mb-24" delay={100}>
            <section className="flex justify-center">
              <div className="liquid-tile liquid-lap-lg liquid-static p-6 md:p-10 rounded-3xl relative overflow-hidden group max-w-3xl w-full text-center">
                <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/10 to-purple-500/10 opacity-50"></div>

                <h3 className="text-sm font-display uppercase tracking-widest text-muted-foreground mb-6">
                  <AnimatedText text={t("count.title")} variant="down" />
                </h3>

                {countdown ? (
                  <div className="flex justify-center gap-2 md:gap-5">
                    {[
                      { label: t("count.days"), value: countdown.d },
                      { label: t("count.hours"), value: countdown.h },
                      { label: t("count.mins"), value: countdown.m },
                      { label: t("count.secs"), value: countdown.s },
                    ].map((item, i) => (
                      <div
                        key={i}
                        className="liquid-tile liquid-static rounded-2xl px-2.5 py-3 md:px-6 md:py-5 flex flex-col items-center min-w-0 flex-1 md:flex-none md:min-w-[110px]"
                      >
                        <span className="text-4xl md:text-6xl font-display font-bold text-foreground tabular-nums tracking-tighter">
                          {item.value.toString().padStart(2, "0")}
                        </span>
                        <span className="text-xs md:text-sm text-cyan-400 mt-2 uppercase tracking-widest font-medium">
                          {item.label}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-3xl font-display font-bold text-foreground uppercase tracking-wider color-cycle-text py-4">
                    {t("count.soon")}
                  </div>
                )}
              </div>
            </section>
          </Reveal>

          {/* SPECIAL COLLECTION FOLDER */}
          {specialEpisodes && specialEpisodes.length > 0 && (
            <Reveal className="mb-24" delay={100} id="special">
              <section>
                <div className="flex items-end justify-between mb-8">
                  <div>
                    <h3 className="text-2xl md:text-3xl font-display font-bold text-foreground flex items-center gap-3">
                      <FolderOpen className="text-cyan-400 h-8 w-8" />
                      <AnimatedText text={settings?.specialFolderLabel || t("special.fallback")} variant="right" />
                    </h3>
                    <p className="text-muted-foreground mt-2 tracking-wide">{t("special.sub")}</p>
                  </div>
                  <Button variant="ghost" onClick={() => setShowSpecialModal(true)} className="hidden sm:flex hover:bg-white/10">
                    {t("special.viewAll")}
                  </Button>
                </div>

                {/* 16:9 Special Banner Tile */}
                {settings?.specialFolderThumbnail && (
                  <div
                    className="mb-10 liquid-tile liquid-lap-lg rounded-3xl overflow-hidden relative group cursor-pointer spotlight p-2.5 md:p-3"
                    onClick={() => setShowSpecialModal(true)}
                    role="button"
                    tabIndex={0}
                    aria-label={settings?.specialFolderLabel || "Open special collection"}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setShowSpecialModal(true);
                      }
                    }}
                    onMouseMove={handleSpotlightMove}
                  >
                    <div className="liquid-thumb relative overflow-hidden rounded-2xl" style={{ aspectRatio: "16/9" }}>
                      <img
                        src={settings.specialFolderThumbnail}
                        alt={settings?.specialFolderLabel || "Special Episode"}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                      <div className="absolute bottom-0 left-0 p-5 w-full">
                        <p className="text-xs font-bold text-cyan-400 uppercase tracking-widest mb-1">{t("special.badge")}</p>
                        <p className="text-lg md:text-2xl font-display font-bold text-white line-clamp-1">
                          {settings?.specialFolderLabel || t("special.fallback")}
                        </p>
                      </div>
                      <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <div className="w-14 h-14 rounded-full liquid-pill liquid-pill-active liquid-static flex items-center justify-center">
                          <Play className="h-6 w-6 text-white fill-current ml-1" />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <SideCarousel
                  items={specialEpisodes as TileEpisode[]}
                  getKey={(ep) => ep.id}
                  ariaLabel={settings?.specialFolderLabel || t("special.fallback")}
                  renderItem={(ep, state) => (
                    <SpecialTile
                      ep={ep}
                      onSelect={setActiveEpisodeId}
                      onSpotlightMove={handleSpotlightMove}
                      focusable={state.isCenter}
                      eager={state.eager}
                    />
                  )}
                />
              </section>
            </Reveal>
          )}

          {/* ALL EPISODES */}
          <Reveal id="episodes" delay={100}>
            <section>
              {/* One row per genre, biggest genre first. All Episodes always comes last. */}
              {sortByGenre &&
                !isEpisodesLoading &&
                genreRows.map(({ genre, episodes }) => (
                  <div key={genre} className="mb-14">
                    <h3 className="mb-5 text-xl md:text-2xl font-display font-bold text-foreground">{genre}</h3>
                    <SideCarousel
                      items={episodes as TileEpisode[]}
                      getKey={(ep) => ep.id}
                      ariaLabel={genre}
                      renderItem={renderEpisode}
                    />
                  </div>
                ))}

              <div
                className={`flex justify-between gap-4 mb-8 ${
                  sortByGenre ? "flex-row items-center" : "flex-col md:flex-row md:items-end"
                }`}
              >
                <h3 className="text-2xl md:text-3xl font-display font-bold text-foreground border-l-4 border-cyan-500 pl-4">
                  <AnimatedText text={t("eps.title")} variant="right" />
                </h3>

                <div className="flex flex-wrap items-center gap-2">
                  {!sortByGenre &&
                    genres.map((g) => (
                      <button
                        key={g || "unknown"}
                        onClick={() => setSelectedGenre(g || "All")}
                        className={`px-4 py-1.5 rounded-full text-sm font-medium liquid-pill ${
                          selectedGenre === g ? "liquid-pill-active" : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {g === "All" ? t("eps.all") : g}
                      </button>
                    ))}
                  {sortToggle}
                </div>
              </div>

              {isEpisodesLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                    <div key={i} className="aspect-video rounded-3xl liquid-tile liquid-static animate-pulse"></div>
                  ))}
                </div>
              ) : (sortByGenre ? regularEpisodes : filteredEpisodes).length === 0 ? (
                <div className="py-20 text-center text-muted-foreground liquid-tile liquid-static rounded-3xl">
                  {t("eps.none")}
                </div>
              ) : sortByGenre ? (
                <SideCarousel
                  items={regularEpisodes as TileEpisode[]}
                  getKey={(ep) => ep.id}
                  ariaLabel={t("eps.title")}
                  renderItem={renderEpisode}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {filteredEpisodes.map((ep) => (
                    <div key={ep.id} className="h-full">
                      <EpisodeTile
                        ep={ep as TileEpisode}
                        lastWatchedId={lastWatchedId}
                        onSelect={setActiveEpisodeId}
                        onSpotlightMove={handleSpotlightMove}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          </Reveal>

          <TaglineReveal />

          <Faq />
        </main>

        <Footer />
      </InertiaLayer>

      <VideoModal
        episodeId={activeEpisodeId}
        onClose={closeEpisode}
        onNavigate={setActiveEpisodeId}
        getNeighbors={getNeighbors}
      />

      <TrailerModal
        open={showTrailerModal}
        onClose={() => setShowTrailerModal(false)}
        title={trailer?.title}
        genre={trailer?.genre}
        thumbnailUrl={trailer?.thumbnailUrl}
        primaryServerUrl={trailer?.primaryServerUrl}
        backupServerUrl={trailer?.backupServerUrl}
      />

      {/* SPECIAL EPISODES PLAYLIST POP-UP */}
      <SpecialPlaylist
        open={showSpecialModal}
        onClose={() => setShowSpecialModal(false)}
        episodes={specialEpisodes ?? []}
        onSelect={(id) => {
          setShowSpecialModal(false);
          setActiveEpisodeId(id);
        }}
      />
    </div>
  );
}
