import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { 
  useListEpisodes, useCreateEpisode, useUpdateEpisode, useDeleteEpisode,
  useGetTrailer, useUpdateTrailer,
  useGetSettings, useUpdateSettings,
  useListVoiceArtists, useCreateVoiceArtist, useDeleteVoiceArtist,
  useListAllComments, useDeleteComment,
  useChangeAdminPassword
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  getGetTrailerQueryKey, getGetSettingsQueryKey, getListVoiceArtistsQueryKey, 
  getListEpisodesQueryKey, getListAllCommentsQueryKey 
} from "@workspace/api-client-react";

import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useYouTubeViews } from "@/lib/youtube-views";
import { AdminNav, FloatingJerin, MoreSheet, OverviewTab, type AdminTabId } from "@/components/admin-shell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Trash2, Edit, Plus, LogOut, ChevronLeft } from "lucide-react";
import { SparkleBackground } from "@/components/sparkle-background";
import { AnimatePresence } from "framer-motion";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RockyTab } from "@/components/rocky-tab";

export function AdminPage() {
  const { isAuthenticated, setToken } = useAuth();
  const [, setLocation] = useLocation();
  const [tab, setTab] = useState<AdminTabId>(() => {
    try {
      return (sessionStorage.getItem("tvr_admin_tab") as AdminTabId) || "overview";
    } catch {
      return "overview";
    }
  });
  const [moreOpen, setMoreOpen] = useState(false);
  const [jerinSection, setJerinSection] = useState("voice");
  // Jerin mounts the first time she is opened, then stays alive so a running reply isn't lost.
  const [jerinOpened, setJerinOpened] = useState(tab === "rocky");
  useEffect(() => {
    if (tab === "rocky") setJerinOpened(true);
  }, [tab]);
  const go = (id: AdminTabId) => {
    setTab(id);
    setMoreOpen(false);
    try {
      sessionStorage.setItem("tvr_admin_tab", id);
    } catch {
      /* ignore */
    }
    window.scrollTo({ top: 0 });
  };
  const openTool = (section: string) => {
    setJerinSection(section);
    go("rocky");
  };
  const logout = () => {
    setToken(null);
    setLocation("/");
  };

  useEffect(() => {
    if (!isAuthenticated) {
      setLocation("/");
    }
  }, [isAuthenticated, setLocation]);

  if (!isAuthenticated) return null;

  return (
    <div className="min-h-screen w-full">
      <SparkleBackground />
      <header className="liquid-tile liquid-static border-b border-white/10 sticky top-0 z-40">
        <div className="mx-auto max-w-[1400px] px-4 h-14 md:h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 md:gap-4">
            <Button variant="ghost" size="icon" onClick={() => setLocation("/")} aria-label="Back to site">
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <h1 className="text-base md:text-lg font-medium text-foreground tracking-tight">
              Command center
            </h1>
          </div>
          <Button variant="ghost" size="sm" className="hidden md:inline-flex text-muted-foreground hover:text-foreground" onClick={logout}>
            <LogOut className="h-4 w-4 mr-2" /> Logout
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-[1400px] px-4 py-5 md:py-8 flex gap-8 pb-28 md:pb-8">
        <AdminNav active={tab} onSelect={go} onLogout={logout} onMore={() => setMoreOpen(true)} onTool={openTool} toolActive={jerinSection} />

        <main className="flex-1 min-w-0">
          <Tabs value={tab} onValueChange={(v) => go(v as AdminTabId)}>
            <div className="liquid-tile liquid-static p-4 md:p-8 rounded-3xl">
              <TabsContent value="overview"><OverviewTab onGo={go} /></TabsContent>
              {/* Jerin stays mounted so a running reply or voice isn't lost when switching tabs */}
              {jerinOpened && (
                <TabsContent value="rocky" forceMount className="data-[state=inactive]:hidden"><RockyTab section={jerinSection} onSectionChange={setJerinSection} /></TabsContent>
              )}
              <TabsContent value="episodes"><EpisodesTab /></TabsContent>
              <TabsContent value="trailer"><TrailerTab /></TabsContent>
              <TabsContent value="settings"><SettingsTab /></TabsContent>
              <TabsContent value="social"><SocialTab /></TabsContent>
              <TabsContent value="voice"><VoiceArtistsTab /></TabsContent>
              <TabsContent value="comments"><CommentsTab /></TabsContent>
              <TabsContent value="password"><PasswordTab /></TabsContent>
            </div>
          </Tabs>
        </main>
      </div>

      <AnimatePresence>{moreOpen && <MoreSheet onClose={() => setMoreOpen(false)} onSelect={go} onLogout={logout} onTool={openTool} />}</AnimatePresence>
      {tab !== "rocky" && <FloatingJerin onOpen={() => go("rocky")} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// EPISODES TAB
// ---------------------------------------------------------------------------
function EpisodesTab() {
  const { data: episodes } = useListEpisodes();
  const { viewsFor } = useYouTubeViews();
  const deleteEpisode = useDeleteEpisode();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEpisode, setEditingEpisode] = useState<any>(null);

  const handleDelete = (id: number) => {
    if (confirm("Delete this episode? This cannot be undone.")) {
      deleteEpisode.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListEpisodesQueryKey() });
          toast({ title: "Deleted successfully" });
        }
      });
    }
  };

  const openEdit = (ep: any) => {
    setEditingEpisode(ep);
    setIsFormOpen(true);
  };

  const openNew = () => {
    setEditingEpisode(null);
    setIsFormOpen(true);
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-medium tracking-tight">Manage Episodes</h2>
        <Button onClick={openNew} className="bg-cyan-600 hover:bg-cyan-500 text-white">
          <Plus className="mr-2 h-4 w-4" /> New Episode
        </Button>
      </div>

      <div className="border border-border rounded-lg overflow-x-auto bg-white/[0.04]">
        <table className="w-full text-sm text-left">
          <thead className="text-xs font-medium bg-white/[0.06] text-muted-foreground">
            <tr>
              <th className="px-4 py-3">EP</th>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Special</th>
              <th className="px-4 py-3">Views</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {episodes?.map(ep => (
              <tr key={ep.id} className="border-b border-border hover:bg-white/5">
                <td className="px-4 py-3 font-mono">{ep.episodeNumber}</td>
                <td className="px-4 py-3 font-medium">{ep.title}</td>
                <td className="px-4 py-3">{ep.isSpecial ? "Yes" : "No"}</td>
                <td className="px-4 py-3 text-muted-foreground">{viewsFor(ep.id, ep.viewCount).toLocaleString()}</td>
                <td className="px-4 py-3 text-right space-x-2">
                  <Button variant="ghost" size="icon" onClick={() => openEdit(ep)}>
                    <Edit className="h-4 w-4 text-muted-foreground" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(ep.id)}>
                    <Trash2 className="h-4 w-4 text-red-400" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-[600px] bg-card border-border">
          <DialogHeader>
            <DialogTitle>{editingEpisode ? "Edit Episode" : "New Episode"}</DialogTitle>
          </DialogHeader>
          <EpisodeForm 
            episode={editingEpisode} 
            onSuccess={() => {
              setIsFormOpen(false);
              queryClient.invalidateQueries({ queryKey: getListEpisodesQueryKey() });
              queryClient.invalidateQueries({ queryKey: ["youtube-views"] });
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EpisodeForm({ episode, onSuccess }: { episode?: any, onSuccess: () => void }) {
  const createEp = useCreateEpisode();
  const updateEp = useUpdateEpisode();
  const { toast } = useToast();

  const [formData, setFormData] = useState({
    title: episode?.title || "",
    episodeNumber: episode?.episodeNumber?.toString() || "",
    season: episode?.season?.toString() || "1",
    genre: episode?.genre || "",
    thumbnailUrl: episode?.thumbnailUrl || "",
    primaryServerUrl: episode?.primaryServerUrl || "",
    backupServerUrl: episode?.backupServerUrl || "",
    youtubeUrl: episode?.youtubeUrl || "",
    isSpecial: episode?.isSpecial || false,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      title: formData.title,
      episodeNumber: parseInt(formData.episodeNumber),
      season: parseInt(formData.season),
      genre: formData.genre,
      thumbnailUrl: formData.thumbnailUrl,
      primaryServerUrl: formData.primaryServerUrl,
      backupServerUrl: formData.backupServerUrl,
      youtubeUrl: formData.youtubeUrl.trim(),
      isSpecial: formData.isSpecial,
    };

    if (episode) {
      updateEp.mutate({ id: episode.id, data }, {
        onSuccess: () => { toast({ title: "Saved" }); onSuccess(); }
      });
    } else {
      createEp.mutate({ data }, {
        onSuccess: () => { toast({ title: "Saved" }); onSuccess(); }
      });
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 py-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Title</label>
          <Input required value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} />
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Genre</label>
          <Select value={formData.genre} onValueChange={v => setFormData({...formData, genre: v})}>
            <SelectTrigger>
              <SelectValue placeholder="Select Genre" />
            </SelectTrigger>
            <SelectContent>
              {["Action", "Romance", "Comedy", "Tragedy", "Mystery", "Thriller", "R-rated Action"].map(g => (
                <SelectItem key={g} value={g}>{g}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Episode #</label>
          <Input type="number" required value={formData.episodeNumber} onChange={e => setFormData({...formData, episodeNumber: e.target.value})} />
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Season</label>
          <Input type="number" required value={formData.season} onChange={e => setFormData({...formData, season: e.target.value})} />
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-xs text-muted-foreground">Thumbnail URL</label>
        <Input value={formData.thumbnailUrl} onChange={e => setFormData({...formData, thumbnailUrl: e.target.value})} />
      </div>

      <div className="space-y-2">
        <label className="text-xs text-muted-foreground">Primary Server URL (Dailymotion)</label>
        <Input value={formData.primaryServerUrl} onChange={e => setFormData({...formData, primaryServerUrl: e.target.value})} />
      </div>

      <div className="space-y-2">
        <label className="text-xs text-muted-foreground">Backup Server URL (Rumble)</label>
        <Input value={formData.backupServerUrl} onChange={e => setFormData({...formData, backupServerUrl: e.target.value})} />
      </div>

      <div className="space-y-2">
        <label className="text-xs text-muted-foreground">YouTube link (for the view count)</label>
        <Input value={formData.youtubeUrl} placeholder="https://youtu.be/..." onChange={e => setFormData({...formData, youtubeUrl: e.target.value})} />
        <p className="text-xs text-muted-foreground">Paste this episode's YouTube video link so the tile shows its YouTube views.</p>
      </div>

      <div className="flex items-center space-x-2 pt-2">
        <Switch 
          checked={formData.isSpecial} 
          onCheckedChange={v => setFormData({...formData, isSpecial: v})} 
        />
        <label className="text-sm font-medium">Mark as Special Episode</label>
      </div>

      <Button type="submit" className="w-full mt-4" disabled={createEp.isPending || updateEp.isPending}>
        {createEp.isPending || updateEp.isPending ? "Saving..." : "Save Episode"}
      </Button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// TRAILER TAB
// ---------------------------------------------------------------------------
function TrailerTab() {
  const { data: trailer } = useGetTrailer();
  const updateTrailer = useUpdateTrailer();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState({
    title: "", genre: "", thumbnailUrl: "", primaryServerUrl: "", backupServerUrl: ""
  });

  useEffect(() => {
    if (trailer) {
      setFormData({
        title: trailer.title || "",
        genre: trailer.genre || "",
        thumbnailUrl: trailer.thumbnailUrl || "",
        primaryServerUrl: trailer.primaryServerUrl || "",
        backupServerUrl: trailer.backupServerUrl || ""
      });
    }
  }, [trailer]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateTrailer.mutate({ data: formData }, {
      onSuccess: () => {
        toast({ title: "Trailer updated" });
        queryClient.invalidateQueries({ queryKey: getGetTrailerQueryKey() });
      }
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      <h2 className="text-2xl font-medium tracking-tight">Homepage Trailer</h2>
      <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl">
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Title</label>
          <Input value={formData.title} onChange={e => setFormData({...formData, title: e.target.value})} />
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Thumbnail URL</label>
          <Input value={formData.thumbnailUrl} onChange={e => setFormData({...formData, thumbnailUrl: e.target.value})} />
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Primary Server URL</label>
          <Input value={formData.primaryServerUrl} onChange={e => setFormData({...formData, primaryServerUrl: e.target.value})} />
        </div>
        <Button type="submit" disabled={updateTrailer.isPending}>Save Trailer</Button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SETTINGS TAB
// ---------------------------------------------------------------------------
// Format a stored ISO timestamp as the local "YYYY-MM-DDTHH:mm" string that a
// <datetime-local> input expects. (toISOString() would give UTC, which the
// input then misreads as local time.)
function toLocalInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function SettingsTab() {
  const { data: settings } = useGetSettings();
  const updateSettings = useUpdateSettings();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState<any>({});
  // What the countdown field shows, in local time. Kept as plain text while
  // typing and only converted to a timestamp when Save is pressed.
  const [countdownLocal, setCountdownLocal] = useState("");

  useEffect(() => {
    if (settings) {
      setFormData(settings);
      setCountdownLocal(toLocalInput(settings.countdownTargetDate));
    }
  }, [settings]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = countdownLocal ? new Date(countdownLocal) : null;
    if (target && (isNaN(target.getTime()) || target.getFullYear() < 2000)) {
      toast({ title: "Error", description: "Please enter a complete, valid countdown date and time", variant: "destructive" });
      return;
    }
    updateSettings.mutate({ data: { ...formData, countdownTargetDate: target ? target.toISOString() : "" } }, {
      onSuccess: () => {
        toast({ title: "Settings updated" });
        queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
      }
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      <h2 className="text-2xl font-medium tracking-tight">Site Settings</h2>
      <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl">
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Website Title</label>
          <Input value={formData.websiteTitle || ""} onChange={e => setFormData({...formData, websiteTitle: e.target.value})} />
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Motto</label>
          <Input value={formData.motto || ""} onChange={e => setFormData({...formData, motto: e.target.value})} />
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Special Folder Label</label>
          <Input value={formData.specialFolderLabel || ""} onChange={e => setFormData({...formData, specialFolderLabel: e.target.value})} />
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Special Thumbnail URL</label>
          <Input
            value={formData.specialFolderThumbnail || ""}
            onChange={e => setFormData({...formData, specialFolderThumbnail: e.target.value})}
            placeholder="Paste image URL for the Special Episode banner (16:9)"
          />
          {formData.specialFolderThumbnail && (
            <div className="mt-2 rounded-lg overflow-hidden border border-white/10" style={{ aspectRatio: "16/9", maxWidth: 320 }}>
              <img src={formData.specialFolderThumbnail} alt="Special thumbnail preview" className="w-full h-full object-cover" />
            </div>
          )}
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Countdown Target Date and Time (your local time)</label>
          <Input type="datetime-local" min="2000-01-01T00:00" value={countdownLocal} onChange={e => setCountdownLocal(e.target.value)} />
        </div>
        <Button type="submit" disabled={updateSettings.isPending}>Save Settings</Button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SOCIAL TAB
// ---------------------------------------------------------------------------
function SocialTab() {
  const { data: settings } = useGetSettings();
  const updateSettings = useUpdateSettings();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [formData, setFormData] = useState<any>({});

  useEffect(() => {
    if (settings) setFormData(settings);
  }, [settings]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings.mutate({ data: formData }, {
      onSuccess: () => {
        toast({ title: "Social links updated" });
        queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
      }
    });
  };

  const fields = ["facebook", "youtube", "telegram", "instagram", "dailymotion", "rumble", "whatsapp", "telegramChannel"];

  return (
    <div className="space-y-6 animate-in fade-in">
      <h2 className="text-2xl font-medium tracking-tight">Social Links</h2>
      <form onSubmit={handleSubmit} className="space-y-4 max-w-2xl">
        {fields.map(field => (
          <div key={field} className="space-y-2">
            <label className="text-xs text-muted-foreground capitalize">{field}</label>
            <Input value={formData[field] || ""} onChange={e => setFormData({...formData, [field]: e.target.value})} placeholder="https://..." />
          </div>
        ))}
        <Button type="submit" disabled={updateSettings.isPending}>Save Social Links</Button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// VOICE ARTISTS TAB
// ---------------------------------------------------------------------------
function VoiceArtistsTab() {
  const { data: artists } = useListVoiceArtists();
  const createArtist = useCreateVoiceArtist();
  const deleteArtist = useDeleteVoiceArtist();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [name, setName] = useState("");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createArtist.mutate({ data: { name, displayOrder: (artists?.length || 0) + 1 } }, {
      onSuccess: () => {
        setName("");
        toast({ title: "Artist added" });
        queryClient.invalidateQueries({ queryKey: getListVoiceArtistsQueryKey() });
      }
    });
  };

  const handleDelete = (id: number) => {
    deleteArtist.mutate({ id }, {
      onSuccess: () => {
        toast({ title: "Artist removed" });
        queryClient.invalidateQueries({ queryKey: getListVoiceArtistsQueryKey() });
      }
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in max-w-2xl">
      <h2 className="text-2xl font-medium tracking-tight">Voice Artists</h2>
      
      <form onSubmit={handleAdd} className="flex gap-2">
        <Input required value={name} onChange={e => setName(e.target.value)} placeholder="New artist name" />
        <Button type="submit" disabled={createArtist.isPending}>Add</Button>
      </form>

      <ul className="space-y-2 mt-4">
        {artists?.map(a => (
          <li key={a.id} className="flex justify-between items-center p-3 bg-white/5 rounded-lg border border-border">
            <span>{a.name}</span>
            <Button variant="ghost" size="sm" onClick={() => handleDelete(a.id)} className="text-red-400 hover:text-red-300">
              <Trash2 className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// COMMENTS TAB
// ---------------------------------------------------------------------------
function CommentsTab() {
  const { data: comments, isLoading, isError, error, refetch } = useListAllComments();
  const { data: allEpisodes } = useListEpisodes();
  const titleOf = (id: number) => allEpisodes?.find((e) => e.id === id)?.title ?? `Episode ${id}`;
  const deleteComment = useDeleteComment();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleDelete = (id: number) => {
    if (confirm("Delete this comment?")) {
      deleteComment.mutate({ id }, {
        onSuccess: () => {
          toast({ title: "Comment deleted" });
          queryClient.invalidateQueries({ queryKey: getListAllCommentsQueryKey() });
        }
      });
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-2xl font-medium tracking-tight">Comments</h2>
        <span className="text-sm text-muted-foreground tabular-nums">{comments?.length ?? 0} in total</span>
      </div>

      {isError && (
        <div className="liquid-pill liquid-static flex items-center justify-between gap-3 rounded-2xl p-4 text-sm">
          <span className="text-red-400">Could not load comments: {(error as Error)?.message}</span>
          <Button variant="ghost" size="sm" onClick={() => refetch()}>Retry</Button>
        </div>
      )}
      {isLoading && <p className="text-sm text-muted-foreground">Loading comments</p>}

      {comments && comments.length === 0 && <p className="text-sm text-muted-foreground">No comments yet.</p>}

      {comments && comments.length > 0 && (
        <ul className="divide-y divide-white/10 rounded-2xl liquid-pill liquid-static">
          {comments.map((c) => (
            <li key={c.id} className="flex items-start gap-4 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-medium">{c.nickname || "Anonymous"}</span>
                  <span className="text-xs text-muted-foreground">
                    {titleOf(c.episodeId)} · {format(new Date(c.createdAt), "MMM d, yyyy HH:mm")}
                  </span>
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{c.body}</p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => handleDelete(c.id)} aria-label="Delete comment">
                <Trash2 className="h-4 w-4 text-red-400" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// PASSWORD TAB
// ---------------------------------------------------------------------------
function PasswordTab() {
  const changePassword = useChangeAdminPassword();
  const { toast } = useToast();
  
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast({ title: "Error", description: "New passwords do not match", variant: "destructive" });
      return;
    }
    
    changePassword.mutate({ data: { currentPassword, newPassword } }, {
      onSuccess: () => {
        toast({ title: "Password changed" });
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      },
      onError: () => {
        toast({ title: "Error", description: "Failed to change password. Check your current password.", variant: "destructive" });
      }
    });
  };

  return (
    <div className="space-y-6 animate-in fade-in max-w-md">
      <h2 className="text-2xl font-medium tracking-tight">Change Admin Password</h2>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Current Password</label>
          <Input type="password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">New Password (min 6 chars)</label>
          <Input type="password" required minLength={6} value={newPassword} onChange={e => setNewPassword(e.target.value)} />
        </div>
        <div className="space-y-2">
          <label className="text-xs text-muted-foreground">Confirm New Password</label>
          <Input type="password" required minLength={6} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
        </div>
        <Button type="submit" disabled={changePassword.isPending}>Update Password</Button>
      </form>
    </div>
  );
}
