"use client";

import Link from "next/link";
import { Plus } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// Only built things are listed; invoice, agreement and payment shortcuts are added as those screens are built.
const ITEMS = [
  { label: "New invoice", href: "/admin/invoices/new" },
  { label: "New agreement", href: "/admin/agreements/new" },
  { label: "New client", href: "/admin/clients/new" },
  { label: "New product", href: "/admin/products/new" },
];

export function QuickCreate() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Create"
        className="grid size-9 place-items-center rounded-sm bg-lime-400 text-brand-900 outline-none focus-visible:ring-2 focus-visible:ring-lime-200 pointer-coarse:size-10"
      >
        <Plus className="size-5" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {ITEMS.map((item) => (
          <DropdownMenuItem key={item.href} render={<Link href={item.href} />}>
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
