"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Textarea } from "../ui/textarea";
import { Badge } from "../ui/badge";
import { UploadCloud, X, FileIcon, Link as LinkIcon, Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";
import { getSuggest, getVulnerability, debounce, type VulnerabilityDetail } from "../../lib/api";

type VulnDraft = {
  title: string;
  risk: string; // maps to risk_level from API
  cvss: string; // maps to cvss_score
  abstract: string;
  findings_type?: string;
  cwe_owasp?: string;
  impact?: string;
  remediation?: string;
  remediation_effort?: string;
  replication_effort?: string;
  dread_score?: string;
  submit_count?: number; // read-only
};

// Suggestions now come from API as title strings

type FileItem = { id: string; name: string; size: number; status: "idle" | "uploading" | "complete"; progress: number; previewUrl?: string; externalLink?: string };

function formatSize(size: number) {
  if (size > 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  if (size > 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${size} B`;
}

export function VulnModal({ open, onOpenChange, onSave, initial, loading }: { open: boolean; onOpenChange: (v: boolean) => void; onSave: (vuln: VulnDraft) => void; initial?: Partial<VulnDraft>; loading?: boolean }) {
  const [draft, setDraft] = useState<VulnDraft>({ title: initial?.title || "", risk: (initial?.risk as string) || "Medium", cvss: (initial?.cvss as string) || "", abstract: initial?.abstract || "", findings_type: initial?.findings_type || "", cwe_owasp: initial?.cwe_owasp || "", impact: initial?.impact || "", remediation: initial?.remediation || "", remediation_effort: initial?.remediation_effort || "Medium", replication_effort: initial?.replication_effort || "Medium", dread_score: (initial?.dread_score as string) || "" });
  const [files, setFiles] = useState<FileItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // Sync incoming initial when it changes (e.g., editing a different row)
  useEffect(() => {
    if (open && initial) {
      setDraft((d) => ({
        ...d,
        title: initial.title ?? d.title,
        risk: (initial.risk as string) ?? d.risk,
        cvss: (initial.cvss as string) ?? d.cvss,
        abstract: initial.abstract ?? d.abstract,
        findings_type: initial.findings_type ?? d.findings_type,
        cwe_owasp: initial.cwe_owasp ?? d.cwe_owasp,
        impact: initial.impact ?? d.impact,
        remediation: initial.remediation ?? d.remediation,
        remediation_effort: initial.remediation_effort ?? d.remediation_effort,
        replication_effort: initial.replication_effort ?? d.replication_effort,
        dread_score: (initial.dread_score as string) ?? d.dread_score
      }));
    }
  }, [open, initial]);

  // API suggestion & search state
  const [findingsType, setFindingsType] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [titleSuggestions, setTitleSuggestions] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchResults, setSearchResults] = useState<string[]>([]);
  const [loadingSuggest, setLoadingSuggest] = useState(false);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [suggestOpen, setSuggestOpen] = useState(true);

  const fetchTitleSuggest = useMemo(
    () =>
      debounce(async (q: string, type?: string, category?: string) => {
        if (!q.trim()) {
          setTitleSuggestions([]);
          return;
        }
        setLoadingSuggest(true);
        try {
          const res = await getSuggest(q, { limit: 10, findings_type: type || undefined, category: category || undefined });
          setTitleSuggestions(res);
        } catch (e) {
          setTitleSuggestions([]);
        } finally {
          setLoadingSuggest(false);
        }
      }, 250),
    []
  );

  const fetchSearchSuggest = useMemo(
    () =>
      debounce(async (q: string, type?: string, category?: string) => {
        if (!q.trim()) {
          setSearchResults([]);
          return;
        }
        setLoadingSearch(true);
        try {
          const res = await getSuggest(q, { limit: 15, findings_type: type || undefined, category: category || undefined });
          setSearchResults(res);
        } catch (e) {
          setSearchResults([]);
        } finally {
          setLoadingSearch(false);
        }
      }, 250),
    []
  );

  useEffect(() => {
    fetchTitleSuggest(draft.title, findingsType || undefined, categoryFilter || undefined);
  }, [draft.title, findingsType, categoryFilter, fetchTitleSuggest]);

  const simulateUpload = (file: FileItem) => {
    setFiles((cur) => cur.map((f) => (f.id === file.id ? { ...f, status: "uploading" } : f)));
    const start = Date.now();
    const duration = 800 + Math.random() * 900;
    const tick = () => {
      const ratio = Math.min(1, (Date.now() - start) / duration);
      setFiles((cur) => cur.map((f) => (f.id === file.id ? { ...f, progress: Math.floor(ratio * 100) } : f)));
      if (ratio < 1) requestAnimationFrame(tick);
      else setFiles((cur) => cur.map((f) => (f.id === file.id ? { ...f, status: "complete", progress: 100 } : f)));
    };
    requestAnimationFrame(tick);
  };

  const onFiles = (list: FileList | null) => {
    if (!list) return;
    const next: FileItem[] = Array.from(list).map((f) => ({ id: `${f.name}-${f.lastModified}-${Math.random().toString(36).slice(2)}`, name: f.name, size: f.size, status: "idle", progress: 0, previewUrl: f.type.startsWith("image") ? URL.createObjectURL(f) : undefined }));
    setFiles((cur) => [...cur, ...next]);
    next.forEach(simulateUpload);
  };

  const removeFile = (id: string) => setFiles((cur) => cur.filter((f) => f.id !== id));
  const genLink = (id: string) => setFiles((cur) => cur.map((f) => (f.id === id ? { ...f, externalLink: `https://files.example/${id}` } : f)));

  const applyByTitle = async (selectedTitle: string) => {
    try {
      const detail: VulnerabilityDetail = await getVulnerability(selectedTitle, { findings_type: findingsType || undefined });
      setDraft((d) => ({
        ...d,
        title: detail.title,
        abstract: detail.abstract || "",
        risk: detail.risk_level === "Info" ? "Informational" : detail.risk_level || d.risk,
        cvss: String(detail.cvss_score ?? d.cvss ?? ""),
        cwe_owasp: detail.cwe_owasp || "",
        impact: detail.impact || "",
        remediation: detail.remediation || "",
        remediation_effort: detail.remediation_effort || d.remediation_effort,
        replication_effort: detail.replication_effort || d.replication_effort,
        findings_type: detail.findings_type || d.findings_type,
        dread_score: String(detail.dread_score ?? d.dread_score ?? ""),
        submit_count: detail.submit_count
      }));
    } catch (e) {
      setDraft((d) => ({ ...d, title: selectedTitle }));
    }
  };

  const save = (_mode: "draft" | "submit") => {
    onSave(draft);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add / Edit Vulnerability</DialogTitle>
          <DialogDescription>Use suggestions to speed up writing; attach at least one POC for high risk.</DialogDescription>
        </DialogHeader>
        <div className="relative flex-1 overflow-y-auto">
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/70">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 p-6 md:grid-cols-3">
          {/* Suggest Panel */}
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border bg-muted/40 p-3">
              <div>
                <p className="text-sm font-semibold">Suggestions</p>
                <p className="text-xs text-muted-foreground">Type or search; apply to prefill.</p>
              </div>
              <Button variant="outline" size="sm" className="h-7 px-2 text-xs" onClick={() => setSuggestOpen((o) => !o)}>
                {suggestOpen ? "Hide" : "Show"}
              </Button>
            </div>
            {suggestOpen && (
              <>
                <div className="flex items-center gap-2">
                  <Select value={findingsType} onValueChange={setFindingsType}>
                    <SelectTrigger className="h-8 w-[120px]"><SelectValue placeholder="Type" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="">Any</SelectItem>
                      <SelectItem value="BB">BB</SelectItem>
                      <SelectItem value="GB">GB</SelectItem>
                      <SelectItem value="API">API</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input className="h-8 w-[160px]" placeholder="Category (A01, Access)" value={categoryFilter} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCategoryFilter(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs">Search Library</Label>
                  <Input placeholder="Search titles (e.g., SSL, Access)" value={searchQuery} onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    const v = e.target.value;
                    setSearchQuery(v);
                    fetchSearchSuggest(v, findingsType || undefined, categoryFilter || undefined);
                  }} />
                </div>
                {/* Results: search (if any) else title suggestions */}
                {searchQuery ? (
                  <div className="space-y-2">
                    {loadingSearch && <p className="text-xs text-muted-foreground">Searching…</p>}
                    {searchResults.length > 0 ? (
                      searchResults.slice(0, 15).map((t) => (
                        <div key={t} className="flex items-center justify-between rounded border bg-background p-2">
                          <p className="text-xs font-medium">{t}</p>
                          <Button size="sm" onClick={() => applyByTitle(t)}>Apply</Button>
                        </div>
                      ))
                    ) : (
                      !loadingSearch && <div className="rounded border border-dashed p-2 text-xs text-muted-foreground">No results</div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {loadingSuggest && <p className="text-xs text-muted-foreground">Fetching suggestions…</p>}
                    {draft.title ? (
                      titleSuggestions.length > 0 ? (
                        titleSuggestions.slice(0, 10).map((t) => (
                          <div key={t} className="flex items-center justify-between rounded border bg-background p-2">
                            <p className="text-xs font-medium">{t}</p>
                            <Button size="sm" onClick={() => applyByTitle(t)}>Use</Button>
                          </div>
                        ))
                      ) : (
                        !loadingSuggest && <div className="rounded border border-dashed p-2 text-xs text-muted-foreground">No matches</div>
                      )
                    ) : (
                      <div className="rounded border border-dashed p-2 text-xs text-muted-foreground">Start typing a title…</div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Main Form */}
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-sm">Title</Label>
              <Input value={draft.title} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDraft((d) => ({ ...d, title: e.target.value }))} placeholder="e.g., SQL Injection" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Risk</Label>
                <Select value={draft.risk} onValueChange={(v) => setDraft((d) => ({ ...d, risk: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Risk" />
                  </SelectTrigger>
                  <SelectContent>
                    {(["Critical", "High", "Medium", "Low", "Informational"] as const).map((r) => (
                      <SelectItem key={r} value={r}>{r}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Findings Type</Label>
                <Select value={draft.findings_type || ""} onValueChange={(v) => setDraft((d) => ({ ...d, findings_type: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">—</SelectItem>
                    <SelectItem value="BB">BB</SelectItem>
                    <SelectItem value="GB">GB</SelectItem>
                    <SelectItem value="API">API</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label>CVSS</Label>
                <Input value={draft.cvss} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDraft((d) => ({ ...d, cvss: e.target.value }))} placeholder="e.g., 9.8" />
              </div>
              <div className="space-y-2">
                <Label>DREAD Score</Label>
                <Input value={draft.dread_score || ""} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDraft((d) => ({ ...d, dread_score: e.target.value }))} placeholder="0-10" />
              </div>
              <div className="space-y-2">
                <Label>Submit Count</Label>
                <Input value={String(draft.submit_count ?? "")} readOnly className="bg-muted" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>CWE/OWASP</Label>
              <Input value={draft.cwe_owasp || ""} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDraft((d) => ({ ...d, cwe_owasp: e.target.value }))} placeholder="e.g., OWASP A01, CWE-89" />
            </div>
            <div className="space-y-2">
              <Label>Abstract</Label>
              <Textarea value={draft.abstract} onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDraft((d) => ({ ...d, abstract: e.target.value }))} rows={4} />
            </div>
            <div className="space-y-2">
              <Label>Impact</Label>
              <Textarea value={draft.impact || ""} onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDraft((d) => ({ ...d, impact: e.target.value }))} rows={4} />
            </div>
            <div className="space-y-2">
              <Label>Remediation</Label>
              <Textarea value={draft.remediation || ""} onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDraft((d) => ({ ...d, remediation: e.target.value }))} rows={4} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Remediation Effort</Label>
                <Select value={draft.remediation_effort || ""} onValueChange={(v) => setDraft((d) => ({ ...d, remediation_effort: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Effort" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Low">Low</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="High">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Replication Effort</Label>
                <Select value={draft.replication_effort || ""} onValueChange={(v) => setDraft((d) => ({ ...d, replication_effort: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Effort" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Simple">Simple</SelectItem>
                    <SelectItem value="Medium">Medium</SelectItem>
                    <SelectItem value="Complex">Complex</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* POC Upload */}
          <div className="space-y-3">
            <div className="rounded-lg border-2 border-dashed border-primary/40 bg-primary/5 p-5 text-center">
              <UploadCloud className="mx-auto mb-3 h-8 w-8 text-primary" />
              <p className="text-sm font-medium">Drag & drop or click to upload</p>
              <p className="text-xs text-muted-foreground">JPG, PNG, MP4, TXT, LOG, ZIP</p>
              <div className="mt-3">
                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                  Browse Files
                </Button>
              </div>
              <input ref={fileInputRef} type="file" multiple className="hidden" onChange={(e) => onFiles(e.target.files)} />
            </div>
            <div className="grid gap-3">
              {files.map((f) => (
                <div key={f.id} className="relative rounded border bg-background p-3">
                  <button className="absolute right-2 top-2 text-muted-foreground hover:text-destructive" onClick={() => removeFile(f.id)}>
                    <X className="h-4 w-4" />
                  </button>
                  <div className="flex items-start gap-3">
                    {f.previewUrl ? (
                      <img src={f.previewUrl} alt={f.name} className="h-12 w-12 rounded object-cover" />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded bg-muted">
                        <FileIcon className="h-5 w-5 text-muted-foreground" />
                      </div>
                    )}
                    <div className="flex-1">
                      <p className="text-sm font-medium leading-tight">{f.name}</p>
                      <p className="text-xs text-muted-foreground">{formatSize(f.size)}</p>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-muted">
                        <div className={cn("h-full rounded-full bg-primary", f.status === "complete" && "shadow-[0_0_0_1px_rgba(0,123,255,0.25)]")} style={{ width: `${f.progress}%` }} />
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <Badge variant={f.status === "complete" ? "secondary" : "outline"}>{f.status === "uploading" ? <span className="inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Uploading</span> : f.status === "complete" ? "Ready" : "Queued"}</Badge>
                    <Button variant="outline" size="sm" className="gap-2" onClick={() => genLink(f.id)} disabled={f.status !== "complete"}>
                      <LinkIcon className="h-3.5 w-3.5" /> {f.externalLink ? "Copy Link" : "Generate Link"}
                    </Button>
                  </div>
                </div>
              ))}
              {files.length === 0 && <div className="rounded border border-dashed p-3 text-xs text-muted-foreground">No files uploaded yet</div>}
            </div>
          </div>
        </div>
      </div>
        <div className="flex items-center justify-end gap-2 border-t bg-background p-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="outline" onClick={() => save("draft")}>Save Draft</Button>
          <Button onClick={() => save("submit")}>Submit Finding</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
