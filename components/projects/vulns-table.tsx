"use client";

import * as React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog";
import { VulnModal } from "./vuln-modal";
import {
  loadVulns,
  appendVuln,
  deleteVuln as deleteLocal,
  deleteMany as deleteManyLocal,
  getVuln as getLocalVuln,
  updateVuln as updateLocal
} from "../../lib/storage";
import {
  createVulnerability,
  deleteVulnerability,
  getVulnerabilityById,
  listVulnerabilities,
  updateVulnerability,
  type VulnerabilityDetail
} from "../../lib/api";

type Risk = "Critical" | "High" | "Medium" | "Low" | "Informational";

type Row = {
  id: string;
  title: string;
  risk: Risk;
  cvss: number;
  pocs: number;
  detail?: VulnerabilityDetail;
};

interface VulnsTableProps {
  pid: string;
  projectId?: string;
  projectPid?: string;
  initialVulns?: VulnerabilityDetail[] | null;
}

function toRisk(risk?: string | null): Risk {
  const value = (risk || "Medium").toLowerCase();
  if (value === "informational" || value === "info") return "Informational";
  if (value === "critical") return "Critical";
  if (value === "high") return "High";
  if (value === "low") return "Low";
  return "Medium";
}

function toNumber(value: any): number {
  if (typeof value === "number") return value;
  if (value === undefined || value === null) return NaN;
  const parsed = parseFloat(String(value));
  return Number.isNaN(parsed) ? NaN : parsed;
}

function detailToRow(detail: VulnerabilityDetail): Row {
  const cvss = detail.cvss_v4_score ?? detail.cvss_score ?? 0;
  return {
    id: detail.id || crypto.randomUUID(),
    title: detail.title,
    risk: toRisk(detail.risk_level),
    cvss: typeof cvss === "number" ? cvss : Number(cvss) || 0,
    pocs: 0,
    detail
  };
}

function rowsFromDetails(details: VulnerabilityDetail[]) {
  return details.map(detailToRow);
}

function mapFromRows(rows: Row[]) {
  return Object.fromEntries(
    rows
      .filter((row) => row.detail)
      .map((row) => [row.id, row.detail as VulnerabilityDetail])
  );
}

function storedToRow(v: ReturnType<typeof loadVulns>[number]): Row {
  return {
    id: v.id,
    title: v.title,
    risk: v.risk,
    cvss: v.cvss,
    pocs: v.pocs ?? 0
  };
}

function detailToDraft(detail: VulnerabilityDetail) {
  return {
    title: detail.title,
    risk: toRisk(detail.risk_level),
    cvss: String(detail.cvss_v4_score ?? detail.cvss_score ?? ""),
    abstract: detail.abstract ?? "",
    findings_type: detail.findings_type ?? "",
    cwe_owasp: detail.cwe_owasp ?? "",
    impact: detail.impact ?? "",
    remediation: detail.remediation_recommendation ?? detail.remediation ?? "",
    remediation_effort: detail.remediation_effort ?? "",
    replication_effort: detail.replication_effort ?? "",
    dread_score: detail.dread_score !== undefined && detail.dread_score !== null ? String(detail.dread_score) : "",
    submit_count: detail.submit_count
  };
}

