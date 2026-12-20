import { useEffect, useRef, useState, type ComponentType } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { format } from "date-fns";
import {
  Bot,
  CheckSquare,
  Clapperboard,
  Lightbulb,
  Rocket,
  TrendingUp,
  Type,
  Eye,
  Film,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Mic2,
  MoreHorizontal,
  Plus,
  Settings,
  Share2,
  Star,
  X,
} from "lucide-react";
import { useListAllComments, useListEpisodes, useListVoiceArtists } from "@workspace/api-client-react";
import { Orb, Waveform } from "@/components/jerin/parts";
import { useYouTubeViews } from "@/lib/youtube-views";
import { useSpeakingOwner } from "@/components/jerin/voice";

export type AdminTabId =
  | "overview"
  | "rocky"
  | "episodes"
  | "trailer"
  | "settings"
  | "social"
  | "voice"
  | "comments"
  | "password";

type Item = { id: AdminTabId; label: string; icon: ComponentType<{ className?: string }> };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Studio",
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard },
      { id: "rocky", label: "Jerin", icon: Bot },
      { id: "episodes", label: "Episodes", icon: Film },
      { id: "trailer", label: "Trailer", icon: Clapperboard },
    ],
  },
  {
    title: "Site",
    items: [
      { id: "settings", label: "Site Settings", icon: Settings },
      { id: "social", label: "Social Links", icon: Share2 },
      { id: "voice", label: "Voice Artists", icon: Mic2 },
      { id: "comments", label: "Comments", icon: MessageSquare },
    ],
  },
  { title: "Account", items: [{ id: "password", label: "Password", icon: KeyRound }] },
];
// Jerin's working tools. They live inside the Jerin page; these are direct shortcuts to each one.
export const TOOLS: { id: string; label: string; icon: ComponentType<{ className?: string }> }[] = [
  { id: "checker", label: "Yes/No & Thumbnail Rater", icon: CheckSquare },
  { id: "titles", label: "Title & Caption Generator", icon: Type },
  { id: "scene", label: "Scene Suggester", icon: Lightbulb },
  { id: "growth", label: "Growth Insights", icon: TrendingUp },
  { id: "publish", label: "Publish", icon: Rocket },
];
const ALL = GROUPS.flatMap((g) => g.items);
const PHONE_BAR: AdminTabId[] = ["overview", "episodes", "rocky", "comments"];

