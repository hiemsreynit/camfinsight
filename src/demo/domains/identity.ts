import "server-only";

import { storeUpload } from "../core/files";
import { DemoError, conflict, forbidden, invalid, notFound } from "../core/http";
import type { Ctx, Router } from "../core/router";
import { issueTokens, readToken } from "../core/session";
import { type DemoDb, domainState, dropSandbox, newDb } from "../core/store";
import { DAY_MS, isoNow, newId } from "../core/util";
import { type DemoBranch, type DemoUser, DEMO_PASSWORD, OWNER_EMAIL, MANAGER_EMAIL } from "../seed/core";

/** Sign-in, the signed-in user, the business and its branches and managers (identity- and business-service). */

type IdentityState = {
  transfer: { to_user_id: string; expires_at: string } | null;
};

const identityState = (db: DemoDb) => domainState<IdentityState>(db, "identity", () => ({ transfer: null }));

const DEMO_ONLY = (what: string) =>
  new DemoError(403, "DEMO_READ_ONLY", `${what} isn't available in the demo. Sign in with a demo account instead.`);

const ownerOnly = (ctx: Ctx) => {
  if (ctx.user.role_name !== "BUSINESS_OWNER") throw forbidden("Only the business owner can do this.");
};

const branchName = (db: DemoDb, branchId: string | null) =>
  branchId ? (db.core.branches.find((b) => b.branch_id === branchId)?.branch_name ?? null) : null;

const branchRef = (db: DemoDb, branchId: string | null) =>
  branchId ? { branch_id: branchId, branch_name: branchName(db, branchId) ?? "" } : null;

function me(db: DemoDb, user: DemoUser) {
  const { business } = db.core;
  return {
    user_id: user.user_id,
    user_name: user.user_name,
    email: user.email,
    profile_picture: user.profile_picture,
    role_name: user.role_name,
    business_id: business.business_id,
    branch_id: user.branch_id,
    is_email_verified: true,
    requires_password_change: false,
    language: user.language,
    google_linked: user.google_linked,
    business: { business_id: business.business_id, business_name: business.business_name, deleted_at: business.deleted_at },
  };
}

function profile(db: DemoDb, user: DemoUser) {
  return {
    user_id: user.user_id,
    user_name: user.user_name,
    email: user.email,
    profile_picture: user.profile_picture,
    language: user.language,
    role_name: user.role_name,
    branch: branchRef(db, user.branch_id),
    google_linked: user.google_linked,
  };
}

function managerSummary(db: DemoDb, user: DemoUser) {
  return {
    user_id: user.user_id,
    user_name: user.user_name,
    email: user.email,
    branch: branchRef(db, user.branch_id),
    status: user.manager_status ?? "ACTIVE",
    invited_at: user.invited_at,
    activated_at: user.activated_at,
  };
}

const managers = (db: DemoDb) => db.core.users.filter((u) => u.role_name === "BRANCH_MANAGER" && !u.deleted_at);

function findBranch(db: DemoDb, branchId: string): DemoBranch {
  const branch = db.core.branches.find((b) => b.branch_id === branchId);
  if (!branch) throw notFound("Branch");
  return branch;
}

function findManager(db: DemoDb, userId: string): DemoUser {
  const user = managers(db).find((u) => u.user_id === userId);
  if (!user) throw notFound("Branch manager");
  return user;
}

const branchView = (b: DemoBranch) => ({
  branch_id: b.branch_id,
  branch_name: b.branch_name,
  address: b.address,
  contact_information: b.contact_information,
  is_active: b.is_active,
  is_main_branch: b.is_main_branch,
  created_at: b.created_at,
});

const businessView = (db: DemoDb) => ({ ...db.core.business, logo_url: db.core.business.logo });

