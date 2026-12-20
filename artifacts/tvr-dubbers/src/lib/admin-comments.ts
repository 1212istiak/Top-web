import { useQuery } from "@tanstack/react-query";

export interface AdminComment {
  id: number;
  episodeId: number;
  nickname: string;
  body: string;
  createdAt: string;
  episodeTitle: string | null;
  episodeNumber: number | null;
}

export const ADMIN_COMMENTS_KEY = ["admin-comments"] as const;
const API_BASE: string = import.meta.env.VITE_API_URL || "";

async function fetchAdminComments(): Promise<AdminComment[]> {
  const token = localStorage.getItem("tvr_admin_token");
  const res = await fetch(`${API_BASE}/api/admin/comments`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Comments request failed (${res.status})`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export function useAdminComments() {
  return useQuery({
    queryKey: ADMIN_COMMENTS_KEY,
    queryFn: fetchAdminComments,
    staleTime: 0,
    refetchOnMount: "always",
    retry: 1,
  });
}
