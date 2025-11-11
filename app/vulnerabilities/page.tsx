import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function VulnerabilitiesPage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Vulnerabilities</h1>
        <Button asChild>
          <a href="/findings/new">+ Add Vulnerability</a>
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Project Vulnerabilities</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-muted-foreground">Table placeholder. Use the button above to add a new item.</div>
        </CardContent>
      </Card>
    </div>
  );
}
