import { randomUUID } from "node:crypto";
import { timestamp } from "@/lib/db/sqlite";
import type { Query } from "@/lib/db/store";
import { AsyncLocalStorage } from "node:async_hooks";

const requestDevice = new AsyncLocalStorage<string>();

export function withStudyDevice<T>(request: Request, work: () => T): T {
  const agent = request.headers.get("user-agent") ?? "";
  const device = /iPhone|iPod/i.test(agent) ? "iPhone"
    : /iPad/i.test(agent) ? "iPad"
    : /Android/i.test(agent) ? "Android"
    : /Macintosh/i.test(agent) ? "Mac"
    : /Windows/i.test(agent) ? "Windows"
    : /Linux/i.test(agent) ? "Linux" : "Unknown device";
  return requestDevice.run(device, work);
}

export async function activity(
  db: Query,
  kind: string,
  entity: string,
  detail: unknown,
) {
  const device = requestDevice.getStore();
  if (device) detail = { device, progress: detail };
  await db.run(
    "INSERT INTO activity VALUES (?,?,?,?,?)",
    randomUUID(),
    kind,
    entity,
    typeof detail === "string" ? detail : JSON.stringify(detail),
    timestamp(),
  );
}
