import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * A GET form: the search box plus any filters (children) become URL parameters, so a filtered view can be
 * bookmarked and shared, and the page stays a server component. `hidden` carries parameters that must survive a search.
 */
export function FilterBar({
  action, q, placeholder, hidden, children,
}: { action: string; q: string; placeholder: string; hidden?: Record<string, string>; children?: ReactNode }) {
  return (
    <form action={action} className="mb-4 flex flex-wrap items-center gap-2">
      {Object.entries(hidden ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <div className="relative min-w-0 flex-1 basis-56">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input name="q" defaultValue={q} placeholder={placeholder} aria-label={placeholder} className="pl-8" maxLength={100} />
      </div>
      {children}
      <Button type="submit" variant="outline">
        Search
      </Button>
    </form>
  );
}
