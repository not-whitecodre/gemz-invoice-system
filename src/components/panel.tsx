import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PanelProps = {
  title: string;
  /** Right side of the header strip: a button or link. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
};

// The bordered block used across the app: a header strip with a title and an action, a thin rule, then the body.
export function Panel({ title, action, children, className, bodyClassName }: PanelProps) {
  return (
    <section className={cn("rounded-lg border border-line bg-paper", className)}>
      <header className="flex min-h-12 items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2">
        <h2 className="font-heading text-[0.95rem] font-medium text-ink">{title}</h2>
        {action}
      </header>
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}
