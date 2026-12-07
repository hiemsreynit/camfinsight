import "server-only";

import { notFound } from "./http";
import type { Router } from "./router";
import { type DemoDb, domainState } from "./store";
import { isoNow, newId } from "./util";

/**
 * Background AI jobs (`GET /ai/jobs/{id}`): a handler starts one with its finished result, and polling shows it
 * `running` for a moment, then `succeeded`. That keeps the app's progress states visible in the demo.
 */

type Job = { job_id: string; kind: string; created_at: string; readyAt: number; result: unknown; cancelled: boolean };

const jobs = (db: DemoDb) => domainState(db, "core:jobs", () => new Map<string, Job>());

export function startJob(db: DemoDb, kind: string, result: unknown, delayMs = 1600) {
  const job: Job = { job_id: newId(), kind, created_at: isoNow(), readyAt: Date.now() + delayMs, result, cancelled: false };
  jobs(db).set(job.job_id, job);
  return { job_id: job.job_id, status: "pending", poll_url: `/api/v1/ai/jobs/${job.job_id}` };
}

export function registerJobs(r: Router) {
  r.get("/ai/jobs/:jobId", ({ db, params }) => {
    const job = jobs(db).get(params.jobId);
    if (!job) throw notFound("Job");
    const status = job.cancelled ? "cancelled" : Date.now() >= job.readyAt ? "succeeded" : "running";
    return {
      job_id: job.job_id,
      kind: job.kind,
      status,
      created_at: job.created_at,
      result: status === "succeeded" ? job.result : null,
      error: null,
    };
  });
  r.delete("/ai/jobs/:jobId", ({ db, params }) => {
    const job = jobs(db).get(params.jobId);
    if (job) job.cancelled = true;
    return null;
  });
}
