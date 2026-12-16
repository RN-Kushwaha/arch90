import { Layers3, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { canAccessStudyData } from "@/lib/auth/access";
import { enterLocalWorkspace } from "@/lib/auth/workspace-actions";
import { localDevelopmentAccess, googleLoginConfigured } from "@/lib/auth/config";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (await canAccessStudyData()) redirect("/assessment");
  const { error } = await searchParams;
  return (
    <main
      className="workspace-login"
    >
      <Layers3 size={32} aria-hidden="true" />
      <h1>Sign in to Arch90</h1>
      <p className="muted">
        {localDevelopmentAccess() ? "Reopen your local study workspace." : "Use the Google account approved for this study workspace."}
      </p>
      {error && (
        <p role="alert">
          Sign-in failed. Check that you selected the approved Google account.
        </p>
      )}
      {localDevelopmentAccess() && (
        <form action={enterLocalWorkspace}>
          <Button type="submit"><LogIn aria-hidden="true" /> Open local workspace</Button>
        </form>
      )}
      {googleLoginConfigured() ? (
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: "/assessment" });
          }}
        >
          <Button type="submit">
            <LogIn aria-hidden="true" />
            Continue with Google
          </Button>
        </form>
      ) : !localDevelopmentAccess() && (
        <p role="status">Google sign-in is awaiting configuration.</p>
      )}
    </main>
  );
}
