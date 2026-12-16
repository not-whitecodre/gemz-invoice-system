-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('NONE', 'PERCENT', 'FIXED');

-- AlterTable
ALTER TABLE "Agreement" ADD COLUMN     "autoSend" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "discountType" "DiscountType" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "discountValue" DECIMAL(18,2);

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "periodStart" DATE;

-- CreateTable
CREATE TABLE "AgreementMilestone" (
    "id" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "percent" DECIMAL(5,2),
    "fixedAmount" DECIMAL(18,2),
    "amount" DECIMAL(18,2) NOT NULL,
    "billingDate" DATE NOT NULL,
    "invoiceId" TEXT,

    CONSTRAINT "AgreementMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AgreementMilestone_invoiceId_key" ON "AgreementMilestone"("invoiceId");

-- CreateIndex
CREATE INDEX "AgreementMilestone_agreementId_idx" ON "AgreementMilestone"("agreementId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_agreementId_periodStart_key" ON "Invoice"("agreementId", "periodStart");

-- AddForeignKey
ALTER TABLE "AgreementMilestone" ADD CONSTRAINT "AgreementMilestone_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "Agreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementMilestone" ADD CONSTRAINT "AgreementMilestone_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

