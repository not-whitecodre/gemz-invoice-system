// Client-safe: labels for the PaymentMethod enum, in the order they are offered.
export const PAYMENT_METHODS = ["BANK_TRANSFER", "CARD", "CASH", "CHEQUE", "OTHER"] as const;
export type PaymentMethodKey = (typeof PAYMENT_METHODS)[number];

export const METHOD_LABEL: Record<PaymentMethodKey, string> = {
  BANK_TRANSFER: "Bank transfer",
  CARD: "Card",
  CASH: "Cash",
  CHEQUE: "Cheque",
  OTHER: "Other",
};
