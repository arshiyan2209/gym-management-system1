import { useState } from "react";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { Button } from "@/ui";
import { call, type Gym } from "../auth/client";
import { coaching, type CoachCommand } from "./contract";
export default function Coaching({
  gym,
  code,
  archived = false,
}: {
  gym: Gym;
  code: string;
  archived?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <details
      className="team card"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>Coaching & freeze requests · {code}</summary>
      {open && <Panel gym={gym} code={code} archived={archived} />}
    </details>
  );
}
function Panel({
  gym,
  code,
  archived,
}: {
  gym: Gym;
  code: string;
  archived: boolean;
}) {
  const owner = gym.role === "owner",
    trainer = gym.role === "trainer";
  const cache = useQueryClient();
  const [kind, choose] = useState<"progress" | "workout" | "diet">("progress");
  const rpc = (command: CoachCommand) =>
    call("gymos_coach", {
      p_gym: gym.gymId,
      p_branch: gym.branchId,
      p_data: { code, ...command },
    });
  const q = useQuery({
    queryKey: ["coach", gym.gymId, gym.branchId, gym.role, code],
    queryFn: async () => coaching.parse(await rpc({ action: "read" })),
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchInterval: 30000,
  });
  const write = useMutation({
    mutationFn: rpc,
    networkMode: "always",
    gcTime: 0,
    onSuccess: async () => {
      await cache.invalidateQueries();
      write.reset();
    },
  });
  if (q.isError || q.isPaused)
    return <p role="alert">Connect and check access to view records.</p>;
  const data = q.data;
  if (!data) return <p>Loading records…</p>;
  const pending = data.records.find((r) => r.decision === "pending");
  return (
    <section className="whitespace-normal">
      <p>
        {gym.timezone} · Online only. Record a freeze request on the member’s
        behalf for an active membership. Approval freezes it today.
      </p>
      {!archived &&
        (!pending ? (
          <Button
            disabled={write.isPending}
            onClick={() => write.mutate({ action: "request" })}
          >
            Request freeze
          </Button>
        ) : (
          !trainer && (
            <div className="actions">
              <Button
                disabled={write.isPending}
                onClick={() =>
                  write.mutate({ action: "approve", id: pending.id })
                }
              >
                Approve freeze
              </Button>
              <Button
                variant="outline"
                disabled={write.isPending}
                onClick={() =>
                  write.mutate({ action: "decline", id: pending.id })
                }
              >
                Decline
              </Button>
            </div>
          )
        ))}
      {owner &&
        (!data.consent ? (
          !archived && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                write.mutate({ action: "consent", confirmed: true });
              }}
            >
              <label>
                <input type="checkbox" required /> Member explicitly agreed to
                optional progress, measurements and plans shared with the owner
                and assigned trainer. Consent can be withdrawn at any time.
              </label>
              <Button type="submit" disabled={write.isPending}>
                Record consent
              </Button>
            </form>
          )
        ) : (
          <Button
            variant="outline"
            disabled={write.isPending}
            onClick={() => {
              if (
                window.confirm(
                  "Permanently delete coaching records and withdraw consent? Freeze and session history will remain.",
                )
              )
                write.mutate({ action: "withdraw" });
            }}
          >
            Withdraw and delete coaching data
          </Button>
        ))}
      {trainer && !data.consent && (
        <p>Coaching requires member consent recorded by the owner.</p>
      )}
      {data.consent && !archived && (
        <form
          key={kind}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              f = new FormData(form);
            try {
              await write.mutateAsync({
                action: kind,
                body: String(f.get("body")).trim(),
                kg: f.get("kg") ? Number(f.get("kg")) : undefined,
                waist: f.get("waist") ? Number(f.get("waist")) : undefined,
              });
              form.reset();
            } catch {
              /* Render the mutation error below. */
            }
          }}
        >
          {trainer && (
            <label>
              Record type
              <select
                value={kind}
                onChange={(e) => choose(e.target.value as typeof kind)}
              >
                <option value="progress">Progress</option>
                <option value="workout">Workout plan</option>
                <option value="diet">Diet plan</option>
              </select>
            </label>
          )}
          <label>
            Coaching entry
            <textarea
              className="block border rounded p-2 max-w-full"
              name="body"
              required={kind !== "progress"}
              maxLength={1500}
              placeholder="Only necessary details"
            />
          </label>
          {kind === "progress" && (
            <>
              <label>
                Weight (kg, optional)
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="600"
                  name="kg"
                />
              </label>
              <label>
                Waist (cm, optional)
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="400"
                  name="waist"
                />
              </label>
            </>
          )}
          <Button type="submit" disabled={write.isPending}>
            Save entry
          </Button>
        </form>
      )}
      {write.isError && (
        <p role="alert">
          Unable to save. Check consent, entries and active membership.
        </p>
      )}
      <h3>History</h3>
      {data.records.map((r) => (
        <p className="whitespace-pre-wrap" key={r.id}>
          {r.date.replace("T", " ").slice(0, 16)} · {r.kind}{" "}
          {r.decision && r.decision + " " + r.updated.slice(0, 10)} {r.body}{" "}
          {r.kg && r.kg + " kg"} {r.waist && "Waist " + r.waist + " cm"}
        </p>
      ))}
      <h3>Personal training history</h3>
      {!data.sessions.length && <p>No past sessions</p>}
      {data.sessions.map((s, i) => (
        <p key={i}>
          {s.start.replace("T", " ")} – {s.end.slice(11)} ·{" "}
          {s.cancelled ? "Cancelled" : "Scheduled"}
        </p>
      ))}
    </section>
  );
}
