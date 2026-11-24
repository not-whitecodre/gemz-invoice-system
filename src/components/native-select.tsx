import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

// A plain <select> in the app's input style: opens the phone's own picker, which is best at 320px.
export function NativeSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-8 pointer-coarse:h-10 w-full rounded-lg border border-input bg-transparent px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}
