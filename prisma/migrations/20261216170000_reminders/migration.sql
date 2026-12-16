-- AlterTable
ALTER TABLE "InvoiceEmail" ADD COLUMN     "offsetDays" INTEGER;

-- AlterTable
ALTER TABLE "Setting" ADD COLUMN     "reminderBody" TEXT NOT NULL DEFAULT 'Hello {client},

This is a friendly reminder that invoice {number} for {balance} is {timing}.

You can view and download the invoice here:
{link}

If you have already paid, please ignore this message, and thank you.

Kind regards,
{company}',
ADD COLUMN     "reminderSteps" TEXT NOT NULL DEFAULT '-3,0,7,14',
ADD COLUMN     "reminderSubject" TEXT NOT NULL DEFAULT 'Payment reminder: invoice {number}',
ADD COLUMN     "remindersEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "InvoiceEmail_invoiceId_kind_offsetDays_key" ON "InvoiceEmail"("invoiceId", "kind", "offsetDays");

