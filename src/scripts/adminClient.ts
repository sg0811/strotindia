export interface AdminSession {
  id: number;
  name: string;
  email: string;
  role: "super_admin" | "admin";
}

export async function requireAuth(): Promise<AdminSession | null> {
  const res = await fetch("/api/admin/me");
  if (!res.ok) {
    window.location.href = "/admin/login";
    return null;
  }
  const data = await res.json();
  return data.admin as AdminSession;
}

export async function apiFetch(url: string, options: RequestInit = {}): Promise<any> {
  const res = await fetch(url, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
  });
  if (res.status === 401) {
    window.location.href = "/admin/login";
    throw new Error("Not authenticated");
  }
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/csv")) return res;
  const data = await res.json();
  if (!res.ok || !data.ok) throw new Error(data.error || "Request failed");
  return data;
}

export function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

export function statusPillHtml(status: string): string {
  return `<span class="status-pill">${escapeHtml(status)}</span>`;
}

export function fmtDate(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
