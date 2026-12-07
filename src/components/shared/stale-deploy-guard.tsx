"use client";

import { useEffect } from "react";
import { isStaleDeployError, reloadForNewVersion } from "@/lib/stale-deploy";

/** Catches the "Server Action was not found" error nobody handled (see stale-deploy.ts) and reloads */
export function StaleDeployGuard() {
  useEffect(() => {
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isStaleDeployError(event.reason) && reloadForNewVersion()) event.preventDefault();
    };
    const onError = (event: ErrorEvent) => {
      if (isStaleDeployError(event.error ?? event.message) && reloadForNewVersion()) event.preventDefault();
    };
    window.addEventListener("unhandledrejection", onRejection);
    window.addEventListener("error", onError);
    return () => {
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener("error", onError);
    };
  }, []);
  return null;
}
