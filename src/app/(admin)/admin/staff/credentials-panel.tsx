"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/panel";
import { Button } from "@/components/ui/button";

/** Shows a temporary password once. It is only ever held in this component's state: it is not stored anywhere readable. */
export function CredentialsPanel({ name, email, tempPassword, loginUrl, title = "Temporary password" }: { name: string; email?: string; tempPassword: string; loginUrl: string; title?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(tempPassword);
      setCopied(true);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy. Select the password and copy it by hand.");
    }
  }

  return (
    <Panel title={title}>
      <p role="status" className="mb-3 rounded-md border border-warning-line bg-warning-soft px-3 py-2 text-sm text-warning">
        Copy this now and send it to {name} privately. It is shown once and can&apos;t be looked up again. If it&apos;s lost, reset the password.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 rounded-md border border-line bg-sunken px-3 py-2 font-mono text-base tracking-wide break-all select-all">{tempPassword}</code>
        <Button type="button" variant="outline" onClick={copy}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        {email ? <>Sign in at <span className="break-all text-ink">{loginUrl}</span> with <span className="break-all text-ink">{email}</span>. </> : <>Sign in at <span className="break-all text-ink">{loginUrl}</span>. </>}
        They will be asked to choose their own password straight away.
      </p>
    </Panel>
  );
}
