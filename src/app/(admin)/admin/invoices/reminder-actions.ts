"use server";

import { revalidatePath } from "next/cache";
import { requireBillingEditor } from "@/lib/dal";
import { sendReminderNow } from "@/lib/reminders";

export async function sendReminderAction(invoiceId: string): Promise<{ ok: true; to: string } | { ok: false; error: string }> {
  const session = await requireBillingEditor();
  const result = await sendReminderNow(invoiceId, session.user.id);
  revalidatePath(`/admin/invoices/${invoiceId}`);
  return result.ok ? { ok: true, to: result.to } : { ok: false, error: result.error };
}
