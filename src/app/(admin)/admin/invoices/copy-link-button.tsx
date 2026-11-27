"use client";

import { Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Copies the public invoice link. If the browser blocks the clipboard, the link is shown to copy by hand. */
export function CopyLinkButton({ url }: { url: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.message("Copy this link", { description: url, duration: 12000 });
    }
  }
  return (
    <Button type="button" variant="outline" onClick={copy}>
      <Link2 aria-hidden /> Copy link
    </Button>
  );
}
