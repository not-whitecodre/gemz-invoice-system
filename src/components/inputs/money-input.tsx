"use client";

import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const SYMBOL: Record<string, string> = { NGN: "₦", USD: "$", GBP: "£", EUR: "€" };

/** Keeps digits and at most one dot, and at most `decimals` places. Everything else is dropped as it is typed. */
export function cleanAmount(raw: string, decimals = 2, allowNegative = false): string {
  const negative = allowNegative && raw.trimStart().startsWith("-");
  const stripped = (negative ? "-" : "") + raw.replace(/[^\d.]/g, "");
  const [whole, ...rest] = stripped.split(".");
  if (rest.length === 0) return whole;
  return `${whole}.${rest.join("").slice(0, decimals)}`;
}

function group(value: string): string {
  if (!value) return "";
  const [whole, frac] = value.split(".");
  const grouped = (whole || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac !== undefined ? `${grouped}.${frac}` : grouped;
}

type Props = Omit<ComponentProps<typeof Input>, "value" | "onChange" | "type" | "inputMode"> & {
  /** The amount as a plain string like "1500000.50" (never a float). */
  value: string;
  onValueChange: (value: string) => void;
  currency: string;
  decimals?: number;
  /** A leading minus is kept (for a discount line). Off for payments and prices, which are never negative. */
  allowNegative?: boolean;
};

/**
 * Money field. The value you get back is always a clean decimal string; while it is not focused it shows thousands
 * separators and two decimals. The number pad opens on phones.
 */
export function MoneyInput({ value, onValueChange, currency, decimals = 2, allowNegative = false, className, onBlur, onFocus, ...props }: Props) {
  const [focused, setFocused] = useState(false);
  const shown = focused ? value : value && value !== "-" && !value.endsWith(".") ? group(Number(value).toFixed(decimals)) : group(value);

  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-2.5 grid place-items-center text-sm text-muted-foreground" aria-hidden>
        {SYMBOL[currency] ?? currency}
      </span>
      <Input
        {...props}
        inputMode="decimal"
        autoComplete="off"
        value={shown}
        onChange={(e) => onValueChange(cleanAmount(e.target.value, decimals, allowNegative))}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        className={cn("num pl-7 text-right", className)}
      />
    </div>
  );
}
