import { readFile } from "node:fs/promises";
import { join } from "node:path";

const root = join(/* turbopackIgnore: true */ process.cwd(), "node_modules/pdfjs-dist");
const folders = new Set(["cmaps", "standard_fonts", "wasm", "iccs"]);

export async function GET(_request: Request, context: { params: Promise<{ folder: string; name: string }> }) {
  const { folder, name } = await context.params;
  const module = folder === "build" && ["pdf.min.mjs", "pdf.worker.min.mjs"].includes(name);
  if (!module && (!folders.has(folder) || !/^[\w-]+\.(bcmap|pfb|ttf|wasm|js|icc)$/i.test(name))) {
    return new Response(null, { status: 404 });
  }
  try {
    const bytes = await readFile(join(root, folder, name));
    const type = module || name.endsWith(".js") ? "text/javascript"
      : name.endsWith(".wasm") ? "application/wasm" : "application/octet-stream";
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": type, "Cache-Control": "public, max-age=0, must-revalidate" },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
