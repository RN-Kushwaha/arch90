import { requireApiAccess } from "@/lib/auth/access";
import { InputError } from "@/lib/http/input-error";
import { getStore } from "@/lib/db/store";
import { requireSameOrigin, storePart } from "@/features/file-uploads/chunks";
import { chunkSize } from "@/features/file-uploads/limits";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  const denied = await requireApiAccess();
  if (denied) return denied;
  try {
    requireSameOrigin(request);
    const length = Number(request.headers.get("content-length") || 0);
    if (length < 1 || length > chunkSize)
      throw new InputError("Invalid upload part size.", 413);
    const bytes = Buffer.from(await request.arrayBuffer());
    await storePart(
      getStore(),
      request.headers.get("x-upload-id") ?? "",
      Number(request.headers.get("x-upload-part") ?? -1),
      Number(request.headers.get("x-upload-size") ?? 0),
      bytes,
    );
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof InputError)
      return Response.json({ error: error.message }, { status: error.status });
    return Response.json({ error: "Unable to store upload." }, { status: 500 });
  }
}
