"use client";

import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ChevronUp, FileIcon, Link as LinkIcon, Loader2, UploadCloud, X } from "lucide-react";

import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Progress } from "./ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Textarea } from "./ui/textarea";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./ui/accordion";
import { Separator } from "./ui/separator";
import { cn } from "../lib/utils";
import {
  getSuggest,
  getVulnerability,
  listProjects,
  createVulnerability,
  debounce,
  type Project,
  type VulnerabilityDetail
} from "../lib/api";

// Suggestions now fetched from API. We keep local shape only for selected detail rendering.
type AppliedSuggestion = {
  title: string;
  abstract: string;
  categories: string[];
  risk_level?: string;
};

interface FileItem {
  id: string;
  name: string;
  size: number;
  status: "idle" | "uploading" | "complete";
  progress: number;
  externalLink?: string;
  previewUrl?: string;
}

interface AddFindingFormProps {
  defaultProjectId?: string;
}

type ProjectOption = Project & { id: string };

// API-driven; remove static seed data.

const formatSize = (size: number) => {
  if (size > 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (size > 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${size} B`;
};

export function AddFindingForm({ defaultProjectId }: AddFindingFormProps = {}) {
  const dropRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState("");
  const [abstract, setAbstract] = useState("");
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedSuggestion, setSelectedSuggestion] = useState<AppliedSuggestion | null>(null);
  const [riskLevel, setRiskLevel] = useState<string>("Medium");
  const [status, setStatus] = useState<string>("Open");
  const [files, setFiles] = useState<FileItem[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? "");
  const [loadingProjects, setLoadingProjects] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState(false);

  // Suggestion/search state
  const [findingsType, setFindingsType] = useState<string>("BB"); // BB | GB | API
  const [categoryFilter, setCategoryFilter] = useState<string>(""); // substring like A01
  const [titleSuggestions, setTitleSuggestions] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchResults, setSearchResults] = useState<string[]>([]);
  const [loadingSuggest, setLoadingSuggest] = useState(false);
  const [loadingSearch, setLoadingSearch] = useState(false);

  // Debounced fetchers for suggestions
  const fetchTitleSuggest = useMemo(
    () =>
      debounce(async (q: string, type?: string, category?: string) => {
        if (!q.trim()) {
          setTitleSuggestions([]);
          return;
        }
        setLoadingSuggest(true);
        try {
          const res = await getSuggest(q, {
            limit: 10,
            findings_type: type ? type : undefined,
            category: category ? category : undefined
          });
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
          const res = await getSuggest(q, {
            limit: 15,
            findings_type: type ? type : undefined,
            category: category ? category : undefined
          });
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
    let cancelled = false;
    const loadProjects = async () => {
      try {
        setLoadingProjects(true);
        const list = await listProjects({ limit: 100 });
        if (cancelled) return;
  const usable = list.filter((proj): proj is Project & { id: string } => Boolean(proj.id));
        setProjects(usable);
        setProjectId((current) => {
          if (defaultProjectId && usable.some((proj) => proj.id === defaultProjectId)) {
            return defaultProjectId;
          }
          if (current) return current;
          return usable[0]?.id ?? "";
        });
      } catch (err: any) {
        if (!cancelled) {
          setProjects([]);
          toast.error("Couldn't load projects", { description: err?.message || "Check API availability." });
        }
      } finally {
        if (!cancelled) setLoadingProjects(false);
      }
    };
    void loadProjects();
    return () => {
      cancelled = true;
    };
  }, [defaultProjectId]);

  // Trigger title suggestion whenever title or filters change
  useEffect(() => {
    fetchTitleSuggest(title, findingsType || undefined, categoryFilter || undefined);
  }, [title, findingsType, categoryFilter, fetchTitleSuggest]);

  const uploadInFlight = files.some((file: FileItem) => file.status === "uploading");
  const highRisk = riskLevel === "High" || riskLevel === "Critical";

  const requiredSteps = 6;
  const completedSteps = [
    projectId.trim().length > 0,
    title.trim().length > 0,
    riskLevel.trim().length > 0,
    status.trim().length > 0,
    abstract.trim().length > 0,
    !highRisk || files.some((file: FileItem) => file.status === "complete")
  ].filter(Boolean).length;
  const progressValue = Math.min(100, Math.round((completedSteps / requiredSteps) * 100));

  // Apply by fetching full vulnerability detail and prefill fields
  const applyByTitle = async (selectedTitle: string) => {
    try {
      const detail: VulnerabilityDetail = await getVulnerability(selectedTitle, {
        findings_type: findingsType || undefined
      });
      setTitle(detail.title);
      setAbstract(detail.abstract || "");
      setCategories(detail.cwe_owasp ? [detail.cwe_owasp] : []);
      const mappedRisk = detail.risk_level === "Info" ? "Informational" : detail.risk_level;
      if (mappedRisk) setRiskLevel(mappedRisk);
      setSelectedSuggestion({ title: detail.title, abstract: detail.abstract || "", categories: detail.cwe_owasp ? [detail.cwe_owasp] : [], risk_level: detail.risk_level });
      toast.success("Suggestion applied", { description: "Prefilled from vulnerability library." });
    } catch (err: any) {
      toast.error("Couldn't load details", { description: "You can still use the title as-is." });
      // Still apply basic title
      setTitle(selectedTitle);
      setSelectedSuggestion({ title: selectedTitle, abstract: "", categories: [] });
    }
  };

  const handleUndoSuggestion = () => {
    setSelectedSuggestion(null);
    setCategories([]);
    toast("Suggestion cleared");
  };

  const mutateFile = (id: string, patch: Partial<FileItem>) => {
  setFiles((current: FileItem[]) => current.map((file) => (file.id === id ? { ...file, ...patch } : file)));
  };

  const simulateUpload = (file: FileItem) => {
    mutateFile(file.id, { status: "uploading", progress: 0 });
    const start = Date.now();
    const duration = 1200 + Math.random() * 800;
    const tick = () => {
      const elapsed = Date.now() - start;
      const ratio = Math.min(1, elapsed / duration);
      const progress = Math.floor(ratio * 100);
      mutateFile(file.id, { progress });
      if (ratio < 1) {
        requestAnimationFrame(tick);
      } else {
        mutateFile(file.id, { status: "complete", progress: 100 });
        toast.success("Upload complete", { description: file.name });
      }
    };
    requestAnimationFrame(tick);
  };

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    const nextFiles: FileItem[] = Array.from(fileList).map((file) => ({
      id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      size: file.size,
      status: "idle",
      progress: 0,
      previewUrl: file.type.startsWith("image") ? URL.createObjectURL(file) : undefined
    }));
  setFiles((current: FileItem[]) => [...current, ...nextFiles]);
    nextFiles.forEach(simulateUpload);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
    handleFiles(event.dataTransfer.files);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleRemoveFile = (id: string) => {
  setFiles((current: FileItem[]) => current.filter((file) => file.id !== id));
  };

  const handleGenerateLink = (id: string) => {
    const fakeUrl = `https://files.netsentries.portal/${id}`;
    mutateFile(id, { externalLink: fakeUrl });
    navigator.clipboard
      .writeText(fakeUrl)
      .then(() => toast.success("Link copied", { description: "Presigned URL ready to share." }))
      .catch(() => toast.success("Link ready", { description: "Copy from file card." }));
  };

  const handleSubmit = async (mode: "draft" | "submit") => {
    if (!projectId) {
      toast.error("Select a project", { description: "Choose the project this finding belongs to." });
      return;
    }
    if (!title.trim()) {
      toast.error("Title required", { description: "Provide a descriptive vulnerability title." });
      return;
    }
    if (!abstract.trim()) {
      toast.error("Abstract required", { description: "Summarize the vulnerability before saving." });
      return;
    }
    if (!findingsType) {
      toast.error("Finding type required", { description: "Select the assessment track (BB, GB, or API)." });
      return;
    }
    if (mode === "submit" && highRisk && !files.some((file) => file.status === "complete")) {
      toast.error("POC upload required", { description: "High risk findings must include evidence." });
      return;
    }

    const targetStatus = mode === "submit" ? status : "Draft";
    const targetProject = projects.find((proj) => proj.id === projectId);
    const payload: VulnerabilityDetail = {
      title: title.trim(),
      findings_type: findingsType,
      risk_level: riskLevel,
      status: targetStatus,
      abstract: abstract.trim(),
      impact: "",
      cwe_owasp: categories[0] ?? "",
      remediation_recommendation: selectedSuggestion?.abstract || undefined,
      project_id: projectId
    };

    setSubmitting(true);
    try {
      await createVulnerability(payload);
      toast.success(mode === "submit" ? "Finding submitted" : "Draft saved", {
        description: targetProject ? `Stored under ${targetProject.name}.` : undefined
      });
    } catch (err: any) {
      toast.error("Failed to save finding", { description: err?.message || "Check API availability." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card className="shadow-sm">
        <CardHeader className="gap-3 pb-4">
          <div className="flex w-full flex-wrap items-center justify-between gap-4">
            <div>
              <CardTitle className="text-2xl font-semibold">Add / Edit Finding</CardTitle>
              <CardDescription>Focus on accurate summaries and attach compelling POC evidence.</CardDescription>
            </div>
            <div className="min-w-[220px]">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Completion</p>
              <div className="flex items-center gap-3">
                <Progress value={progressValue} className="h-2 flex-1" />
                <span className="w-10 text-right text-sm font-semibold">{progressValue}%</span>
              </div>
            </div>
          </div>
        </CardHeader>
        <Separator />
        <CardContent className="pt-6">
          <Accordion type="multiple" defaultValue={["basic", "poc"]} className="space-y-4">
            <AccordionItem value="basic" className="rounded-lg border bg-muted/30 px-4">
              <AccordionTrigger className="text-sm font-semibold">
                Basic Information
              </AccordionTrigger>
              <AccordionContent className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="project">Project *</Label>
                    <Select
                      value={projectId}
                      onValueChange={setProjectId}
                      disabled={loadingProjects || projects.length === 0}
                    >
                      <SelectTrigger id="project">
                        <SelectValue placeholder={loadingProjects ? "Loading projects…" : "Select a project"} />
                      </SelectTrigger>
                      <SelectContent>
                        {projects.map((project) => (
                          <SelectItem key={project.id} value={project.id}>
                            {project.name}
                            {project.pid ? ` (${project.pid})` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {!loadingProjects && projects.length === 0 && (
                      <p className="text-xs text-muted-foreground">No projects available.</p>
                    )}
                  </div>
                  <div className="space-y-2 md:col-span-2 lg:col-span-2">
                    <Label htmlFor="title">Vulnerability Title *</Label>
                    <Input
                      id="title"
                      placeholder="Start typing to see existing suggestions"
                      value={title}
                      onChange={(event: React.ChangeEvent<HTMLInputElement>) => setTitle(event.target.value)}
                      autoComplete="off"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="findingType">Finding Type *</Label>
                    <Select value={findingsType} onValueChange={setFindingsType}>
                      <SelectTrigger id="findingType">
                        <SelectValue placeholder="Choose type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="BB">BB</SelectItem>
                        <SelectItem value="GB">GB</SelectItem>
                        <SelectItem value="API">API</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="risk">Risk Level *</Label>
                    <Select value={riskLevel} onValueChange={setRiskLevel}>
                      <SelectTrigger id="risk">
                        <SelectValue placeholder="Choose risk" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Critical">Critical</SelectItem>
                        <SelectItem value="High">High</SelectItem>
                        <SelectItem value="Medium">Medium</SelectItem>
                        <SelectItem value="Low">Low</SelectItem>
                        <SelectItem value="Informational">Informational</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="status">Status *</Label>
                    <Select value={status} onValueChange={setStatus}>
                      <SelectTrigger id="status">
                        <SelectValue placeholder="Select status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Open">Open</SelectItem>
                        <SelectItem value="In Progress">In Progress</SelectItem>
                        <SelectItem value="Ready for Review">Ready for Review</SelectItem>
                        <SelectItem value="Closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-4 rounded-lg border border-dashed border-primary/30 bg-primary/5 p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-primary">Suggestions</h3>
                      <p className="text-sm text-muted-foreground">
                        Smart lookup offers reusable writeups based on previous engagements.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Select value={findingsType} onValueChange={setFindingsType}>
                        <SelectTrigger className="h-8 w-[120px]"><SelectValue placeholder="Type" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="BB">BB</SelectItem>
                          <SelectItem value="GB">GB</SelectItem>
                          <SelectItem value="API">API</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input className="h-8 w-[160px]" placeholder="Category (e.g., A01)" value={categoryFilter} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCategoryFilter(e.target.value)} />
                      <Badge variant="secondary">{title ? titleSuggestions.length : 0} matches</Badge>
                    </div>
                  </div>

                  {/* Selected suggestion detail card */}
                  {selectedSuggestion && (
                    <div className="flex flex-col gap-3 rounded-lg border border-primary/40 bg-white p-4 shadow-sm">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <h4 className="text-base font-semibold">{selectedSuggestion.title}</h4>
                          {selectedSuggestion.risk_level && (
                            <p className="text-xs text-muted-foreground">Risk: {selectedSuggestion.risk_level}</p>
                          )}
                        </div>
                        <Button variant="ghost" size="sm" className="gap-2" onClick={handleUndoSuggestion}>
                          <ChevronUp className="h-4 w-4" />
                          Undo
                        </Button>
                      </div>
                      {selectedSuggestion.abstract && (
                        <p className="text-sm text-muted-foreground">{selectedSuggestion.abstract}</p>
                      )}
                      {selectedSuggestion.categories.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {selectedSuggestion.categories.map((category) => (
                            <Badge key={category} variant="outline" className="border-primary/30 text-xs">
                              {category}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Inline search bar for precise lookup */}
                  <div className="grid gap-2">
                    <Label className="text-xs">Search Vulnerability Library</Label>
                    <Input
                      placeholder="Search by title, e.g., SSL, Access Control"
                      value={searchQuery}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        const v = e.target.value;
                        setSearchQuery(v);
                        fetchSearchSuggest(v, findingsType || undefined, categoryFilter || undefined);
                      }}
                    />
                  </div>

                  {/* Results: search (if query) else suggestions from title */}
                  {searchQuery ? (
                    <div className="grid gap-2">
                      {loadingSearch && <p className="text-xs text-muted-foreground">Searching…</p>}
                      {searchResults.length > 0 ? (
                        searchResults.slice(0, 15).map((t) => (
                          <div key={t} className="flex items-center justify-between rounded border bg-white p-3">
                            <p className="text-sm font-medium">{t}</p>
                            <Button size="sm" onClick={() => applyByTitle(t)}>Apply</Button>
                          </div>
                        ))
                      ) : (
                        !loadingSearch && (
                          <div className="rounded border border-dashed p-3 text-sm text-muted-foreground">No results</div>
                        )
                      )}
                    </div>
                  ) : (
                    <div className="grid gap-2">
                      {loadingSuggest && <p className="text-xs text-muted-foreground">Looking up suggestions…</p>}
                      {title ? (
                        titleSuggestions.length > 0 ? (
                          titleSuggestions.slice(0, 10).map((t) => (
                            <div key={t} className="flex items-center justify-between rounded border bg-white p-3">
                              <p className="text-sm font-medium">{t}</p>
                              <Button size="sm" onClick={() => applyByTitle(t)}>Accept</Button>
                            </div>
                          ))
                        ) : (
                          !loadingSuggest && (
                            <div className="rounded border border-dashed p-3 text-sm text-muted-foreground">No suggestions found – continue with your custom write-up.</div>
                          )
                        )
                      ) : (
                        <div className="rounded border border-dashed p-3 text-sm text-muted-foreground">Start typing a title to see matching suggestions.</div>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="abstract">Abstract *</Label>
                  <Textarea
                    id="abstract"
                    placeholder="Summarize the vulnerability in under 500 characters."
                    value={abstract}
                    onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => setAbstract(event.target.value)}
                    maxLength={500}
                  />
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Include root cause, impact and entry point.</span>
                    <span>{abstract.length}/500</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Categories</Label>
                  {categories.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {categories.map((category) => (
                        <Badge key={category} variant="secondary">
                          {category}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Apply a suggestion to prefill taxonomy tags.</p>
                  )}
                </div>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="poc" className="rounded-lg border bg-muted/30 px-4">
              <AccordionTrigger className="text-sm font-semibold">POC Evidence</AccordionTrigger>
              <AccordionContent className="space-y-5">
                <div
                  ref={dropRef}
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-primary/40 bg-primary/5 px-6 py-10 text-center transition",
                    uploadInFlight ? "opacity-80" : "hover:border-primary/80"
                  )}
                >
                  <UploadCloud className="mb-4 h-10 w-10 text-primary" />
                  <h3 className="text-base font-semibold">Drag files here or click to upload</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Supports images, video, text, and archive formats up to 250 MB each.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                    <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploadInFlight}>
                      Browse Files
                    </Button>
                    <Badge variant="outline" className={cn("text-xs", highRisk ? "border-destructive text-destructive" : "border-muted-foreground/40")}> 
                      {highRisk ? "High risk requires at least one POC" : "Optional for lower risk"}
                    </Badge>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      handleFiles(event.target.files);
                      event.target.value = "";
                    }}
                  />
                </div>

                {files.length > 0 && (
                  <div className="grid gap-4 md:grid-cols-2">
                    {files.map((file) => (
                      <div key={file.id} className="relative flex flex-col gap-3 rounded-lg border bg-white p-4 shadow-sm">
                        <button
                          type="button"
                          className="absolute right-3 top-3 text-muted-foreground transition hover:text-destructive"
                          onClick={() => handleRemoveFile(file.id)}
                        >
                          <X className="h-4 w-4" />
                          <span className="sr-only">Remove file</span>
                        </button>
                        <div className="flex items-start gap-3">
                          {file.previewUrl ? (
                            <img src={file.previewUrl} alt={file.name} className="h-14 w-14 rounded-md object-cover" />
                          ) : (
                            <div className="flex h-14 w-14 items-center justify-center rounded-md bg-muted">
                              <FileIcon className="h-6 w-6 text-muted-foreground" />
                            </div>
                          )}
                          <div className="flex-1 space-y-1">
                            <p className="text-sm font-semibold leading-tight">{file.name}</p>
                            <p className="text-xs text-muted-foreground">{formatSize(file.size)}</p>
                            <div className="h-1.5 w-full rounded-full bg-muted">
                              <div
                                className={cn(
                                  "h-full rounded-full bg-primary transition-all",
                                  file.status === "complete" ? "shadow-[0_0_0_1px_rgba(0,123,255,0.25)]" : ""
                                )}
                                style={{ width: `${file.progress}%` }}
                              />
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant={file.status === "complete" ? "secondary" : "outline"}>
                            {file.status === "uploading" && (
                              <span className="inline-flex items-center gap-1">
                                <Loader2 className="h-3 w-3 animate-spin" /> Uploading {file.progress}%
                              </span>
                            )}
                            {file.status === "complete" && "Ready"}
                          </Badge>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleGenerateLink(file.id)}
                              disabled={file.status !== "complete"}
                              className="gap-2"
                            >
                              <LinkIcon className="h-4 w-4" />
                              {file.externalLink ? "Copy Link" : "Generate Link"}
                            </Button>
                          </div>
                        </div>
                        {file.externalLink && (
                          <div className="rounded-md bg-muted/40 p-3 text-xs">
                            <p className="font-medium">Shareable link</p>
                            <p className="mt-1 break-all text-muted-foreground">{file.externalLink}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </CardContent>
        <Separator />
        <CardFooter className="flex flex-wrap justify-between gap-3 py-5">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className={cn("font-medium", highRisk ? "text-destructive" : "text-foreground")}>
              {highRisk ? "High risk evidence required" : "Evidence recommended"}
            </span>
            <span className="text-muted-foreground">•</span>
            <span>{files.filter((file) => file.status === "complete").length} file(s) ready</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => void handleSubmit("draft")}
              disabled={uploadInFlight || submitting || loadingProjects}
              className="gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Saving…
                </>
              ) : (
                "Save Draft"
              )}
            </Button>
            <Button
              onClick={() => void handleSubmit("submit")}
              disabled={uploadInFlight || submitting || loadingProjects}
              className="gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Submitting…
                </>
              ) : (
                "Save & Submit"
              )}
            </Button>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
