import { z } from "zod";
const text = z.string();
export const coaching = z.object({
  consent: z.boolean(),
  records: z.array(
    z.object({
      id: z.uuid(),
      kind: z.enum(["freeze", "progress", "consent", "workout", "diet"]),
      decision: text.nullable(),
      date: text,
      updated: text,
      body: text.nullable(),
      kg: z.number().nullable(),
      waist: z.number().nullable(),
    }),
  ),
  sessions: z.array(
    z.object({ start: text, end: text, cancelled: z.boolean() }),
  ),
});
export type CoachCommand =
  | { action: "request" | "withdraw" | "read" }
  | { action: "consent"; confirmed: true }
  | { action: "approve" | "decline"; id: string }
  | {
      action: "progress" | "workout" | "diet";
      body: string;
      kg?: number;
      waist?: number;
    };
