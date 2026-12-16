"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { googleLoginConfigured, localDevelopmentAccess, localLogoutCookie } from "./config";

export async function logOutOfWorkspace() {
  if (localDevelopmentAccess()) {
    (await cookies()).set(localLogoutCookie, "1", {
      path: "/", httpOnly: true, sameSite: "lax",
    });
  }
  if (googleLoginConfigured()) await signOut({ redirect: false });
}

export async function enterLocalWorkspace() {
  if (!localDevelopmentAccess()) redirect("/login");
  (await cookies()).delete(localLogoutCookie);
  redirect("/dashboard");
}
