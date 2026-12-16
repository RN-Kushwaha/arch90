import { hash } from "@/lib/ids";
import type { Material } from "@/features/library/types";
import { materialMetadata } from "@/features/library/material-metadata";
import { publicPdfPaths } from "./public-files";

export function publicBooks(): Material[] {
  const paths: string[] = process.env.NODE_ENV === "production"
    ? JSON.parse(process.env.ARCH90_PUBLIC_PDF_CATALOG ?? "[]") : publicPdfPaths();
  return paths.map((fileUrl) => {
    const name = decodeURIComponent(fileUrl.slice(fileUrl.lastIndexOf("/") + 1, -4));
    return {
      id: "public-pdf-" + hash(fileUrl),
      kind: "book",
      title: name.replace(/[-_]+/g, " ").replace(/\b\p{Ll}/gu, (ch) => ch.toUpperCase()),
      category_id: "aws",
      source: "Public folder",
      content: JSON.stringify({ fileUrl }),
      updated_at: "",
      version: 0,
    };
  });
}

export function includePublicBooks(saved: Material[]) {
  const urls = new Set<string>();
  for (const book of saved) {
    const metadata = materialMetadata(book);
    for (const url of [metadata?.fileUrl, metadata?.localFileUrl]) {
      if (typeof url === "string") {
        try { urls.add(decodeURI(url)); } catch { urls.add(url); }
      }
    }
  }
  return [...saved, ...publicBooks().filter((book) => !urls.has(decodeURI(String(materialMetadata(book).fileUrl))))];
}
