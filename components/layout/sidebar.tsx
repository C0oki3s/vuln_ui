"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Shield, Home, FolderKanban, Bug, Lightbulb, Users2, FileText, Settings, LogOut, Upload, CheckCircle2, ScrollText, FileOutput } from "lucide-react";

import { cn } from "../../lib/utils";
import { Button } from "../ui/button";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: Home, roles: ["tester", "manager", "admin"] },
  { href: "/projects", label: "Projects", icon: FolderKanban, roles: ["tester", "manager", "admin"] },
  { href: "/approvals", label: "Approvals", icon: CheckCircle2, roles: ["manager", "admin"] },
  { href: "/exports", label: "Exports", icon: FileOutput, roles: ["tester", "manager", "admin"] },
  { href: "/reports", label: "Reports", icon: FileText, roles: ["tester", "manager", "admin"] },
  { href: "/audit-logs", label: "Audit Logs", icon: ScrollText, roles: ["admin", "manager"] },
  { href: "/suggestions", label: "Suggestions", icon: Lightbulb, roles: ["admin"] },
  { href: "/users", label: "Users", icon: Users2, roles: ["admin"] },
  { href: "/settings", label: "Settings", icon: Settings, roles: ["tester", "manager", "admin"] }
];

interface SidebarProps {
  role?: "tester" | "manager" | "admin";
}

export function Sidebar({ role = "tester" }: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="flex h-full w-[250px] shrink-0 flex-col border-r bg-white">
      <div className="flex h-16 items-center gap-2 border-b px-5">
        <Shield className="h-6 w-6 text-primary" />
        <span className="text-lg font-semibold">NetSentries Portal</span>
      </div>
      <nav className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.filter((item) => item.roles.includes(role)).map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link key={item.href} href={item.href} className="block">
              <span
                className={cn(
                  "group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="border-t px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-primary/10" />
          <div className="flex flex-col text-sm">
            <span className="font-semibold">Jordan Blake</span>
            <span className="text-muted-foreground capitalize">{role}</span>
          </div>
        </div>
        <Button variant="outline" className="mt-4 w-full justify-start gap-2 text-sm">
          <LogOut className="h-4 w-4" />
          Logout
        </Button>
      </div>
    </aside>
  );
}
