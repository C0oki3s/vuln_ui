"use client";
import * as React from "react";
import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Input } from "../ui/input";
import { Button } from "../ui/button";
import { getTopStats, type TopStats } from "../../lib/api";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  LineChart,
  Line,
  CartesianGrid,
  LabelList,
  Tooltip as RechartsTooltip,
} from "recharts";
import { ChartContainer, ChartTooltipContent, type ChartConfig } from "../ui/chart";

export default function ChartsSection() {
  const [stats, setStats] = useState<TopStats | null>(null);
  const [findingsType, setFindingsType] = useState<string>("");
  const [limit, setLimit] = useState<number>(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    let cancelled = false;
    const run = async () => {
      setLoading(true); setError(null);
      try {
        const res = await getTopStats({ findings_type: findingsType || undefined, limit });
        if (!cancelled) setStats(res);
      } catch (e: any) {
        if (!cancelled) setError(e.message || "Failed fetching stats");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => { cancelled = true; };
  }, [findingsType, limit]);

  // Force a resize event after mount & data load so ResponsiveContainer recalculates dimensions.
  useEffect(() => {
    if (mounted) {
      const t = setTimeout(() => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('resize'));
        }
      }, 75);
      return () => clearTimeout(t);
    }
  }, [mounted, stats]);

  const topTitleBars = useMemo(() => {
    if (!stats) return [];
    const colors = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#84cc16", "#f43f5e", "#3b82f6"];
    return stats.top_titles.map((t, i) => ({ 
      name: t.title, 
      count: t.submit_count,
      fill: colors[i % colors.length]
    })).slice(0, 10);
  }, [stats]);

  console.log('Debug - topTitleBars:', topTitleBars);

  function normalizeCategory(raw: string) {
    if (!raw) return raw;
    const lc = raw.toLowerCase();
    if (lc.includes("security misconfiguration")) return "Security Misconfiguration";
    if (lc.includes("cryptographic failure")) return "Cryptographic Failures";
    if (lc.includes("broken access")) return "Broken Access Control";
    if (lc.includes("insecure communications")) return "Insecure Communications";
    if (lc.includes("transport layer")) return "Transport Layer Protection";
    return raw.trim();
  }

  const categoryPie = useMemo(() => {
    if (!stats) return [] as { cat: string; value: number }[];
    const agg = new Map<string, number>();
    stats.top_categories.forEach(c => {
      const key = normalizeCategory(c.cwe_owasp);
      agg.set(key, (agg.get(key) || 0) + c.submit_count);
    });
    return Array.from(agg.entries()).map(([cat, value]) => ({ cat, value }))
      .sort((a,b) => b.value - a.value).slice(0, 12);
  }, [stats]);

  const barChartConfig: ChartConfig = {
    count: { 
      label: "Submissions", 
      color: "hsl(var(--chart-1))" 
    }
  };

  const filterSummary = useMemo(() => ({
    typeLabel: findingsType ? findingsType : "Any",
    limit,
  }), [findingsType, limit]);

  const manualRefresh = () => setLimit((l) => l);

  return (
    <>
      <section className="grid gap-4">
        <Card className="min-h-[420px] flex flex-col">
          <CardHeader>
            <CardTitle>Top Titles (Bar)</CardTitle>
            <CardDescription>
              {topTitleBars.length} entries • Filter {filterSummary.typeLabel} • Limit {filterSummary.limit}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            <div className="h-80 w-full">
              {!mounted ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-xs text-muted-foreground">Initializing…</div>
                </div>
              ) : loading ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-xs text-muted-foreground">Loading charts…</div>
                </div>
              ) : error ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-xs text-destructive">Error: {error}</div>
                </div>
              ) : topTitleBars.length > 0 ? (
                  <ChartContainer config={barChartConfig} className="h-full w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        accessibilityLayer
                        data={topTitleBars}
                        layout="vertical"
                        margin={{
                          right: 16,
                        }}
                      >
                        <CartesianGrid horizontal={false} />
                        <YAxis
                          dataKey="name"
                          type="category"
                          tickLine={false}
                          tickMargin={10}
                          axisLine={false}
                          tickFormatter={(value) => value.slice(0, 3)}
                          hide
                        />
                        <XAxis dataKey="count" type="number" hide />
                        <RechartsTooltip
                          cursor={{ fill: "rgba(0,0,0,0.06)" }}
                          content={<ChartTooltipContent
                            indicator="line"
                            hideLabel={false}
                            labelFormatter={(value) => `Vulnerability: ${value}`}
                            formatter={(value, name) => [value, "Submissions"]}
                          />}
                        />
                        <Bar dataKey="count" layout="vertical" radius={4}>
                          <LabelList
                            dataKey="name"
                            position="insideLeft"
                            offset={8}
                            className="fill-background"
                            fontSize={11}
                            formatter={(value: string) => value.length > 30 ? value.slice(0, 30) + "…" : value}
                          />
                          <LabelList
                            dataKey="count"
                            position="right"
                            offset={8}
                            className="fill-foreground"
                            fontSize={12}
                          />
                          {topTitleBars.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.fill} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                ) : (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-xs text-muted-foreground">No title data</div>
                  </div>
                )}
            </div>
          </CardContent>
        </Card>
        <Card className="min-h-[420px] flex flex-col">
          <CardHeader>
            <CardTitle>Top Categories (Pie)</CardTitle>
            <CardDescription>
              {categoryPie.length} aggregated • Filter {filterSummary.typeLabel} • Limit {filterSummary.limit}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            <div className="h-80 w-full">
              {!mounted ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-xs text-muted-foreground">Initializing…</div>
                </div>
              ) : loading ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-xs text-muted-foreground">Loading charts…</div>
                </div>
              ) : error ? (
                <div className="flex items-center justify-center h-full">
                  <div className="text-xs text-destructive">Error: {error}</div>
                </div>
              ) : categoryPie.length > 0 ? (
                  <ChartContainer config={{}} className="h-full w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart margin={{ top: 40, right: 20, bottom: 20, left: 20 }}>
                        <Pie
                          data={categoryPie}
                          dataKey="value"
                          nameKey="cat"
                          innerRadius={40}
                          outerRadius={80}
                          paddingAngle={2}
                          cx="50%"
                          cy="60%"
                        >
                          {categoryPie.map((_, i) => (<Cell key={i} fill={["#6366f1","#0ea5e9","#10b981","#f59e0b","#ef4444","#8b5cf6","#06b6d4","#84cc16","#f43f5e","#3b82f6","#d946ef","#14b8a6"][i % 12]} />))}
                        </Pie>
                        <RechartsTooltip
                          content={<ChartTooltipContent
                            indicator="dot"
                            hideLabel={false}
                            labelFormatter={(value) => `Category: ${value}`}
                            formatter={(value, name) => [value, "Vulnerabilities"]}
                          />}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </ChartContainer>
                ) : (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-xs text-muted-foreground">No category data</div>
                  </div>
                )}
            </div>
          </CardContent>
        </Card>
      </section>
      <section className="grid gap-4 lg:grid-cols-3 mt-4">
        <Card className="min-h-[300px] flex flex-col lg:col-span-2">
          <CardHeader>
            <CardTitle>Category Trend (Mock)</CardTitle>
            <CardDescription>Placeholder timeline</CardDescription>
          </CardHeader>
          <CardContent className="flex-1">
            <div className="h-64 w-full">
              {!mounted ? <div className="text-xs text-muted-foreground">Initializing…</div> : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={[{m:"Jan",v:10},{m:"Feb",v:14},{m:"Mar",v:18},{m:"Apr",v:21},{m:"May",v:25},{m:"Jun",v:24}]}> 
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="m" />
                    <YAxis />
                    <RechartsTooltip content={<ChartTooltipContent />} />
                    <Line type="monotone" dataKey="v" stroke="#0ea5e9" strokeWidth={2} dot={{r:3}} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
        <Card className="min-h-[300px] flex flex-col">
          <CardHeader>
            <CardTitle>Stats Filters</CardTitle>
            <CardDescription>Adjust API query parameters.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 overflow-auto">
            <div className="space-y-2">
              <label className="text-xs font-medium">Findings Type</label>
              <Select value={findingsType} onValueChange={setFindingsType}>
                <SelectTrigger><SelectValue placeholder="Any" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Any</SelectItem>
                  <SelectItem value="BB">BB</SelectItem>
                  <SelectItem value="GB">GB</SelectItem>
                  <SelectItem value="API">API</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium">Limit</label>
              <Input type="number" min={1} max={50} value={limit} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setLimit(Number(e.target.value) || 1)} />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => { setFindingsType(""); setLimit(10); }}>Reset</Button>
              <Button size="sm" onClick={manualRefresh} disabled={loading}>Refresh</Button>
            </div>
            {error && <div className="rounded border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">{error}</div>}
            <div className="rounded border bg-muted p-3 text-xs leading-relaxed">
              <p className="font-semibold mb-1">API Examples</p>
              <code className="block truncate">GET /stats/top?limit={limit}{findingsType && `&findings_type=${findingsType}`}</code>
              <code className="block truncate">GET /stats/top?findings_type=GB&limit=15</code>
            </div>
          </CardContent>
        </Card>
      </section>
    </>
  );
}
