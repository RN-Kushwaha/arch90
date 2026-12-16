import type { AIAction } from "@/features/ai/contracts";

export async function aiRequest<T>(query = "", input?: AIAction, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/ai" + query, {
    method: input ? "POST" : "GET",
    headers: input ? { "Content-Type": "application/json" } : undefined,
    body: input ? JSON.stringify(input) : undefined,
    signal,
    cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "The AI request failed.");
  return data;
}
