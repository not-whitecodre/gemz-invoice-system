import Image from "next/image";
import { cn } from "@/lib/utils";

type LogoProps = {
  /** Show the "Software Innovative" line under the name. */
  tagline?: boolean;
  /** Light text for use on the dark top bar. */
  onDark?: boolean;
  className?: string;
};

// The real Gemz mark plus a live-text wordmark, matching the Gemz site. No hover effects.
export function Logo({ tagline = true, onDark = false, className }: LogoProps) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <Image
        src="/brand/gemz-icon-transparent.png"
        alt=""
        width={1024}
        height={1024}
        sizes="40px"
        priority
        className="size-9 shrink-0 object-contain"
      />
      <span className="flex flex-col">
        <span className={cn("font-heading text-lg leading-none font-semibold tracking-tight", onDark ? "text-chrome-foreground" : "text-ink")}>
          Gemz
        </span>
        {tagline && (
          <span
            className={cn(
              "mt-1 text-[0.58rem] leading-none font-medium tracking-[0.28em] whitespace-nowrap uppercase",
              onDark ? "text-chrome-muted" : "text-muted-foreground",
            )}
          >
            Software Innovative
          </span>
        )}
      </span>
    </span>
  );
}
