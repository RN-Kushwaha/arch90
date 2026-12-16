import { z } from "zod";

export const categorySchema = z.enum(["react", "node", "aws", "leadership", "programming"]);
export const recordId = z.string().min(1).max(200);
