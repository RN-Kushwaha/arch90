import { chunkSize } from "@/features/file-uploads/limits";

export async function stageUpload(payload: Blob) {
  const id = crypto.randomUUID();
  for (let offset = 0; offset < payload.size; offset += chunkSize) {
    const response = await fetch("/api/uploads", {
      method: "PUT",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Upload-Id": id,
        "X-Upload-Part": String(offset / chunkSize),
        "X-Upload-Size": String(payload.size),
      },
      body: payload.slice(offset, offset + chunkSize),
    });
    if (!response.ok)
      throw new Error("Unable to transfer the upload. Please retry.");
  }
  return id;
}
