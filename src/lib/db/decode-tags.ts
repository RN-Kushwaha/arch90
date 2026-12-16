export function decodeTags<T>(rows: unknown[]): T[] {
  return rows.map((row) => {
    const value = row as Record<string, unknown>;
    return {
      ...value,
      ...(typeof value.tags === "string"
        ? { tags: JSON.parse(value.tags) }
        : {}),
    } as T;
  });
}
