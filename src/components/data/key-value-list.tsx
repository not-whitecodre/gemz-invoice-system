import type { ReactNode } from "react";

export function KeyValueList({ items }: { items: { label: string; value: ReactNode }[] }) {
  const shown = items.filter((i) => i.value !== null && i.value !== undefined && i.value !== "");
  if (shown.length === 0) return <p className="text-sm text-muted-foreground">Nothing recorded yet.</p>;
  return (
    <dl>
      {shown.map((i) => (
        <div key={i.label} className="grid grid-cols-1 gap-0.5 border-b border-line py-2 text-sm last:border-b-0 sm:grid-cols-[9rem_1fr] sm:gap-2">
          <dt className="text-muted-foreground">{i.label}</dt>
          <dd className="min-w-0 break-words text-ink">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
