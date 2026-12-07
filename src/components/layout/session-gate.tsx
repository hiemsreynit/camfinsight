import { redirect } from "next/navigation";
import { getMe, type Me } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/gateway";
import { HOME_PATH, isEndedReason, signInAfter } from "@/lib/session/cookies";
import { SessionUserProvider } from "@/lib/session/session-user";
import { SessionLoadError } from "./session-load-error";

export async function requireMe(): Promise<Me | null> {
  try {
    return await getMe();
  } catch (error) {
    if (error instanceof ApiError) {
      if (isEndedReason(error.code)) redirect(signInAfter(error.code));
      if (error.status === 401 || error.status === 403 || error.code === "UNAUTHENTICATED") {
        redirect(signInAfter("SESSION_EXPIRED"));
      }
    }
    return null;
  }
}

export function destinationFor(me: Me): string {
  if (me.business?.deleted_at) return "/restore-business";
  if (!me.is_email_verified) return "/verify-email";
  if (me.requires_password_change) return "/change-password";
  if (!me.business_id) return "/business-setup";
  return HOME_PATH;
}

export async function SessionGate({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  if (me === null) return <SessionLoadError />;
  const target = destinationFor(me);
  if (target !== HOME_PATH) redirect(target);
  return (
    <SessionUserProvider
      value={{
        user: {
          user_id: me.user_id,
          user_name: me.user_name,
          email: me.email,
          role_name: me.role_name,
          branch_id: me.branch_id,
          business_id: me.business_id,
          is_email_verified: me.is_email_verified,
          requires_password_change: me.requires_password_change,
          is_active: true,
          profile_picture: me.profile_picture,
          language: me.language,
        },
        business_name: me.business?.business_name ?? null,
      }}
    >
      {children}
    </SessionUserProvider>
  );
}
