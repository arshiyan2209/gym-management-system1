import { z } from "zod";
export const contextSchema = z.object({
  userId: z.uuid(),
  profile: z
    .object({
      name: z.string(),
      phone: z.string().nullable(),
      version: z.number(),
    })
    .nullable(),
  contexts: z.array(
    z.object({
      gymId: z.uuid(),
      branchId: z.uuid(),
      collect: z.boolean().optional(),
      qr: z.boolean().optional(),
      analytics: z.boolean().optional(),
      reminders: z.boolean().optional(),
      gym: z.string(),
      branch: z.string(),
      role: z.enum([
        "owner",
        "manager",
        "trainer",
        "authorized",
        "receptionist",
      ]),
      version: z.number(),
      phone: z.string().nullable(),
      address: z.string().nullable(),
      timezone: z.string(),
      currency: z.string(),
    }),
  ),
});
export type Identity = z.infer<typeof contextSchema>;
export type Gym = Identity["contexts"][number];
