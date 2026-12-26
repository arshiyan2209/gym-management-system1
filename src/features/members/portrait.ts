import { z } from "zod";
import type { Gym } from "../../shared/identity";
export function portraitPath(
  scope: Pick<Gym, "gymId" | "branchId">,
  member: unknown,
) {
  return [scope.gymId, scope.branchId, member]
    .map((id) => z.uuid().parse(id))
    .join("/");
}
export function portraitHeaders(
  token?: string,
  version?: number,
): Record<string, string> {
  if (!token?.trim()) throw Error("Session required");
  const headers: Record<string, string> = { Authorization: "Bearer " + token };
  if (version !== undefined)
    headers["X-Member-Version"] = String(z.int().positive().parse(version));
  return headers;
}
