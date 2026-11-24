import { cn } from "@/lib/utils";
import type { Tone } from "@/components/status-badge";

const BAR: Record<Tone, string> = {
  success: "bg-success", info: "bg-info", warning: "bg-warning", overdue: "bg-overdue", danger: "bg-danger", neutral: "bg-neutral",
};

/** A figure with a label. `tone` adds a thin colour key on the left edge; amounts line up with `.num`. */
export function StatCard({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: Tone }) {
  return (
    <div className="relative min-w-0 rounded-lg border border-line bg-paper p-4 pl-5">
      {tone && <span className={cn("absolute inset-y-0 left-0 w-1 rounded-l-lg", BAR[tone])} aria-hidden />}
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="num mt-1 truncate font-heading text-xl font-semibold text-ink sm:text-2xl">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
