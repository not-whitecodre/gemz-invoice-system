import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function Pagination({ page, pages, total, noun, hrefFor }: { page: number; pages: number; total: number; noun: string; hrefFor: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} className={cn(buttonVariants({ variant: "outline" }))}>
          Previous
        </Link>
      ) : (
        <span className="w-20" />
      )}
      <span className="order-last w-full text-center text-muted-foreground sm:order-none sm:w-auto">
        Page {page} of {pages} · {total} {noun}
      </span>
      {page < pages ? (
        <Link href={hrefFor(page + 1)} className={cn(buttonVariants({ variant: "outline" }))}>
          Next
        </Link>
      ) : (
        <span className="w-20" />
      )}
    </nav>
  );
}
