import "server-only";

import type { Router } from "../core/router";
import { registerNotifications } from "./integrations/notifications";
import { registerPayments } from "./integrations/payments";
import { registerShopify } from "./integrations/shopify";

/** Integrations (Shopify, Bakong KHQR, WeBill365) and in-app notifications. */

export { integrationsState, type IntegrationsState } from "./integrations/state";
export { notificationsState, type NotificationsState, type DemoNotification } from "./integrations/notifications";

export function register(r: Router) {
  registerNotifications(r);
  registerShopify(r);
  registerPayments(r);
}
