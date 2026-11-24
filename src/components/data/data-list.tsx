import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Amount and count columns are right-aligned. */
  align?: "right";
  /** Text columns (names, emails) wrap instead of forcing the table wider. Short columns (status, date, amount) stay on one line. */
  wrap?: boolean;
};

type Props<T> = {
  rows: T[];
  rowKey: (row: T) => string;
  columns: Column<T>[];
  /** Where the row goes when opened. Makes the whole card (phone) and the first cell (table) a link. */
  href: (row: T) => string;
  /** What a row looks like as a card below 768px. Keep it to three lines. */
  card: (row: T) => ReactNode;
};

/**
 * One list, two layouts. Below 768px every row is a tappable card (no sideways scrolling, nothing hover-only);
 * from 768px it is a table. Server component: the page decides what each row shows.
 */
export function DataList<T>({ rows, rowKey, columns, href, card }: Props<T>) {
  return (
    <>
      <ul className="flex flex-col gap-2 md:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)}>
            <Link
              href={href(row)}
              className="block min-h-11 rounded-lg border border-line bg-paper p-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-surface"
            >
              {card(row)}
            </Link>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-hidden rounded-lg border border-line bg-paper md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-surface text-left text-xs tracking-wide text-muted-foreground uppercase">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn("px-4 py-2.5 font-medium", c.align === "right" && "text-right")}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-line last:border-b-0 hover:bg-surface">
                {columns.map((c, i) => (
                  <td key={c.key} className={cn("px-4 py-2.5 align-top", c.align === "right" && "num text-right", i > 0 && !c.wrap && "whitespace-nowrap")}>
                    {i === 0 ? (
                      <Link href={href(row)} className="block min-w-32 font-medium [overflow-wrap:anywhere] text-brand-700 hover:underline dark:text-brand-300">
                        {c.cell(row)}
                      </Link>
                    ) : c.wrap ? (
                      <span className="block min-w-32 [overflow-wrap:anywhere]">{c.cell(row)}</span>
                    ) : (
                      c.cell(row)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
