"use client";
import * as React from "react";
import { cn } from "../../lib/utils";
import { TooltipProps } from "recharts";

// Chart configuration type mapping keys to label/color
export type ChartConfig = Record<string, { label?: string; color?: string }>;

interface ChartContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  config: ChartConfig;
  id?: string;
}

export const ChartContainer: React.FC<ChartContainerProps> = ({
  config,
  className,
  children,
  id,
  ...rest
}) => {
  return (
    <div
      data-chart-root
      className={cn("relative", className)}
      style={Object.fromEntries(
        Object.entries(config).flatMap(([k, v], i) =>
          v?.color ? [[`--color-${k}`, v.color]] : []
        )
      )}
      {...rest}
    >
      {children}
    </div>
  );
};

export const ChartStyle: React.FC<{ id: string; config: ChartConfig }> = ({ id, config }) => {
  return (
    <style>{`
      [data-chart='${id}'] {
        ${Object.entries(config)
          .filter(([, v]) => v.color)
          .map(([k, v]) => `--color-${k}: ${v.color};`)
          .join("\n")}
      }
    `}</style>
  );
};

// Simple tooltip container to work with Recharts <Tooltip content={...} />
export const ChartTooltipContent: React.FC<{ hideLabel?: boolean; indicator?: "dot" | "line" } & TooltipProps<number, string>> = ({ active, payload, label, hideLabel, indicator }) => {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow">
      {!hideLabel && label && <div className="mb-1 font-medium">{label}</div>}
      <div className="space-y-1">
        {payload.map((p, i) => (
          <div key={i} className="flex items-center gap-2">
            {indicator === "dot" && <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />}
            {indicator === "line" && <span className="h-2 w-4 bg-[${p.color}]" />}
            <span className="font-medium">{p.value}</span>
            {p.name && <span className="text-muted-foreground">{p.name}</span>}
          </div>
        ))}
      </div>
    </div>
  );
};

export const ChartTooltip = (props: any) => {
  // thin wrapper to allow custom prop naming similar to provided snippet
  return <>{props.children}</>;
};
