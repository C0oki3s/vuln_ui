import * as React from "react";
import type { Metadata } from "next";
import { Inter } from "next/font/google";

import "./globals.css";

import { Sidebar } from "@/components/layout/sidebar";
import { Topbar } from "@/components/layout/topbar";
import { AppToaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { cn } from "@/lib/utils";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "NetSentries Portal",
  description: "Operational UI prototype for vulnerability management workflows."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={cn(inter.className, "bg-background text-foreground")}> 
        <ThemeProvider>
          <div className="flex min-h-screen">
            <Sidebar role="tester" />
            <div className="flex flex-1 flex-col">
              <Topbar />
              <main className="flex-1 overflow-y-auto bg-muted/30 p-6">{children}</main>
            </div>
          </div>
          <AppToaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
