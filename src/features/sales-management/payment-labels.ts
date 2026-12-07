import type { PaymentMethod } from "@/lib/types/sales";
import { paymentDialog } from "./content";

export const methodNames: Record<PaymentMethod, string> = {
  CASH: paymentDialog.cash,
  KHQR: paymentDialog.khqr,
  ABA: paymentDialog.aba,
  WING: paymentDialog.wing,
  CARD: paymentDialog.card,
  OTHER: paymentDialog.other,
};
