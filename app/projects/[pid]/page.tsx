"use client";

import * as React from "react";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../../components/ui/tabs";
import { Card } from "../../../components/ui/card";
import { Badge } from "../../../components/ui/badge";
import { Separator } from "../../../components/ui/separator";
import { VulnsTable } from "../../../components/projects/vulns-table";
import { getProject, listVulnerabilities, type Project, type VulnerabilityDetail } from "../../../lib/api";

export default function ProjectDetailPage() {
  const params = useParams();
  const pid = (params?.pid as string) || "proj";
  const [tab, setTab] = useState("vulns");
  const [project, setProject] = useState<Project | null>(null);
  const [vulns, setVulns] = useState<VulnerabilityDetail[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        setLoading(true);
        setError(null);
        const p = await getProject(pid);
        if (cancelled) return;
        setProject(p);
        const projectIdentifier = p?.pid || pid;
        if (projectIdentifier) {
          const v = await listVulnerabilities({ project_id: projectIdentifier, limit: 20 });
          if (!cancelled) setVulns(v);
        } else {
          setVulns([]);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || "Unable to load project");
          setProject(null);
          setVulns([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => { cancelled = true; };
  }, [pid]);

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">{project?.name ?? `Project ${pid}`}</h1>
            <p className="text-sm text-muted-foreground">{project?.test_type ?? ""}</p>
          </div>
          <div className="flex flex-wrap gap-3 text-sm">
            <div>
              <span className="font-medium">Client:</span> {project?.client_name ?? "—"}
            </div>
            <div>
              <span className="font-medium">Status:</span> <Badge>{project?.status ?? "—"}</Badge>
            </div>
            <div>
              <span className="font-medium">Vulns:</span> {vulns?.length ?? 0}
            </div>
            <div>
              <span className="font-medium">ID:</span> {project?.id ?? "—"}
            </div>
          </div>
        </div>
        <Separator className="my-6" />
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="tech">Tech Stack</TabsTrigger>
            <TabsTrigger value="scope">Scope</TabsTrigger>
            <TabsTrigger value="checklist">Checklist</TabsTrigger>
            <TabsTrigger value="vulns">Vulnerabilities</TabsTrigger>
          </TabsList>
          <TabsContent value="overview">
            <p className="text-sm text-muted-foreground">Overview content placeholder.</p>
          </TabsContent>
          <TabsContent value="tech">
            <p className="text-sm text-muted-foreground">Tech stack placeholder.</p>
          </TabsContent>
          <TabsContent value="scope">
            <p className="text-sm text-muted-foreground">Scope items placeholder.</p>
          </TabsContent>
          <TabsContent value="checklist">
            <p className="text-sm text-muted-foreground">Checklist placeholder.</p>
          </TabsContent>
          <TabsContent value="vulns">
            <VulnsTable pid={pid} projectId={project?.id} projectPid={project?.pid || pid} initialVulns={vulns ?? undefined} />
            {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
            {loading && !vulns && <p className="mt-4 text-sm text-muted-foreground">Loading vulnerabilities…</p>}
          </TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}
