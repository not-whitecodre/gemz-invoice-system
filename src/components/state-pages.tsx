import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function StateShell({ code, title, children }: { code: string; title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-start gap-3 py-10 sm:py-16">
      <p className="font-mono text-xs tracking-[0.2em] text-muted-foreground uppercase">{code}</p>
      <h1 className="font-heading text-2xl font-semibold text-ink">{title}</h1>
      <div className="flex flex-col gap-4 text-sm text-ink-soft">{children}</div>
    </div>
  );
}

export function NotFoundState({ what = "page", backHref = "/admin", backLabel = "Back to overview" }: { what?: string; backHref?: string; backLabel?: string }) {
  return (
    <StateShell code="404" title={`We couldn't find that ${what}`}>
      <p>It may have been moved, or the link is out of date.</p>
      <Link href={backHref} className={cn(buttonVariants(), "w-fit")}>
        {backLabel}
      </Link>
    </StateShell>
  );
}

export function ForbiddenState() {
  return (
    <StateShell code="403" title="You don't have access to this">
      <p>Your role can view billing records but not change them. Ask an admin if you need more access.</p>
      <Link href="/admin" className={cn(buttonVariants({ variant: "outline" }), "w-fit")}>
        Back to overview
      </Link>
    </StateShell>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  return (
    <StateShell code="Error" title="Something went wrong">
      <p>The page couldn&apos;t load. Nothing you entered was lost on the server. Try again, and if it keeps happening, tell an admin.</p>
      <div className="flex flex-wrap gap-2">
        {onRetry && (
          <button type="button" onClick={onRetry} className={cn(buttonVariants())}>
            Try again
          </button>
        )}
        <Link href="/admin" className={cn(buttonVariants({ variant: "outline" }))}>
          Back to overview
        </Link>
      </div>
    </StateShell>
  );
}
