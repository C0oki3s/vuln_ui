// Lightweight client for API endpoints.
// Base URL: from NEXT_PUBLIC_API_BASE or default http://localhost:8000

const BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";

export interface VulnerabilityDetail {
  id?: string;
  title: string;
  findings_type: string;
  cvss_v4_score?: number; // prefer v4 when available
  cvss_score?: number; // fallback if API returns older field
  cwe_owasp: string;
  abstract: string;
  impact: string;
  remediation_recommendation?: string;
  remediation?: string; // legacy compatibility
  remediation_effort?: string;
  replication_effort?: string;
  risk_level: string;
  dread_score?: number;
  status?: string;
  project_id?: string;
  vulnerable_urls?: string[];
  affected_assets?: string[];
  submit_count?: number;
}

export interface TopStats {
  top_titles: { title: string; findings_type: string; submit_count: number }[];
  top_categories: { cwe_owasp: string; findings_type: string; submit_count: number }[];
}

export interface Project {
  id?: string; // UUID
  pid?: string; // human readable ID
  name: string;
  client_name?: string;
  test_type?: string;
  status?: string;
  start_date?: string;
  end_date?: string;
}

function buildUrl(path: string, params?: Record<string, string | number | undefined>) {
  const url = new URL(path, BASE);
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    });
  }
  return url.toString();
}

async function get<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`API ${res.status} ${res.statusText}`);
  return res.json();
}

async function send<T>(method: "POST" | "PUT" | "DELETE", url: string, body?: any): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: {
      Accept: "application/json",
      "Content-Type": body ? "application/json" : undefined as any,
    } as any,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`API ${method} ${url} -> ${res.status} ${res.statusText}`);
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) return res.json();
  // @ts-expect-error allow empty bodies
  return undefined;
}

export async function getSuggest(q: string, opts?: { limit?: number; findings_type?: string; category?: string }) {
  if (!q.trim()) return [] as string[];
  const url = buildUrl("/suggest", { q, limit: opts?.limit ?? 10, findings_type: opts?.findings_type, category: opts?.category });
  return get<string[]>(url);
}

export async function getVulnerability(title: string, opts?: { findings_type?: string }) {
  const url = buildUrl("/vulnerability", { title, findings_type: opts?.findings_type });
  return get<VulnerabilityDetail>(url);
}

export async function getTopStats(opts?: { limit?: number; findings_type?: string }) {
  const url = buildUrl("/stats/top", { limit: opts?.limit ?? 10, findings_type: opts?.findings_type });
  return get<TopStats>(url);
}

// Health
export const healthRoot = () => get<{ status?: string }>(buildUrl("/"));
export const health = () => get<{ status: string }>(buildUrl("/health"));

// Projects
export const listProjects = (opts?: { status?: string; limit?: number }) =>
  get<Project[]>(buildUrl("/projects", { status: opts?.status, limit: opts?.limit }));

export const getProject = (idOrPid: string) => get<Project>(buildUrl(`/projects/${idOrPid}`));

export const createProject = (data: Project & { pid?: string }) =>
  send<Project>("POST", buildUrl("/projects"), data);

export const updateProject = (id: string, patch: Partial<Project>) =>
  send<Project>("PUT", buildUrl(`/projects/${id}`), patch);

export const deleteProject = (idOrPid: string) =>
  send<void>("DELETE", buildUrl(`/projects/${idOrPid}`));

// Project-scoped vulnerabilities
export const getProjectVulnerabilities = (projectId: string, opts?: { limit?: number }) =>
  get<VulnerabilityDetail[]>(buildUrl(`/projects/${projectId}/vulnerabilities`, { limit: opts?.limit ?? 20 }));

// Vulnerabilities (collection)
export const listVulnerabilities = (opts?: {
  limit?: number;
  findings_type?: string;
  risk_level?: string;
  project_id?: string;
}) => get<VulnerabilityDetail[]>(buildUrl("/vulnerabilities", opts as any));

export const createVulnerability = (data: VulnerabilityDetail) =>
  send<VulnerabilityDetail>("POST", buildUrl("/vulnerabilities"), data);

export const updateVulnerability = (id: string, patch: Partial<VulnerabilityDetail>) =>
  send<VulnerabilityDetail>("PUT", buildUrl(`/vulnerabilities/${id}`), patch);

export const deleteVulnerability = (id: string) =>
  send<void>("DELETE", buildUrl(`/vulnerabilities/${id}`));

export const getVulnerabilityById = (id: string) =>
  get<VulnerabilityDetail>(buildUrl(`/vulnerabilities/${id}`));

// Debounce utility for client components
export function debounce<T extends (...args: any[]) => void>(fn: T, delay: number) {
  let t: any;
  return (...args: Parameters<T>) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), delay);
  };
}
