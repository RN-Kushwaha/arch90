import { z } from "genkit";

export const categorySchema = z.enum(["react", "node", "aws", "leadership", "programming"]);
const text = (limit: number) => z.string().trim().min(1).max(limit);

export const draftSchema = z.object({
  type: z.enum(["flashcard", "checklist"]),
  title: z.string().trim().min(10).max(180),
  content: z.string().trim().min(10).max(1800),
  category: categorySchema,
});

export const coachSchema = z.object({
  answer: text(10000),
  drafts: z.array(draftSchema).max(3),
});

export const availabilitySchema = z.object({
  weekdayMinutes: z.number().int().min(0).max(180),
  weekendMinutes: z.number().int().min(0).max(360),
  weeks: z.number().int().min(2).max(12),
});

export const roadmapSchema = z.object({
  focus: text(500),
  weeks: z
    .array(
      z.object({
        title: text(140),
        category: categorySchema,
        drill: text(500),
        deliverable: text(500),
        successCheck: text(300),
      }),
    )
    .min(2)
    .max(12),
});

export const videoSchema = z.object({
  recommendations: z
    .array(
      z.object({
        id: text(200),
        reason: text(350),
        exercise: text(350),
      }),
    )
    .min(1)
    .max(6),
});

export const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: text(12000),
  drafts: z.array(draftSchema).max(3).optional(),
  requestId: z.string().uuid().optional(),
});

export const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("new-chat"), requestId: z.string().uuid() }),
  z.object({
    action: z.literal("chat"),
    id: text(200),
    version: z.number().int().nonnegative(),
    requestId: z.string().uuid(),
    prompt: text(12000),
    mode: z.enum(["chat", "tutor"]),
  }),
  z.object({ action: z.literal("roadmap"), availability: availabilitySchema }),
  z.object({ action: z.literal("videos") }),
  z.object({
    action: z.literal("save-draft"),
    requestId: z.string().uuid(),
    draft: draftSchema,
    draftKey: text(250).optional(),
  }),
]);

export type Message = z.infer<typeof messageSchema>;
export type Draft = z.infer<typeof draftSchema>;
export type Availability = z.infer<typeof availabilitySchema>;
export type Roadmap = z.infer<typeof roadmapSchema>;
export type AIAction = z.infer<typeof actionSchema>;
