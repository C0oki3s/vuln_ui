// Simple browser localStorage helpers for per-project vulnerability persistence.
// Keys are namespaced as `proj:<pid>:vulns`.

export interface StoredVuln {
  id: string;
  title: string;
  risk: "Critical" | "High" | "Medium" | "Low" | "Informational";
  cvss: number;
  pocs: number;
  findings_type?: string; // BB | GB | API
  cwe_owasp?: string;
  abstract?: string;
  impact?: string;
  remediation?: string;
  remediation_effort?: string; // Low | Medium | High
  replication_effort?: string; // Simple | Medium | Complex
  dread_score?: number;
  submit_count?: number; // read-only, if present
}

function key(pid: string) {
  return `proj:${pid}:vulns`;
}

export function loadVulns(pid: string): StoredVuln[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(key(pid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter(isVuln);
  } catch {}
  return [];
}

export function saveVulns(pid: string, vulns: StoredVuln[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key(pid), JSON.stringify(vulns));
  } catch {}
}

export function appendVuln(pid: string, vuln: Omit<StoredVuln, "id">) {
  const current = loadVulns(pid);
  const next: StoredVuln = { id: genId(current.length), ...vuln };
  const all = [next, ...current];
  saveVulns(pid, all);
  return next;
}

export function deleteVuln(pid: string, id: string) {
  const current = loadVulns(pid);
  const all = current.filter((v) => v.id !== id);
  saveVulns(pid, all);
  return all;
}

export function deleteMany(pid: string, ids: string[]) {
  const set = new Set(ids);
  const current = loadVulns(pid);
  const all = current.filter((v) => !set.has(v.id));
  saveVulns(pid, all);
  return all;
}

export function getVuln(pid: string, id: string): StoredVuln | undefined {
  return loadVulns(pid).find((v) => v.id === id);
}

export function updateVuln(pid: string, id: string, patch: Partial<Omit<StoredVuln, "id">>) {
  const current = loadVulns(pid);
  const all = current.map((v) => (v.id === id ? { ...v, ...patch } as StoredVuln : v));
  saveVulns(pid, all);
  return all;
}

function genId(n: number) {
  return (n + 1).toString() + "-" + Math.random().toString(36).slice(2, 8);
}

function isVuln(v: any): v is StoredVuln {
  return v && typeof v === "object" && typeof v.id === "string" && typeof v.title === "string" && typeof v.cvss === "number";
}
