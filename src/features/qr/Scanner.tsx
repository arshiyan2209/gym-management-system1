import { scanCommand } from "./contract";
import { useQuery } from "@tanstack/react-query";
import { eventLabel, readHistory } from "./model";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button, Input } from "@/ui";
import { home, type Gym } from "../auth/client";
import { request, results, type Credential, type Reply } from "./model";
function Camera({ finish }: { finish: (token?: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let ended = false;
    let stream: MediaStream | undefined;
    let controls: { stop: () => void } | undefined;
    const node = video.current!;
    function stop() {
      ended = true;
      controls?.stop();
      stream?.getTracks().forEach((t) => t.stop());
      node.srcObject = null;
    }
    function exit(token?: string) {
      if (!ended) {
        stop();
        finish(token);
      }
    }
    async function start() {
      try {
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        if (ended) return;
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (ended) {
          stop();
          return;
        }
        stream
          .getVideoTracks()
          .forEach((t) => t.addEventListener("ended", () => exit()));
        controls = await new BrowserQRCodeReader().decodeFromStream(
          stream,
          node,
          (result) => {
            if (result) exit(result.getText());
          },
        );
        if (ended) controls.stop();
      } catch {
        exit();
      }
    }
    void start();
    const hide = () => {
      if (document.hidden) exit();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, [finish]);
  return (
    <video
      aria-label="QR camera"
      className="w-full rounded-lg bg-black"
      ref={video}
      muted
      playsInline
      autoPlay
    />
  );
}
function History({ gym }: { gym: Gym }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ["scan-history", gym.gymId, gym.branchId],
    queryFn: () => readHistory(gym),
    gcTime: 0,
    retry: false,
  });
  return (
    <section className="card editor">
      <div className="actions">
        <h2>Recent activity</h2>
        <Button variant="outline" onClick={() => refetch()}>
          Refresh
        </Button>
      </div>
      <p>Latest 50 branch events · {gym.timezone}</p>
      {isError ? (
        <p role="alert">Activity unavailable.</p>
      ) : !data ? (
        <p>Loading…</p>
      ) : !data.length ? (
        <p>No activity yet.</p>
      ) : (
        data.map((e) => (
          <div key={e.id} className="border-t py-3 [overflow-wrap:anywhere]">
            <strong>
              {eventLabel(e.event)} · {e.code ?? "Unknown card"}
            </strong>
            <p>
              {new Date(e.at).toLocaleString("en-IN", {
                timeZone: gym.timezone,
              })}
            </p>
            <small>Staff ID {e.actor}</small>
          </div>
        ))
      )}
    </section>
  );
}
export default function Scanner({ gym }: { gym: Gym }) {
  const [show, setShow] = useState(false);
  const [camera, setCamera] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<Reply>();
  const [error, setError] = useState("");
  const pending = useRef<Credential | null>(null);
  const lock = useRef(false);
  function clear() {
    setShow(false);
    setCamera(false);
    setCode("");
    setError("");
    setReply(undefined);
    pending.current = null;
  }
  async function submit(input: Credential, confirmed?: string) {
    if (lock.current) return;
    clear();
    lock.current = true;
    setBusy(true);
    try {
      const answer = await request(gym, scanCommand(input, confirmed));
      if (answer.result === "ready") pending.current = input;
      setReply(answer);
    } catch {
      setError(
        "Could not verify the request. Check attendance and your connection before retrying.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function finish(token?: string) {
    setCamera(false);
    if (token) void submit({ token });
    else
      setError(
        "Camera unavailable or permission denied. Allow camera access on HTTPS or localhost, or enter the member ID below.",
      );
  }
  return (
    <>
      <div className="actions">
        <Link className="text-link" to={home(gym)}>
          Branch workspace
        </Link>
        <Link
          className="text-link"
          to={"/g/" + gym.gymId + "/b/" + gym.branchId + "/attendance"}
        >
          Attendance
        </Link>
      </div>
      <section className="card editor">
        <small>
          {gym.gym} · {gym.branch}
        </small>
        <h1>Scan attendance</h1>
        {error && <p role="alert">{error}</p>}
        {busy && <p role="status">Checking the register…</p>}
        {reply && (
          <div className="grid gap-3 rounded-xl border p-4">
            <h2>
              {reply.name} {reply.code}
            </h2>
            <p role="status">
              {results[reply.result]} {reply.date}
            </p>
            {reply.result === "ready" && (
              <>
                <p>
                  Cards can be copied. Confirm that the person matches the
                  member above.
                </p>
                <div className="actions">
                  <Button
                    onClick={() =>
                      pending.current && submit(pending.current, reply.code)
                    }
                  >
                    Confirm check-in
                  </Button>
                  <Button variant="outline" onClick={clear}>
                    Cancel
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
        {camera ? (
          <>
            <Camera finish={finish} />
            <Button variant="outline" onClick={clear}>
              Stop camera
            </Button>
          </>
        ) : (
          reply?.result !== "ready" && (
            <>
              <p>
                Hold the member card inside the camera frame. Only the decoded
                credential is submitted.
              </p>
              <Button
                disabled={busy}
                onClick={() => {
                  clear();
                  setCamera(true);
                }}
              >
                Start camera
              </Button>
            </>
          )
        )}
        {reply?.result !== "ready" && (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit({ code: code.trim() });
            }}
          >
            <label>
              Manual member ID
              <Input
                value={code}
                disabled={busy}
                maxLength={32}
                required
                autoComplete="off"
                placeholder="M-…"
                onChange={(e) => {
                  setCamera(false);
                  setCode(e.target.value);
                }}
              />
            </label>
            <Button
              variant="outline"
              disabled={busy || !code.trim()}
              type="submit"
            >
              Find member
            </Button>
          </form>
        )}
      </section>
      {gym.role === "owner" && (
        <>
          <Button variant="outline" onClick={() => setShow(!show)}>
            {show ? "Hide activity" : "Scan history"}
          </Button>
          {show && <History gym={gym} />}
        </>
      )}
    </>
  );
}
