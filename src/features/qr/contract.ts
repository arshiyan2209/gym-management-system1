import { z } from "zod";
export const results = {
  none: "No credential issued.",
  active: "Active card",
  expired: "Card expired. Generate a replacement.",
  issued: "Card issued. Download or print it before leaving this page.",
  revoked: "Card revoked.",
  stale: "Card changed. Reload the member profile before continuing.",
  limited: "Too many requests. Wait one minute and retry.",
  invalid: "Unknown, expired or revoked credential for this branch.",
  ineligible:
    "No eligible attendance today. Check membership, schedule and closures.",
  marked: "Another status is recorded. Ask a manager to review it.",
  locked: "Attendance is finalized. A manager must reopen the register.",
  duplicate: "Already checked in today.",
  ready: "Check the member’s identity before confirming.",
  confirm: "Identity changed. Scan again.",
  checked: "Check-in recorded.",
};
export const response = z.object({
  result: z.enum(
    Object.keys(results) as [keyof typeof results, ...(keyof typeof results)[]],
  ),
  token: z.string().optional(),
  id: z.uuid().nullish(),
  expires: z.string().nullish(),
  code: z.string().optional(),
  name: z.string().optional(),
  date: z.string().optional(),
});
export type Reply = z.infer<typeof response>;
export type Credential = { token: string } | { code: string };
export function scanCommand(input: Credential, confirmed?: string) {
  const credential =
    "token" in input && input.token.length > 256 ? { token: "invalid" } : input;
  return {
    ...credential,
    action: confirmed ? "checkin" : "preview",
    confirmed,
  };
}
