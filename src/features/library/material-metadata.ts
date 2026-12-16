import type { Material } from "./types";

export function materialMetadata(material: Material): Record<string, unknown> {
  try {
    return JSON.parse(material.content);
  } catch {
    return {};
  }
}
