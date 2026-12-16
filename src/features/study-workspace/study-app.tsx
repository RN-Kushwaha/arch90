import { auth } from "@/auth";
import { googleLoginConfigured } from "@/lib/auth/config";
import { StudyWorkspace } from "./study-workspace";

export async function StudyApp({ page, slug }: { page: string; slug?: string }) {
  const user = googleLoginConfigured() ? (await auth())?.user : undefined;

  return (
    <StudyWorkspace
      key={JSON.stringify([page, slug])}
      page={page}
      slug={slug}
      account={user?.email ? {
        name: user.name ?? null,
        email: user.email,
        image: user.image ?? null,
      } : null}
    />
  );
}
