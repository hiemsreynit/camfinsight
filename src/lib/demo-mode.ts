/**
 * Demo mode (DEMO_MODE=1): the app runs with no backend, on sample data answered by `src/demo` (see .claude/docs/DEMO.md).
 * Read on the server only; pages pass the flag down to client components.
 */
export const isDemoMode = (): boolean => /^(1|true|yes|on)$/i.test((process.env.DEMO_MODE ?? "").trim());

/** The published demo sign-ins: shown on the sign-in page, and the accounts the demo backend knows. */
export const DEMO_PASSWORD = "Demo1234!";
export const DEMO_ACCOUNTS = {
  owner: { email: "owner@demo.camfinsight.app", name: "Dara Sok" },
  manager: { email: "manager@demo.camfinsight.app", name: "Vanna Chea" },
} as const;
