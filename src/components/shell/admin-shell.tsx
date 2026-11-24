"use client";

import { useState, type ReactNode } from "react";
import { Menu, Plus } from "lucide-react";
import { Logo } from "@/components/brand-mark";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { SidebarNav } from "./sidebar-nav";
import { ThemeToggle } from "./theme-toggle";

type Props = {
  name: string;
  roleLabel: string;
  isAdmin: boolean;
  signOutAction: () => Promise<void>;
  children: ReactNode;
};

// Zoho-style frame: dark top bar across the top, light sidebar on the left (a drawer below 1024px), content right.
export function AdminShell({ name, roleLabel, isAdmin, signOutAction, children }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-chrome-line bg-chrome px-3 text-chrome-foreground">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Open menu"
          className="text-chrome-foreground hover:bg-chrome-line hover:text-white lg:hidden"
          onClick={() => setOpen(true)}
        >
          <Menu className="size-5" aria-hidden />
        </Button>
        <Logo onDark tagline={false} className="lg:w-56" />
        <div className="ml-auto flex items-center gap-1.5">
          <span className="grid size-8 place-items-center rounded-sm bg-lime-400 text-brand-900" title="Create">
            <Plus className="size-5" aria-hidden />
            <span className="sr-only">Create</span>
          </span>
          <ThemeToggle />
          <div className="hidden min-w-0 flex-col items-end leading-tight sm:flex">
            <span className="max-w-40 truncate text-sm font-medium">{name}</span>
            <span className="text-[0.7rem] text-chrome-muted">{roleLabel}</span>
          </div>
          <form action={signOutAction}>
            <Button type="submit" variant="ghost" size="sm" className="text-chrome-foreground hover:bg-chrome-line hover:text-white">
              Sign out
            </Button>
          </form>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-64 shrink-0 overflow-y-auto border-r border-line bg-sidebar lg:block">
          <SidebarNav isAdmin={isAdmin} />
        </aside>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <div className="border-b border-line p-4">
              <Logo />
            </div>
            <SidebarNav isAdmin={isAdmin} onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
        <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-6">{children}</main>
      </div>
    </div>
  );
}