/** Reads the `data` JSON part of a multipart business form. */
async function formData(ctx: Ctx): Promise<Record<string, unknown>> {
  const part = ctx.form?.get("data");
  if (!part) return (ctx.body as Record<string, unknown>) ?? {};
  const text = typeof part === "string" ? part : await part.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function register(r: Router) {
  // ---- Session (public) ----
  r.post(
    "/auth/sign-in",
    ({ body }) => {
      const email = String(body?.email ?? "").trim().toLowerCase();
      const password = String(body?.password ?? "");
      // Accounts come from the sample data, so a fresh copy is enough to check them
      const account = newDb().core.users.find((u) => u.email.toLowerCase() === email);
      if (!account || account.password !== password) {
        throw new DemoError(401, "INVALID_CREDENTIALS", `Use ${OWNER_EMAIL} or ${MANAGER_EMAIL} with the password ${DEMO_PASSWORD}.`);
      }
      if (account.manager_status === "PENDING_ACTIVATION") throw new DemoError(403, "ACCOUNT_NOT_ACTIVATED", "This account hasn't been activated yet.");
      if (!account.is_active) throw new DemoError(403, "ACCOUNT_DEACTIVATED", "This account is deactivated.");
      return issueTokens(newId().replace(/-/g, ""), account.user_id);
    },
    { public: true },
  );

  r.post(
    "/auth/refresh",
    ({ body }) => {
      const token = readToken(body?.refresh_token);
      if (!token || token.kind !== "r" || token.expiresAt < Date.now()) throw new DemoError(401, "SESSION_EXPIRED", "Your session has ended.");
      return issueTokens(token.sid, token.userId);
    },
    { public: true },
  );

  r.post(
    "/auth/sign-out",
    ({ body }) => {
      const token = readToken(body?.refresh_token);
      if (token) dropSandbox(token.sid);
      return null;
    },
    { public: true },
  );

  r.post("/auth/sign-up", () => { throw DEMO_ONLY("Creating an account"); }, { public: true });
  r.post("/auth/verify-email", () => { throw DEMO_ONLY("Email verification"); }, { public: true });
  r.post("/auth/verify-email/resend", () => { throw DEMO_ONLY("Email verification"); }, { public: true });
  r.post("/auth/forgot-password", () => { throw DEMO_ONLY("Password reset"); }, { public: true });
  r.post("/auth/reset-password/verify", () => { throw DEMO_ONLY("Password reset"); }, { public: true });
  r.post("/auth/reset-password", () => { throw DEMO_ONLY("Password reset"); }, { public: true });
  r.post("/auth/invitations/:token/accept", () => { throw new DemoError(404, "INVITATION_NOT_FOUND", "This invitation isn't valid in the demo."); }, { public: true });
  r.get("/auth/google/authorization-url", () => { throw DEMO_ONLY("Google sign-in"); }, { public: true });
  r.post("/auth/google/sign-in", () => { throw DEMO_ONLY("Google sign-in"); }, { public: true });

  // ---- The signed-in user ----
  r.get("/auth/me", ({ db, user }) => me(db, user));
  r.get("/users/me", ({ db, user }) => profile(db, user));
  r.put("/users/me", ({ db, user, body }) => {
    const name = String(body?.user_name ?? "").trim();
    if (!name) throw invalid("Enter your name.", { user_name: "Enter your name." });
    user.user_name = name.slice(0, 50);
    if (body?.language === "English" || body?.language === "Khmer") user.language = body.language;
    return profile(db, user);
  });
  r.put("/users/me/profile-picture", async ({ db, user, form }) => {
    const file = form?.get("profile_picture");
    if (!file || typeof file === "string") throw new DemoError(400, "INVALID_PROFILE_PICTURE_FILE", "Choose a picture.");
    if (file.size > 5 * 1024 * 1024) throw new DemoError(400, "PROFILE_PICTURE_TOO_LARGE", "The picture is larger than 5 MB.");
    user.profile_picture = (await storeUpload(db, file)).url;
    return profile(db, user);
  });
  r.delete("/users/me/profile-picture", ({ db, user }) => {
    user.profile_picture = null;
    return profile(db, user);
  });
  r.post("/users/me/email-change", () => { throw DEMO_ONLY("Changing the email address"); });
  r.post("/users/me/email-change/confirm", () => { throw DEMO_ONLY("Changing the email address"); });
  r.post("/auth/change-password", ({ user, sid, body }) => {
    if (body?.current_password !== DEMO_PASSWORD) throw new DemoError(400, "CURRENT_PASSWORD_INCORRECT", "The current password is incorrect.");
    if (body?.new_password === body?.current_password) throw new DemoError(400, "PASSWORD_SAME_AS_CURRENT", "Choose a different password.");
    // The demo accounts keep their published password, so the next visitor can still sign in
    return issueTokens(sid, user.user_id);
  });
  r.post("/auth/google/link", ({ user }) => {
    user.google_linked = true;
    return null;
  });
  r.delete("/auth/google/link", ({ user }) => {
    user.google_linked = false;
    return null;
  });
  r.post("/users/me/telegram/link-code", () => ({
    code: String(Math.floor(100000 + Math.random() * 900000)),
    expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
    bot_url: "https://t.me/",
  }));
  r.get("/users/me/telegram", ({ user }) => ({ linked: user.telegram_linked }));
  r.delete("/users/me/telegram", ({ user }) => {
    user.telegram_linked = false;
    return null;
  });

  // ---- Business ----
  r.post("/businesses", () => { throw new DemoError(409, "BUSINESS_ALREADY_SET_UP", "This account already has a business."); });
  r.get("/businesses/me", ({ db }) => businessView(db));
  r.put("/businesses/me", async (ctx) => {
    ownerOnly(ctx);
    const data = await formData(ctx);
    const { business } = ctx.db.core;
    const name = String(data.business_name ?? "").trim();
    if (!name) throw invalid("Enter the business name.", { business_name: "Enter the business name." });
    const rate = Number(data.exchange_rate);
    if (!Number.isInteger(rate) || rate < 1 || rate > 100_000) throw invalid("Enter a whole number from 1 to 100,000.", { exchange_rate: "Enter a whole number from 1 to 100,000." });
    business.business_name = name;
    business.email = String(data.email ?? business.email);
    business.phone_number = (data.phone_number as string | null) ?? null;
    business.address = (data.address as string | null) ?? null;
    business.country = (data.country as string | null) ?? null;
    business.exchange_rate = rate;
    const logo = ctx.form?.get("logo");
    if (logo && typeof logo !== "string") business.logo = (await storeUpload(ctx.db, logo)).url;
    business.updated_at = isoNow();
    return businessView(ctx.db);
  });
  r.post("/businesses/deletion", (ctx) => {
    ownerOnly(ctx);
    const { business } = ctx.db.core;
    if (String(ctx.body?.business_name ?? "").trim() !== business.business_name) throw invalid("The business name doesn't match.", { business_name: "The business name doesn't match." });
    if (ctx.body?.password !== DEMO_PASSWORD) throw new DemoError(400, "CURRENT_PASSWORD_INCORRECT", "The password is incorrect.");
    business.deleted_at = isoNow();
    return { deleted_at: business.deleted_at, restorable_until: new Date(Date.now() + 30 * DAY_MS).toISOString() };
  });
  r.post("/businesses/restore", (ctx) => {
    ctx.db.core.business.deleted_at = null;
    return { business_id: ctx.db.core.business.business_id };
  });
  r.get("/businesses/ownership-transfer", ({ db }) => {
    const pending = identityState(db).transfer;
    if (!pending) return null;
    const to = db.core.users.find((u) => u.user_id === pending.to_user_id);
    return to ? { to: { user_id: to.user_id, user_name: to.user_name, email: to.email }, expires_at: pending.expires_at } : null;
  });
  r.post("/businesses/ownership-transfer", (ctx) => {
    ownerOnly(ctx);
    if (ctx.body?.password !== DEMO_PASSWORD) throw new DemoError(400, "CURRENT_PASSWORD_INCORRECT", "The password is incorrect.");
    const to = findManager(ctx.db, String(ctx.body?.to_user_id ?? ""));
    if (to.manager_status !== "ACTIVE") throw conflict("MANAGER_NOT_ACTIVE", "Only an active manager can receive the business.");
    const pending = { to_user_id: to.user_id, expires_at: new Date(Date.now() + 7 * DAY_MS).toISOString() };
    identityState(ctx.db).transfer = pending;
    return { to: { user_id: to.user_id, user_name: to.user_name, email: to.email }, expires_at: pending.expires_at };
  });
  r.delete("/businesses/ownership-transfer", ({ db }) => {
    identityState(db).transfer = null;
    return null;
  });
  r.get("/businesses/ownership-transfer/:token", () => { throw notFound("Ownership transfer"); });
  r.post("/businesses/ownership-transfer/:token/accept", () => { throw notFound("Ownership transfer"); });
  r.post("/businesses/ownership-transfer/:token/decline", () => { throw notFound("Ownership transfer"); });

  // ---- Branches ----
  r.get("/branches", ({ db, user, query }) => {
    const status = query.get("status") ?? "all";
    let rows = db.core.branches;
    if (user.role_name === "BRANCH_MANAGER") rows = rows.filter((b) => b.branch_id === user.branch_id);
    if (status === "active") rows = rows.filter((b) => b.is_active);
    if (status === "inactive") rows = rows.filter((b) => !b.is_active);
    return rows.map(branchView);
  });
  r.get("/branches/managers", (ctx) => {
    ownerOnly(ctx);
    return managers(ctx.db).map((u) => managerSummary(ctx.db, u));
  });
  r.get("/branches/:branchId", ({ db, user, params }) => {
    if (user.role_name === "BRANCH_MANAGER" && params.branchId !== user.branch_id) throw forbidden();
    return branchView(findBranch(db, params.branchId));
  });
  r.post("/branches", (ctx) => {
    ownerOnly(ctx);
    const name = String(ctx.body?.branch_name ?? "").trim();
    if (!name) throw invalid("Enter the branch name.", { branch_name: "Enter the branch name." });
    if (ctx.db.core.branches.some((b) => b.branch_name.toLowerCase() === name.toLowerCase())) {
      throw new DemoError(409, "BRANCH_NAME_ALREADY_EXISTS", "A branch with this name already exists.", { branch_name: "A branch with this name already exists." });
    }
    const branch: DemoBranch = {
      branch_id: newId(),
      branch_name: name,
      address: ctx.body?.address ?? null,
      contact_information: ctx.body?.contact_information ?? null,
      is_active: true,
      is_main_branch: false,
      created_at: isoNow(),
    };
    ctx.db.core.branches.push(branch);
    return branchView(branch);
  });
  r.put("/branches/:branchId", (ctx) => {
    ownerOnly(ctx);
    const branch = findBranch(ctx.db, ctx.params.branchId);
    const name = String(ctx.body?.branch_name ?? "").trim();
    if (!name) throw invalid("Enter the branch name.", { branch_name: "Enter the branch name." });
    if (ctx.db.core.branches.some((b) => b !== branch && b.branch_name.toLowerCase() === name.toLowerCase())) {
      throw new DemoError(409, "BRANCH_NAME_ALREADY_EXISTS", "A branch with this name already exists.", { branch_name: "A branch with this name already exists." });
    }
    branch.branch_name = name;
    branch.address = ctx.body?.address ?? null;
    branch.contact_information = ctx.body?.contact_information ?? null;
    return branchView(branch);
  });
  r.post("/branches/:branchId/set-main", (ctx) => {
    ownerOnly(ctx);
    const branch = findBranch(ctx.db, ctx.params.branchId);
    if (!branch.is_active) throw conflict("BRANCH_INACTIVE", "Activate the branch before making it the main branch.");
    for (const b of ctx.db.core.branches) b.is_main_branch = b === branch;
    return branchView(branch);
  });
  r.post("/branches/:branchId/deactivate", (ctx) => {
    ownerOnly(ctx);
    const branch = findBranch(ctx.db, ctx.params.branchId);
    if (branch.is_main_branch) throw conflict("MAIN_BRANCH_CANNOT_BE_DEACTIVATED", "Choose another main branch first.");
    branch.is_active = false;
    return branchView(branch);
  });
  r.post("/branches/:branchId/activate", (ctx) => {
    ownerOnly(ctx);
    const branch = findBranch(ctx.db, ctx.params.branchId);
    branch.is_active = true;
    return branchView(branch);
  });

  // ---- Branch managers ----
  r.post("/branches/managers", (ctx) => {
    ownerOnly(ctx);
    const email = String(ctx.body?.email ?? "").trim().toLowerCase();
    const name = String(ctx.body?.user_name ?? "").trim();
    if (!name || !email) throw invalid("Enter a name and an email.");
    if (ctx.db.core.users.some((u) => u.email.toLowerCase() === email && !u.deleted_at)) {
      throw new DemoError(409, "EMAIL_ALREADY_REGISTERED", "This email already has an account.", { email: "This email already has an account." });
    }
    findBranch(ctx.db, String(ctx.body?.branch_id ?? ""));
    const user: DemoUser = {
      user_id: newId(),
      user_name: name,
      email,
      password: DEMO_PASSWORD,
      role_name: "BRANCH_MANAGER",
      branch_id: String(ctx.body.branch_id),
      business_id: ctx.db.core.business.business_id,
      profile_picture: null,
      language: "English",
      is_active: false,
      manager_status: "PENDING_ACTIVATION",
      invited_at: isoNow(),
      activated_at: null,
      google_linked: false,
      telegram_linked: false,
      deleted_at: null,
    };
    ctx.db.core.users.push(user);
    return managerSummary(ctx.db, user);
  });
  r.put("/branches/managers/:userId/branch", (ctx) => {
    ownerOnly(ctx);
    const user = findManager(ctx.db, ctx.params.userId);
    user.branch_id = findBranch(ctx.db, String(ctx.body?.branch_id ?? "")).branch_id;
    return managerSummary(ctx.db, user);
  });
  r.post("/branches/managers/:userId/resend-invitation", (ctx) => {
    ownerOnly(ctx);
    const user = findManager(ctx.db, ctx.params.userId);
    user.invited_at = isoNow();
    if (user.manager_status === "INVITATION_EXPIRED") user.manager_status = "PENDING_ACTIVATION";
    return { sent: true, expires_at: new Date(Date.now() + 3 * DAY_MS).toISOString() };
  });
  r.post("/branches/managers/:userId/deactivate", (ctx) => {
    ownerOnly(ctx);
    const user = findManager(ctx.db, ctx.params.userId);
    user.is_active = false;
    user.manager_status = "DEACTIVATED";
    return managerSummary(ctx.db, user);
  });
  r.post("/branches/managers/:userId/activate", (ctx) => {
    ownerOnly(ctx);
    const user = findManager(ctx.db, ctx.params.userId);
    user.is_active = true;
    user.manager_status = user.activated_at ? "ACTIVE" : "PENDING_ACTIVATION";
    return managerSummary(ctx.db, user);
  });
  r.delete("/branches/managers/:userId", (ctx) => {
    ownerOnly(ctx);
    const user = findManager(ctx.db, ctx.params.userId);
    if (user.user_id === ctx.user.user_id) throw forbidden();
    user.deleted_at = isoNow();
    return null;
  });
}
