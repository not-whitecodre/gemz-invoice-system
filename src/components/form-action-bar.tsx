import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The bar under a long form: the actions on the left, an optional running total on the right (as in Zoho's invoice
 * form). Sticks to the bottom of the screen so Save is always in reach, and wraps on a phone: the total goes on top,
 * the buttons below at full width.
 */
export function FormActionBar({ children, summary, sticky = true }: { children: ReactNode; summary?: ReactNode; sticky?: boolean }) {
  return (
    <div
      className={cn(
        "z-30 flex flex-col-reverse gap-3 border-t border-line bg-paper px-4 py-3 sm:flex-row sm:items-center sm:gap-2",
        sticky && "sticky bottom-0 -mx-4 mt-6 sm:-mx-6 sm:px-6",
      )}
    >
      <div className="flex flex-wrap gap-2 [&>*]:max-sm:flex-1">{children}</div>
      {summary && <div className="num text-sm sm:ml-auto sm:text-right">{summary}</div>}
    </div>
  );
}
