import "server-only";

import { api } from "./client";

/** The signed-in user's dashboard layout as identity-service keeps it (`users.dashboard_layout`) */
export type DashboardLayoutData = { cards: string[]; hidden: string[] };

const PATH = "/users/me/dashboard-layout";

/** `null` when nothing is saved: the dashboard shows its default layout */
export const getDashboardLayout = () => api<DashboardLayoutData | null>(PATH);

export const saveDashboardLayout = (layout: DashboardLayoutData) => api<DashboardLayoutData>(PATH, { method: "PUT", body: layout });

/** Back to the default layout */
export const resetDashboardLayout = () => api<null>(PATH, { method: "DELETE" });
