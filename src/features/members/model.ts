import { z } from "zod";
import Papa from "papaparse";
const phone = z
  .string()
  .trim()
  .transform((value) => value.replace(/[ ()-]/g, ""))
  .transform((v) => (/^\d{10}$/.test(v) ? "+91" + v : v))
  .pipe(
    z
      .string()
      .regex(
        /^\+[1-9]\d{6,14}$/,
        "Enter a 10-digit Indian phone or include the country code.",
      ),
  );
export const formSchema = (today: string) =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(1, "Enter the member’s full name.")
        .max(120)
        .regex(/^[^\p{Cc}]+$/u),
      phone,
      email: z.union([z.literal(""), z.email().max(254)]).default(""),
      joined: z.iso
        .date()
        .refine(
          (v) => v >= "1900-01-01" && v <= today,
          "Choose a joining date up to today.",
        ),
      birth: z.union([z.literal(""), z.iso.date()]).default(""),
      emergency: z.union([z.literal(""), phone]).default(""),
      trainer: z.union([z.literal(""), z.uuid()]).optional(),
      notes: z.string().trim().max(2000).optional(),
      whatsapp: z.boolean().default(false),
      sms: z.boolean().default(false),
    })
    .refine(
      (v) => !v.birth || (v.birth >= "1900-01-01" && v.birth <= v.joined),
      { message: "Birth date must be on or before joining.", path: ["birth"] },
    );
const fields = [
  "name",
  "phone",
  "joined",
  "email",
  "birth",
  "emergency",
  "whatsapp",
  "sms",
];
export const example = fields.join(",") + "\r\n";
export function parseMembers(text: string, today: string) {
  const parsed = Papa.parse<string[]>(text, {
    skipEmptyLines: "greedy",
    delimiter: ",",
  });
  const [headers, ...rows] = parsed.data;
  if (
    parsed.errors.length ||
    !headers ||
    !rows.length ||
    rows.length > 100 ||
    new Set(headers).size !== headers.length ||
    headers.some((x) => !fields.includes(x)) ||
    fields.slice(0, 3).some((x) => !headers.includes(x))
  )
    throw Error(
      "Check the headers and quoting. Use 1–100 member rows from the template.",
    );
  const seen = new Set<string>();
  const schema = formSchema(today);
  return rows.map((cells, i) => {
    const input = Object.fromEntries(
      headers.map((k, j) => [k, cells[j]?.trim() ?? ""]),
    );
    const issue = (reason: string) => ({
      row: i + 2,
      reason,
      name: input.name,
      phone: input.phone,
    });
    if (cells.length !== headers.length) return issue("Wrong column count");
    for (const key of ["sms", "whatsapp"]) {
      if (!["", "true", "false"].includes(input[key] ?? ""))
        return issue("Use true or false for " + key);
    }
    const result = schema.safeParse({
      ...input,
      sms: input.sms === "true",
      whatsapp: input.whatsapp === "true",
    });
    if (!result.success)
      return issue(
        result.error.issues
          .map((e) => e.path.join(".") + ": " + e.message)
          .join(" · "),
      );
    const contacts = [
      result.data.phone,
      result.data.email.toLowerCase(),
    ].filter(Boolean);
    if (contacts.some((c) => seen.has(c)))
      return issue("Duplicate contact in CSV");
    contacts.forEach((c) => seen.add(c));
    return { ...issue(""), data: result.data, phone: result.data.phone };
  });
}
export function exportMembers(rows: string[][]) {
  return Papa.unparse(
    {
      fields: ["Member ID", "Name", "Phone", "Email", "Joined", "Status"],
      data: rows,
    },
    { escapeFormulae: /^[\s\uFEFF]*[=+@\-\t\r\n]/ },
  );
}
export const member = z.object({
  id: z.uuid().optional(),
  version: z.number().optional(),
  name: z.string(),
  code: z.string(),
  status: z.string(),
  phone: z.string().nullish(),
  email: z.string().nullish(),
  joined: z.string().optional(),
  birth: z.string().nullish(),
  emergency: z.string().nullish(),
  notes: z.string().nullish(),
  trainer: z.string().nullish(),
  sms: z.boolean().optional(),
  whatsapp: z.boolean().optional(),
});
export const directory = z.object({
  items: z.array(member),
  total: z.number(),
  today: z.iso.date(),
  trainers: z.array(z.object({ id: z.uuid(), name: z.string() })),
});
export type Directory = z.infer<typeof directory>;
export type Member = z.infer<typeof member>;
