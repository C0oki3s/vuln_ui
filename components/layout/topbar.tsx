"use client";

import { Search, Bell, User2 } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";

interface TopbarProps {
  className?: string;
}

export function Topbar({ className }: TopbarProps) {
  return (
    <header className={cn("flex h-16 items-center justify-between border-b bg-white px-6", className)}>
      <div className="flex items-center gap-6">
        {/* Removed Current scope, Project Genesis, New Project, and Add Finding buttons */}
      </div>
      <div className="flex w-full max-w-[560px] items-center gap-3">
        <div className="relative w-full">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search projects, vulnerabilities, teams" className="pl-10" />
        </div>
        <ThemeToggle />
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          <span className="absolute -right-1 -top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] text-primary-foreground">
            3
          </span>
        </Button>
        <Button variant="outline" size="sm" className="gap-2">
          <User2 className="h-4 w-4" /> John Doe
        </Button>
      </div>
    </header>
  );
}
