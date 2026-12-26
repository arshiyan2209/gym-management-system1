import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button, Confirm, Loading, Status } from "@/ui";
import { home, type Gym } from "../auth/client";
import { international, provider } from "./provider";
import {
  defaults,
  entry,
  failure,
  kinds,
  labels,
  MessageError,
  overview,
  preview,
  render,
  request,
  statuses,
  type Entry,
  type Kind,
} from "./model";

type Props = { gym: Gym; userId: string; path: string };
function Confirmation({ confirm }: { confirm: () => void }) {
  return (
    <Confirm
      trigger={<Button>I pressed Send</Button>}
      title="Confirm manual sending?"
      message="Only confirm if you pressed Send in WhatsApp for this message. This records your statement, not delivery."
      onConfirm={confirm}
    />
  );
}
function Composer({ gym, userId, path }: Props) {
  const [source, target] = path.split("/");
  const [body, edit] = useState<string>();
  const [record, setRecord] = useState<Entry>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const {
    data,
    isPending,
    isError,
    error: problem,
  } = useQuery({
    queryKey: ["compose", userId, gym.gymId, gym.branchId, path],
    queryFn: async () =>
      preview.parse(await request(gym, { action: "preview", source, target })),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (isPending) return <Loading />;
  if (isError || !data) return <p role="alert">{failure(problem)}</p>;
  const number = international(data.phone);
  if (!number)
    return (
      <p role="alert">
        Invalid phone number. Correct the international number on the member
        profile.
      </p>
    );
  const initial = render(data.template ?? defaults[data.kind], data.vars);
  const text = body ?? initial;
  const finished = record?.state === "sent" || record?.state === "cancelled";
  async function act(action: string) {
    if (!data || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    let tab: Window | null = null;
    try {
      if (action === "launch") {
        tab = window.open("about:blank", "_blank");
        if (!tab)
          throw new MessageError(
            "Pop-up blocked. Allow pop-ups and try again.",
          );
        tab.opener = null;
        const meta = tab.document.createElement("meta");
        meta.name = "referrer";
        meta.content = "no-referrer";
        tab.document.head.append(meta);
      }
      const response = await request(gym, {
        action,
        source,
        target,
        context: data.context,
        id: record?.id,
        version: record?.version,
        body: ["draft", "approve", "launch"].includes(action)
          ? text
          : undefined,
      });
      const result = entry.parse(response);
      if (tab) {
        const channel = provider("clickToChat");
        const handoff = await channel.prepare({
          recipient: (response as { phone: string }).phone,
          message: text,
          requestId: result.id,
        });
        if (handoff.kind !== "manual" || tab.closed)
          throw new MessageError("Tab closed. Check history before retrying.");
        tab.location.replace(handoff.url);
        tab = null;
        setRecord(
          entry.parse(
            await request(gym, {
              action: "opened",
              id: result.id,
              version: result.version,
            }),
          ),
        );
      } else setRecord(result);
    } catch (e) {
      tab?.close();
      setError(failure(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="card editor">
      <h2>{labels[data.kind]}</h2>
      <p>
        {data.vars.member} · +{number.slice(0, 2)}…{number.slice(-4)}
      </p>
      <p>
        {Object.entries(data.vars)
          .filter(([key]) => !["gym", "member"].includes(key))
          .map(([key, v]) => key + " " + v)
          .join(" · ")}
      </p>
      <label>
        Message preview
        <textarea
          className="field"
          style={{ minHeight: 160 }}
          value={text}
          disabled={busy || !!record}
          onChange={(e) => edit(e.target.value)}
          maxLength={1500}
        />
      </label>
      <small>
        {text.length} / 1500 · Message text stays on this screen until handoff.
        Leaving clears unsaved edits. Cancel to rewrite a saved draft.
      </small>
      <p>
        Opening shares the number and message with WhatsApp. Review the
        recipient and press Send yourself. GymOS cannot verify delivery.
      </p>
      {error && <p role="alert">{error}</p>}
      {record && <p role="status">{statuses[record.state]}</p>}
      {record?.state === "opened" && (
        <p>Link handed to the browser. Confirm only after sending.</p>
      )}
      <fieldset disabled={busy} className="actions">
        {!record && (
          <>
            <Button
              disabled={!text.trim() || text.length > 1500}
              onClick={() => act("draft")}
            >
              Save draft
            </Button>
            <Button variant="outline" onClick={() => edit(initial)}>
              Reset text
            </Button>
          </>
        )}
        {record?.state === "draft" && (
          <Button onClick={() => act("approve")}>Approve message</Button>
        )}
        {record?.state === "approved" && (
          <Button onClick={() => act("launch")}>Open WhatsApp</Button>
        )}
        {record?.state === "opened" && (
          <Confirmation confirm={() => act("sent")} />
        )}
        {record && !finished && (
          <Button variant="outline" onClick={() => act("cancel")}>
            Cancel message
          </Button>
        )}
        {record?.state === "cancelled" && (
          <Button onClick={() => setRecord(undefined)}>Edit again</Button>
        )}
      </fieldset>
    </section>
  );
}
function Library({ gym, userId }: Props) {
  const [kind, setKind] = useState<Kind>("welcome");
  const [templates, toggle] = useState(false);
  const [message, notify] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["communications", userId, gym.gymId, gym.branchId],
    queryFn: async () => overview.parse(await request(gym, { action: "read" })),
    gcTime: 0,
    retry: false,
  });
  if (isPending) return <Loading />;
  if (!data || isError)
    return <p role="alert">Unable to load communications.</p>;
  async function save(payload: Record<string, unknown>) {
    if (busy) return;
    setBusy(true);
    notify("");
    try {
      await request(gym, payload);
      await refetch();
      notify("Changes saved.");
    } catch (e) {
      notify(
        payload.action === "template"
          ? "Check the template text and supported variables."
          : failure(e),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      <div className="actions">
        <Button
          variant={!templates ? "primary" : "outline"}
          onClick={() => {
            toggle(false);
            notify("");
          }}
        >
          History
        </Button>
        <Button
          variant={templates ? "primary" : "outline"}
          onClick={() => {
            toggle(true);
            notify("");
          }}
        >
          Templates
        </Button>
      </div>
      {message && <p role="status">{message}</p>}
      {templates ? (
        <form
          className="card editor"
          onSubmit={(e) => {
            e.preventDefault();
            void save({
              action: "template",
              kind,
              body: new FormData(e.currentTarget).get("body"),
            });
          }}
        >
          <h2>Gym templates</h2>
          <p>
            Changes apply to new messages across all branches. Use placeholders
            instead of personal details.
          </p>
          <label>
            Template
            <select
              className="field"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as Kind);
                notify("");
              }}
            >
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {labels[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Template text
            <textarea
              key={kind}
              className="field"
              name="body"
              style={{ minHeight: 180 }}
              maxLength={1000}
              required
              defaultValue={data.templates[kind] ?? defaults[kind]}
            />
          </label>
          <p>
            Available variables · {defaults[kind].match(/\{\w+\}/g)?.join(" ")}
          </p>
          <Button type="submit">Save template</Button>
        </form>
      ) : (
        <>
          <section className="card editor">
            <h2>Manual WhatsApp messages</h2>
            <p>
              Start from a member profile, an unadjusted payment or an approved
              WhatsApp reminder. No automatic messages. Opened means a browser
              handoff only.
            </p>
            <small>
              All pending messages and the latest 100 closed records. Text is
              cleared when you leave the editor. Cancel unfinished drafts here
              before starting over.
            </small>
          </section>
          {!data.items.length && <p>No messages recorded.</p>}
          {data.items.map((i) => (
            <section key={i.id} className="card editor">
              <div className="actions">
                <strong>
                  {i.code} · {labels[i.kind]}
                </strong>
                <Status>{statuses[i.state]}</Status>
              </div>
              <details>
                <summary>Activity</summary>
                {i.history.map((h, n) => (
                  <p key={n}>
                    {new Date(h.at).toLocaleString("en-IN", {
                      timeZone: gym.timezone,
                    })}{" "}
                    · {statuses[h.state]}
                  </p>
                ))}
              </details>
              <div className="actions">
                {i.state === "opened" && (
                  <Confirmation
                    confirm={() =>
                      save({ action: "sent", id: i.id, version: i.version })
                    }
                  />
                )}
                {!["sent", "cancelled"].includes(i.state) && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      save({ action: "cancel", id: i.id, version: i.version })
                    }
                  >
                    Cancel message
                  </Button>
                )}
              </div>
            </section>
          ))}
        </>
      )}
    </fieldset>
  );
}
export default function Messages(props: Props) {
  const { gym, path } = props;
  return (
    <div className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
      <div className="actions">
        <Link className="text-link" to={home(gym)}>
          Branch workspace
        </Link>
        {path && (
          <Link
            className="text-link"
            to={"/g/" + gym.gymId + "/b/" + gym.branchId + "/messages"}
          >
            Communication history
          </Link>
        )}
      </div>
      <h1>{path ? "Review WhatsApp message" : "Communications"}</h1>
      {path ? <Composer {...props} /> : <Library {...props} />}
    </div>
  );
}
