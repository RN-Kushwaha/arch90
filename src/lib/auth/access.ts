import { cookies } from "next/headers";
import { auth } from "@/auth";
import {
  googleLoginConfigured,
  localDevelopmentAccess,
  ownerEmail,
  localLogoutCookie,
} from "./config";

export async function canAccessStudyData() {
  if (localDevelopmentAccess() && !(await cookies()).has(localLogoutCookie)) return true;
  if (!googleLoginConfigured()) return false;
  const session = await auth();
  return session?.user?.email?.toLowerCase() === ownerEmail();
}

export async function requireApiAccess() {
  if (await canAccessStudyData()) return null;
  return Response.json(
    {
      error: localDevelopmentAccess() ? "Open the local workspace to continue." : googleLoginConfigured()
        ? "Sign in with Google to continue."
        : "Google sign-in is not configured.",
    },
    {
      status: localDevelopmentAccess() || googleLoginConfigured() ? 401 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
