import type { PaymentMethod, SaleSource } from "@/lib/types/sales";
import { saleForm, salesPage } from "./content";

export const sourceLabel: Record<SaleSource, string> = {
  WALK_IN: salesPage.walkIn,
  POS: salesPage.pos,
  SHOPIFY: salesPage.shopify,
  WEBILL365: salesPage.webill365,
  FILE_IMPORT: salesPage.fileImport,
};

export const methodText: Record<PaymentMethod, string> = {
  CASH: saleForm.methodCash,
  KHQR: saleForm.methodKhqr,
  ABA: saleForm.methodAba,
  WING: saleForm.methodWing,
  CARD: saleForm.methodCard,
  OTHER: saleForm.methodOther,
};
