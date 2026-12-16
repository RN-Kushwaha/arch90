import { readdirSync } from "node:fs";
import { join } from "node:path";

// Only filenames enter the catalog. PDF bytes stay in the static file server.
export function publicPdfPaths(root = join(process.cwd(), "public")): string[] {
  function walk(parts: string[]): string[] {
    return readdirSync(join(root, ...parts), { withFileTypes: true }).flatMap((entry) => {
      if (entry.name.startsWith(".")) return [];
      const path = [...parts, entry.name];
      if (entry.isDirectory()) return walk(path);
      return entry.isFile() && /\.pdf$/i.test(entry.name)
        ? ["/" + path.map(encodeURIComponent).join("/")] : [];
    });
  }
  return walk([]).sort();
}
