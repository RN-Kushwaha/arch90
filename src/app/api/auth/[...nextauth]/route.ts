import { handlers } from "@/auth";
import { googleLoginConfigured } from "@/lib/auth/config";

export const runtime = "nodejs";

export async function GET(request: Parameters<typeof handlers.GET>[0]) {
  if (!googleLoginConfigured())
    return new Response("Google sign-in is not configured.", { status: 503 });
  return handlers.GET(request);
}

export async function POST(request: Parameters<typeof handlers.POST>[0]) {
  if (!googleLoginConfigured())
    return new Response("Google sign-in is not configured.", { status: 503 });
  return handlers.POST(request);
}
