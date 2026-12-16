import { cn } from "@/lib/utils";

export type Tone = "success" | "info" | "warning" | "overdue" | "danger" | "neutral";

const TONE: Record<Tone, string> = {
  success: "border-success-line bg-success-soft text-success",
  info: "border-info-line bg-info-soft text-info",
  warning: "border-warning-line bg-warning-soft text-warning",
  overdue: "border-overdue-line bg-overdue-soft text-overdue",
  danger: "border-danger-line bg-danger-soft text-danger",
  neutral: "border-neutral-line bg-neutral-soft text-neutral",
};

export function StatusBadge({ tone, children, strike }: { tone: Tone; children: React.ReactNode; strike?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-sm border px-1.5 text-[0.7rem] font-semibold tracking-wide uppercase",
        TONE[tone],
        strike && "line-through",
      )}
    >
      {children}
    </span>
  );
}

const INVOICE: Record<string, { label: string; tone: Tone; strike?: boolean }> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  SENT: { label: "Sent", tone: "info" },
  PARTLY_PAID: { label: "Partly paid", tone: "warning" },
  PAID: { label: "Paid", tone: "success" },
  OVERDUE: { label: "Overdue", tone: "overdue" },
  VOID: { label: "Void", tone: "neutral", strike: true },
};

export function InvoiceStatusBadge({ status }: { status: keyof typeof INVOICE | string }) {
  const entry = INVOICE[status] ?? INVOICE.DRAFT;
  return (
    <StatusBadge tone={entry.tone} strike={entry.strike}>
      {entry.label}
    </StatusBadge>
  );
}

const AGREEMENT: Record<string, { label: string; tone: Tone }> = {
  ACTIVE: { label: "Active", tone: "success" },
  PAUSED: { label: "Paused", tone: "warning" },
  ENDED: { label: "Ended", tone: "neutral" },
};

export function AgreementStatusBadge({ status }: { status: string }) {
  const entry = AGREEMENT[status] ?? AGREEMENT.ENDED;
  return <StatusBadge tone={entry.tone}>{entry.label}</StatusBadge>;
}
