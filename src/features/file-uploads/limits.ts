export const chunkSize = 512 * 1024;
export const maxUpload = 100 * 1024 * 1024;

// Streamed rows are decoded one at a time. Legacy JSON remains separately bounded.
export const maxSnapshotUpload = 512 * 1024 * 1024;