export function VulnsTable({ pid, projectId, projectPid, initialVulns }: VulnsTableProps) {
  const remoteEnabled = Boolean(projectPid);
  const initialRowsFromApi = useMemo(() => {
    if (initialVulns && initialVulns.length) {
      return rowsFromDetails(initialVulns);
    }
    return null;
  }, [initialVulns]);
  const [rows, setRows] = useState<Row[]>(() => {
    if (initialRowsFromApi) return initialRowsFromApi;
    if (remoteEnabled) return [];
    return loadVulns(pid).map(storedToRow);
  });
  const [detailsMap, setDetailsMap] = useState<Record<string, VulnerabilityDetail>>(() => {
    if (initialRowsFromApi) return mapFromRows(initialRowsFromApi);
    return {};
  });
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [initialDraft, setInitialDraft] = useState<any | undefined>(undefined);
  const [loading, setLoading] = useState(remoteEnabled && !initialVulns);
  const [detailLoading, setDetailLoading] = useState(false);

  const allSelected = useMemo(() => rows.length > 0 && rows.every((r) => selected[r.id]), [rows, selected]);

  const setFromRemote = useCallback((data: VulnerabilityDetail[]) => {
    const nextRows = rowsFromDetails(data);
    setRows(nextRows);
    setDetailsMap(mapFromRows(nextRows));
  }, []);

  const refreshRows = useCallback(async () => {
    if (!remoteEnabled || !projectPid) {
      const list = loadVulns(pid).map(storedToRow);
      setRows(list);
      setDetailsMap({});
      return;
    }
    try {
      setLoading(true);
      const data = await listVulnerabilities({ project_id: projectPid, limit: 50 });
      setFromRemote(data ?? []);
    } catch (error: any) {
      toast.error("Failed to load vulnerabilities", { description: error?.message || "API error" });
    } finally {
      setLoading(false);
    }
  }, [projectPid, remoteEnabled, pid, setFromRemote]);

  useEffect(() => {
    if (initialVulns && initialVulns.length) {
      setFromRemote(initialVulns);
      setLoading(false);
    } else if (remoteEnabled && projectPid) {
      void refreshRows();
    } else {
      const list = loadVulns(pid).map(storedToRow);
      setRows(list);
      setDetailsMap({});
    }
  }, [initialVulns, remoteEnabled, projectPid, pid, refreshRows, setFromRemote]);

  const openModalForRow = useCallback(async (row: Row) => {
    setEditingId(row.id);
    const detail = detailsMap[row.id];
    if (detail) {
      setInitialDraft(detailToDraft(detail));
    } else {
      const local = getLocalVuln(pid, row.id);
      if (local) {
        setInitialDraft({
          title: local.title,
          risk: local.risk,
          cvss: String(local.cvss),
          abstract: local.abstract,
          findings_type: local.findings_type,
          cwe_owasp: local.cwe_owasp,
          impact: local.impact,
          remediation: local.remediation,
          remediation_effort: local.remediation_effort,
          replication_effort: local.replication_effort,
          dread_score: local.dread_score !== undefined && local.dread_score !== null ? String(local.dread_score) : "",
          submit_count: local.submit_count
        });
      } else {
        setInitialDraft(undefined);
      }
    }
    setOpen(true);

    if (remoteEnabled) {
      try {
        setDetailLoading(true);
        const full = await getVulnerabilityById(row.id);
        setDetailsMap((prev) => ({ ...prev, [row.id]: full }));
        setInitialDraft(detailToDraft(full));
      } catch (error: any) {
        toast.error("Failed to load vulnerability", { description: error?.message || "API error" });
      } finally {
        setDetailLoading(false);
      }
    }
  }, [detailsMap, pid, remoteEnabled]);

  const handleSave = useCallback(async (vuln: any) => {
    const title = String(vuln?.title ?? "Untitled Vulnerability");
    const risk = toRisk(vuln?.risk);
    const cvss = toNumber(vuln?.cvss);
    const payload = {
      title,
      findings_type: vuln?.findings_type || undefined,
      risk_level: risk,
      cvss_v4_score: Number.isNaN(cvss) ? undefined : cvss,
      cwe_owasp: vuln?.cwe_owasp || undefined,
      abstract: vuln?.abstract || undefined,
      impact: vuln?.impact || undefined,
      remediation_recommendation: vuln?.remediation || undefined,
      remediation_effort: vuln?.remediation_effort || undefined,
      replication_effort: vuln?.replication_effort || undefined,
      dread_score: (() => {
        const val = toNumber(vuln?.dread_score);
        return Number.isNaN(val) ? undefined : val;
      })(),
      status: "open"
    };

  if (remoteEnabled && projectId) {
      try {
        if (editingId) {
          await updateVulnerability(editingId, payload);
          toast.success("Vulnerability updated via API");
        } else {
          await createVulnerability({ ...payload, project_id: projectId });
          toast.success("Vulnerability created via API");
        }
        await refreshRows();
      } catch (error: any) {
        toast.error("API request failed", { description: error?.message || "Check server logs" });
      }
    } else {
      if (editingId) {
        updateLocal(pid, editingId, {
          title,
          risk,
          cvss: Number.isNaN(cvss) ? 0 : cvss,
          pocs: 0,
          findings_type: vuln?.findings_type,
          cwe_owasp: vuln?.cwe_owasp,
          abstract: vuln?.abstract,
          impact: vuln?.impact,
          remediation: vuln?.remediation,
          remediation_effort: vuln?.remediation_effort,
          replication_effort: vuln?.replication_effort,
          dread_score: toNumber(vuln?.dread_score)
        });
      } else {
        appendVuln(pid, {
          title,
          risk,
          cvss: Number.isNaN(cvss) ? 0 : cvss,
          pocs: 0,
          findings_type: vuln?.findings_type,
          cwe_owasp: vuln?.cwe_owasp,
          abstract: vuln?.abstract,
          impact: vuln?.impact,
          remediation: vuln?.remediation,
          remediation_effort: vuln?.remediation_effort,
          replication_effort: vuln?.replication_effort,
          dread_score: toNumber(vuln?.dread_score)
        });
      }
      const list = loadVulns(pid).map(storedToRow);
      setRows(list);
      setDetailsMap({});
    }

    setOpen(false);
    setEditingId(null);
    setInitialDraft(undefined);
  }, [editingId, pid, projectId, remoteEnabled, refreshRows]);

  const onSave = (vuln: any) => {
    void handleSave(vuln);
  };

  const doDelete = useCallback(async (id: string) => {
    if (remoteEnabled) {
      try {
        await deleteVulnerability(id);
        toast.success("Vulnerability deleted");
        await refreshRows();
      } catch (error: any) {
        toast.error("Failed to delete", { description: error?.message || "API error" });
      }
    } else {
      deleteLocal(pid, id);
      const list = loadVulns(pid).map(storedToRow);
      setRows(list);
      setDetailsMap({});
    }
    setConfirmId(null);
  }, [pid, remoteEnabled, refreshRows]);

  const deleteSelected = useCallback(async () => {
    const ids = Object.keys(selected).filter((k) => selected[k]);
    if (!ids.length) return;
    if (remoteEnabled) {
      try {
        await Promise.all(ids.map((id) => deleteVulnerability(id)));
        toast.success("Selected vulnerabilities deleted");
        await refreshRows();
      } catch (error: any) {
        toast.error("Bulk delete failed", { description: error?.message || "API error" });
      }
    } else {
      deleteManyLocal(pid, ids);
      const list = loadVulns(pid).map(storedToRow);
      setRows(list);
      setDetailsMap({});
    }
    setSelected({});
  }, [selected, remoteEnabled, pid, refreshRows]);

  return (
    <div className="relative">
      <div className="mb-3 flex items-center gap-2">
        <Button variant="outline" onClick={() => setSelected((s) => Object.fromEntries(rows.map((r) => [r.id, !allSelected])))}>
          {allSelected ? "Unselect All" : "Select All"}
        </Button>
        <Button variant="outline" disabled={!Object.values(selected).some(Boolean)} onClick={deleteSelected}>
          Delete Selected
        </Button>
        <Button variant="outline" onClick={() => void refreshRows()} disabled={loading && remoteEnabled}>
          Refresh
        </Button>
      </div>
      <div className="overflow-auto rounded border">
        <table className="w-full text-sm">
          <thead className="bg-muted">
            <tr className="text-left">
              <th className="px-3 py-2">
                <input type="checkbox" checked={allSelected} onChange={() => setSelected((s) => Object.fromEntries(rows.map((r) => [r.id, !allSelected])))} />
              </th>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Title</th>
              <th className="px-3 py-2">Risk</th>
              <th className="px-3 py-2">CVSS</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-sm text-muted-foreground">
                  Loading vulnerabilities…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-sm text-muted-foreground">
                  No vulnerabilities yet. Use “Add Vulnerability” to create one.
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => (
                <tr key={row.id} className="border-t hover:bg-muted/50">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={!!selected[row.id]}
                      onChange={(e) => setSelected((s) => ({ ...s, [row.id]: e.target.checked }))}
                    />
                  </td>
                  <td className="px-3 py-2 font-mono">{idx + 1}</td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-primary underline-offset-4 hover:underline"
                      onClick={() => openModalForRow(row)}
                    >
                      {row.title}
                    </button>
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant={row.risk === "High" || row.risk === "Critical" ? "destructive" : row.risk === "Medium" ? "secondary" : "outline"}>
                      {row.risk}
                    </Badge>
                  </td>
                  <td className="px-3 py-2">{Number.isFinite(row.cvss) ? row.cvss.toFixed(1) : "—"}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" className="gap-1" onClick={() => openModalForRow(row)}>
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button size="sm" variant="outline" className="gap-1 text-destructive" onClick={() => setConfirmId(row.id)}>
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Button
        className="fixed bottom-6 right-6 gap-2"
        onClick={() => {
          setEditingId(null);
          setInitialDraft(undefined);
          setDetailLoading(false);
          setOpen(true);
        }}
      >
        <Plus className="h-4 w-4" /> Add Vulnerability
      </Button>

      <VulnModal open={open} onOpenChange={(value) => {
        if (!value) {
          setEditingId(null);
          setInitialDraft(undefined);
          setDetailLoading(false);
        }
        setOpen(value);
      }} onSave={onSave} initial={initialDraft} loading={detailLoading} />

      <Dialog open={!!confirmId} onOpenChange={() => setConfirmId(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Vulnerability?</DialogTitle>
            <DialogDescription>This action cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="p-6 pt-0">
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setConfirmId(null)}>Cancel</Button>
              <Button variant="destructive" onClick={() => confirmId && doDelete(confirmId)}>Delete</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
