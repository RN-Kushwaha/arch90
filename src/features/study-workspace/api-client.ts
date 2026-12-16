import { stageUpload } from "@/features/file-uploads/client";

export class StudyRequestError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function requestStudy<T>(body: Record<string, unknown>): Promise<T> {
  const json = JSON.stringify(body);
  const payload = new Blob([json]);
  const response = await fetch("/api/study", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: payload.size > 1024 * 1024
      ? JSON.stringify({ action: body.action, uploadId: await stageUpload(payload) })
      : json,
  });
  const result = await response.json();
  if (!response.ok) throw new StudyRequestError(result.error, response.status);
  return result;
}
