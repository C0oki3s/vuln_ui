"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  listProjects,
  createProject,
  updateProject,
  deleteProject,
  type Project
} from "../../lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Badge } from "../ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "../ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Label } from "../ui/label";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from "../ui/sheet";

interface ProjectsTableProps {
  initialProjects: Project[];
}

type Draft = {
  pid: string;
  name: string;
  client_name: string;
  test_type: string;
  status: string;
  start_date: string;
  end_date: string;
};

const EMPTY_DRAFT: Draft = {
  pid: "",
  name: "",
  client_name: "",
  test_type: "",
  status: "active",
  start_date: "",
  end_date: ""
};

const STATUS_OPTIONS = ["active", "awaiting", "completed", "archived"];
const TEST_TYPE_OPTIONS = ["BB_WEBAPP", "GB_WEBAPP", "API", "MOBILE", "INFRA"];

function toDraft(project: Project): Draft {
  return {
    pid: project.pid || "",
    name: project.name || "",
    client_name: project.client_name || "",
    test_type: project.test_type || "",
    status: project.status || "active",
    start_date: project.start_date || "",
    end_date: project.end_date || ""
  };
}

export function ProjectsTable({ initialProjects }: ProjectsTableProps) {
  const [projects, setProjects] = React.useState<Project[]>(initialProjects);
  const [loading, setLoading] = React.useState(false);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<Draft>(EMPTY_DRAFT);
  const [editing, setEditing] = React.useState<Project | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [confirming, setConfirming] = React.useState<Project | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const rows = React.useMemo(() => {
    return projects.map((project, index) => ({
      key: project.pid || project.id || project.name || `temp-${index}`,
      project,
      pid: project.pid || project.id || "—",
      name: project.name || "—",
      client: project.client_name || "—",
      testType: project.test_type || "—",
      status: project.status || "—",
      manager: "—",
      tdm: "—"
    }));
  }, [projects]);

  const closeSheet = () => {
    setSheetOpen(false);
    setEditing(null);
    setDraft(EMPTY_DRAFT);
  };

  const refresh = React.useCallback(async () => {
    setLoading(true);
    try {
      const data = await listProjects();
      setProjects(data ?? []);
    } catch (error: any) {
      toast.error("Failed to load projects", { description: error?.message || "API error" });
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCreate = () => {
    setEditing(null);
    setDraft({ ...EMPTY_DRAFT, status: "active" });
      setSheetOpen(true);
  };

  const handleEdit = (project: Project) => {
    setEditing(project);
    setDraft(toDraft(project));
      setSheetOpen(true);
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      toast.error("Project name required");
      return;
    }
    setSaving(true);
    const payload: Project = {
      pid: draft.pid.trim() || undefined,
      name: draft.name.trim(),
      client_name: draft.client_name.trim() || undefined,
      test_type: draft.test_type || undefined,
      status: draft.status || undefined,
      start_date: draft.start_date || undefined,
      end_date: draft.end_date || undefined
    };
    try {
      if (editing) {
        const target = editing.id || editing.pid;
        if (!target) throw new Error("Missing project identifier");
        await updateProject(target, payload);
        toast.success("Project updated");
      } else {
        await createProject(payload);
        toast.success("Project created");
      }
      await refresh();
      closeSheet();
    } catch (error: any) {
      toast.error("Save failed", { description: error?.message || "Check API availability." });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirming) return;
    setDeleting(true);
    try {
      const target = confirming.id || confirming.pid;
      if (!target) throw new Error("Missing project identifier");
      await deleteProject(target);
      toast.success("Project deleted");
      await refresh();
      setConfirming(null);
    } catch (error: any) {
      toast.error("Delete failed", { description: error?.message || "Check API availability." });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-4 pb-4">
          <CardTitle>Projects</CardTitle>
          <Button onClick={handleCreate}>Add Project</Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-5">
            <Select>
              <SelectTrigger><SelectValue placeholder="Test Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Blackbox">Blackbox</SelectItem>
                <SelectItem value="Graybox">Graybox</SelectItem>
                <SelectItem value="Whitebox">Whitebox</SelectItem>
              </SelectContent>
            </Select>
            <Select>
              <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Active">Active</SelectItem>
                <SelectItem value="Awaiting">Awaiting</SelectItem>
                <SelectItem value="Completed">Completed</SelectItem>
              </SelectContent>
            </Select>
            <Input placeholder="Manager" />
            <Input placeholder="Client" />
            <Input placeholder="Date" />
          </div>
          <div className="overflow-auto rounded border">
            <table className="w-full text-sm">
              <thead className="bg-muted">
                <tr className="text-left">
                  <th className="px-3 py-2 font-medium">PID</th>
                  <th className="px-3 py-2 font-medium">Project Name</th>
                  <th className="px-3 py-2 font-medium">Client</th>
                  <th className="px-3 py-2 font-medium">Test Type</th>
                  <th className="px-3 py-2 font-medium">Manager</th>
                  <th className="px-3 py-2 font-medium">TDM</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">
                      {loading ? "Loading projects…" : "No projects yet. Use Add Project to create one."}
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.key} className="border-t hover:bg-muted/50">
                      <td className="px-3 py-2 font-mono">{row.pid}</td>
                      <td className="px-3 py-2">{row.name}</td>
                      <td className="px-3 py-2 text-muted-foreground">{row.client}</td>
                      <td className="px-3 py-2">{row.testType}</td>
                      <td className="px-3 py-2">{row.manager}</td>
                      <td className="px-3 py-2 text-muted-foreground">{row.tdm}</td>
                      <td className="px-3 py-2">
                        <Badge variant={row.status.toLowerCase() === "active" ? "secondary" : "outline"}>{row.status}</Badge>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button size="sm" variant="outline" asChild>
                            <Link href={`/projects/${row.pid}`}>Open</Link>
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => handleEdit(row.project)}>Edit</Button>
                          <Button size="sm" variant="destructive" onClick={() => setConfirming(row.project)}>Delete</Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Sheet open={sheetOpen} onOpenChange={(open) => (open ? setSheetOpen(true) : closeSheet())}>
        <SheetContent side="right" className="flex w-full max-w-2xl flex-col p-0">
          <SheetHeader className="border-b px-6 py-5">
            <SheetTitle>{editing ? "Edit Project" : "Add Project"}</SheetTitle>
            <SheetDescription>
              Provide project metadata. PID is optional but recommended for friendly URLs.
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="pid">PID</Label>
                  <Input
                    id="pid"
                    value={draft.pid}
                    onChange={(event) => setDraft((prev) => ({ ...prev, pid: event.target.value }))}
                    placeholder="PID-12345"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="status">Status</Label>
                  <Select value={draft.status} onValueChange={(value) => setDraft((prev) => ({ ...prev, status: value }))}>
                    <SelectTrigger id="status">
                      <SelectValue placeholder="Choose status" />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_OPTIONS.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="name">Project Name *</Label>
                <Input
                  id="name"
                  value={draft.name}
                  onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))}
                  placeholder="2025 Web App Assessment"
                />
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="client">Client</Label>
                  <Input
                    id="client"
                    value={draft.client_name}
                    onChange={(event) => setDraft((prev) => ({ ...prev, client_name: event.target.value }))}
                    placeholder="Acme Corp"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="test_type">Test Type</Label>
                  <Select
                    value={draft.test_type}
                    onValueChange={(value) => setDraft((prev) => ({ ...prev, test_type: value }))}
                  >
                    <SelectTrigger id="test_type">
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      {TEST_TYPE_OPTIONS.map((option) => (
                        <SelectItem key={option} value={option}>{option}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="start_date">Start Date</Label>
                  <Input
                    id="start_date"
                    type="date"
                    value={draft.start_date}
                    onChange={(event) => setDraft((prev) => ({ ...prev, start_date: event.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="end_date">End Date</Label>
                  <Input
                    id="end_date"
                    type="date"
                    value={draft.end_date}
                    onChange={(event) => setDraft((prev) => ({ ...prev, end_date: event.target.value }))}
                  />
                </div>
              </div>
            </div>
          </div>
          <SheetFooter className="border-t px-6 py-4">
            <SheetClose asChild>
              <Button variant="outline" disabled={saving}>Cancel</Button>
            </SheetClose>
            <Button onClick={handleSave} disabled={saving} className="gap-2">
              {saving ? "Saving…" : editing ? "Save Changes" : "Create Project"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Dialog open={!!confirming} onOpenChange={(open) => (!open ? setConfirming(null) : null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete project?</DialogTitle>
            <DialogDescription>
              This permanently removes {confirming?.name || "this project"}. All associated vulnerabilities remain in the API.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirming(null)} disabled={deleting}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>{deleting ? "Deleting…" : "Delete"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
