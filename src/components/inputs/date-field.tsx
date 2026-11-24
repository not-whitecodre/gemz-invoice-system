import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** The browser's own date picker: it is the best date UI on a phone. Value is "YYYY-MM-DD". */
export function DateField({ className, ...props }: Omit<ComponentProps<typeof Input>, "type">) {
  return <Input type="date" className={cn("num min-w-0", className)} {...props} />;
}