// Desktop: a sidebar. Phone: a bottom tab bar with Jerin in the middle.
export function AdminNav({
  active,
  onSelect,
  onLogout,
  onMore,
  onTool,
  toolActive,
}: {
  active: AdminTabId;
  onSelect: (id: AdminTabId) => void;
  onLogout: () => void;
  onMore: () => void;
  onTool: (id: string) => void;
  toolActive?: string;
}) {
  const moreActive = !PHONE_BAR.includes(active);
  return (
    <>
      <aside className="hidden md:block w-60 shrink-0">
        <nav className="sticky top-24 rounded-xl border border-border bg-card/70 backdrop-blur p-3 space-y-5" aria-label="Admin sections">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">{g.title}</div>
              <div className="space-y-0.5">
                {g.items.map((it) => {
                  const on = active === it.id;
                  const Icon = it.icon;
                  return (
                    <button
                      key={it.id}
                      onClick={() => onSelect(it.id)}
                      aria-current={on ? "page" : undefined}
                      className={`relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                        on ? "text-cyan-300" : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                      }`}
                    >
                      {on && (
                        <motion.span
                          layoutId="admin-nav-active"
                          className="absolute inset-0 rounded-lg bg-cyan-500/10 ring-1 ring-cyan-400/25"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        />
                      )}
                      {on && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-cyan-400" />}
                      <Icon className="relative h-4 w-4" />
                      <span className="relative font-medium">{it.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div>
            <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">Jerin tools</div>
            <div className="space-y-0.5">
              {TOOLS.map((tl) => {
                const Icon = tl.icon;
                const on = active === "rocky" && toolActive === tl.id;
                return (
                  <button
                    key={tl.id}
                    onClick={() => onTool(tl.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors ${on ? "bg-cyan-500/10 text-cyan-300" : "text-muted-foreground hover:text-foreground hover:bg-white/5"}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="font-medium leading-tight">{tl.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <button
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-red-400/90 hover:bg-red-500/10"
          >
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </nav>
      </aside>

      <nav
        className="md:hidden fixed inset-x-0 bottom-0 z-50 border-t border-border bg-card/90 backdrop-blur-xl"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        aria-label="Admin sections"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-end px-2 pt-1.5 pb-1.5">
          {PHONE_BAR.map((id) => {
            const it = ALL.find((x) => x.id === id)!;
            const on = active === id;
            const Icon = it.icon;
            if (id === "rocky") {
              return (
                <button key={id} onClick={() => onSelect(id)} className="flex flex-col items-center gap-0.5 pb-0.5" aria-label="Jerin" aria-current={on ? "page" : undefined}>
                  <div className="-mt-7 rounded-full bg-card p-1.5 shadow-[0_0_0_1px_rgba(34,211,238,0.25)]">
                    <Orb state={on ? "speaking" : "idle"} size={40} />
                  </div>
                  <span className={`text-[10px] font-medium ${on ? "text-cyan-300" : "text-muted-foreground"}`}>Jerin</span>
                </button>
              );
            }
            return (
              <button
                key={id}
                onClick={() => onSelect(id)}
                aria-current={on ? "page" : undefined}
                className={`flex flex-col items-center gap-0.5 py-1.5 ${on ? "text-cyan-300" : "text-muted-foreground"}`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] font-medium">{it.label}</span>
              </button>
            );
          })}
          <button
            onClick={onMore}
            className={`flex flex-col items-center gap-0.5 py-1.5 ${moreActive ? "text-cyan-300" : "text-muted-foreground"}`}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span className="text-[10px] font-medium">More</span>
          </button>
        </div>
      </nav>
    </>
  );
}

export function MoreSheet({
  onClose,
  onSelect,
  onLogout,
  onTool,
}: {
  onClose: () => void;
  onSelect: (id: AdminTabId) => void;
  onLogout: () => void;
  onTool: (id: string) => void;
}) {
  const rest = ALL.filter((i) => !PHONE_BAR.includes(i.id));
  return (
    <motion.div className="md:hidden fixed inset-0 z-[60]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <motion.div
        className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-border bg-card p-5"
        style={{ paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        exit={{ y: "100%" }}
        transition={{ type: "spring", stiffness: 380, damping: 36 }}
      >
        <div className="mb-4 flex items-center justify-between">
          <span className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">More</span>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">Jerin tools</div>
        <div className="mb-5 grid grid-cols-2 gap-3">
          {TOOLS.map((tl) => {
            const Icon = tl.icon;
            return (
              <button
                key={tl.id}
                onClick={() => onTool(tl.id)}
                className="flex items-center gap-3 rounded-2xl border border-cyan-400/20 bg-cyan-500/5 px-3 py-3 text-left text-xs font-medium active:scale-95 transition"
              >
                <Icon className="h-5 w-5 shrink-0 text-cyan-300" />
                {tl.label}
              </button>
            );
          })}
        </div>
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/70">Site</div>
        <div className="grid grid-cols-3 gap-3">
          {rest.map((it) => {
            const Icon = it.icon;
            return (
              <button
                key={it.id}
                onClick={() => onSelect(it.id)}
                className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-background/50 px-2 py-4 text-xs font-medium active:scale-95 transition"
              >
                <Icon className="h-6 w-6 text-cyan-300" />
                {it.label}
              </button>
            );
          })}
          <button
            onClick={onLogout}
            className="flex flex-col items-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/5 px-2 py-4 text-xs font-medium text-red-400 active:scale-95 transition"
          >
            <LogOut className="h-6 w-6" />
            Logout
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// Desktop only: a floating Jerin that opens the chat from any tab and shows when she is speaking.
export function FloatingJerin({ onOpen }: { onOpen: () => void }) {
  const speaking = !!useSpeakingOwner();
  return (
    <button
      onClick={onOpen}
      aria-label="Open Jerin"
      className="hidden md:flex fixed bottom-6 right-6 z-50 items-center gap-3 rounded-full border border-cyan-400/25 bg-card/90 py-2 pl-2 pr-5 shadow-[0_10px_40px_-10px_rgba(34,211,238,0.5)] backdrop-blur transition hover:border-cyan-400/50"
    >
      <Orb state={speaking ? "speaking" : "idle"} size={38} />
      {speaking ? <Waveform active bars={10} height={18} /> : <span className="text-sm font-medium text-muted-foreground">Ask Jerin</span>}
    </button>
  );
}

function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const base = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 800);
      const e = 1 - Math.pow(1 - k, 3);
      setN(Math.round(base + (value - base) * e));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{n.toLocaleString()}</>;
}

function StatCard({ label, value, icon: Icon, hint }: { label: string; value: number; icon: ComponentType<{ className?: string }>; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-black/20 p-4">
      <div className="flex items-center justify-between text-muted-foreground">
        <span className="text-xs font-medium uppercase tracking-wider">{label}</span>
        <Icon className="h-4 w-4 text-cyan-400" />
      </div>
      <div className="mt-2 text-3xl font-display font-bold tabular-nums text-foreground">
        <CountUp value={value} />
      </div>
      {hint && <div className="mt-1 truncate text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function OverviewTab({ onGo }: { onGo: (id: AdminTabId) => void }) {
  const { data: episodes } = useListEpisodes();
  const { data: comments } = useListAllComments();
  const { data: artists } = useListVoiceArtists();

  const { viewsFor, views: ytViews } = useYouTubeViews();
  const eps = (episodes ?? []).map((e) => ({ ...e, viewCount: viewsFor(e.id, e.viewCount ?? 0) }));
  const totalViews = eps.reduce((sum, e) => sum + e.viewCount, 0);
  const specials = eps.filter((e) => e.isSpecial).length;
  const top = [...eps].sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0)).slice(0, 5);
  const topMax = Math.max(1, top[0]?.viewCount ?? 1);
  const recent = [...(comments ?? [])].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 4);
  const latest = [...eps].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))[0];

  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h2 className="text-2xl font-display font-bold text-cyan-400">Overview</h2>
        <p className="mt-1 text-sm text-muted-foreground">How the site is doing right now.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Episodes" value={eps.length} icon={Film} hint={latest ? `Latest: ${latest.title}` : undefined} />
        <StatCard label="Total views" value={totalViews} icon={Eye} hint={Object.keys(ytViews).length ? "Live from YouTube" : undefined} />
        <StatCard label="Specials" value={specials} icon={Star} />
        <StatCard label="Comments" value={comments?.length ?? 0} icon={MessageSquare} hint={`${artists?.length ?? 0} voice artists`} />
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => onGo("episodes")} className="inline-flex items-center gap-2 rounded-full bg-cyan-500 px-4 py-2 text-sm font-semibold text-black hover:bg-cyan-400">
          <Plus className="h-4 w-4" /> New episode
        </button>
        <button onClick={() => onGo("rocky")} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-white/5">
          <Bot className="h-4 w-4 text-cyan-300" /> Ask Jerin
        </button>
        <button onClick={() => onGo("comments")} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-white/5">
          <MessageSquare className="h-4 w-4 text-cyan-300" /> Moderate comments
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-black/20 p-4">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Most watched</h3>
          {top.length === 0 ? (
            <p className="text-sm text-muted-foreground">No episodes yet.</p>
          ) : (
            <ul className="space-y-3">
              {top.map((e) => (
                <li key={e.id}>
                  <div className="mb-1 flex justify-between gap-3 text-sm">
                    <span className="truncate">{e.title}</span>
                    <span className="tabular-nums text-muted-foreground">{(e.viewCount ?? 0).toLocaleString()}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-cyan-200"
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(4, ((e.viewCount ?? 0) / topMax) * 100)}%` }}
                      transition={{ duration: 0.8, ease: "easeOut" }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-border bg-black/20 p-4">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Latest comments</h3>
          <AnimatePresence initial={false}>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">No comments yet.</p>
            ) : (
              <ul className="space-y-3">
                {recent.map((c) => (
                  <li key={c.id} className="text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="font-medium">{c.nickname || "Anonymous"}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{format(new Date(c.createdAt), "MMM d")}</span>
                    </div>
                    <p className="line-clamp-2 text-muted-foreground">{c.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </AnimatePresence>
        </section>
      </div>
    </div>
  );
}
