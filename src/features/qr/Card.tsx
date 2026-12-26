import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Confirm } from "@/ui";
import type { Gym } from "../auth/client";
import { request, results } from "./model";
import "./print.css";

async function cardImage(token: string, code: string, expires: string) {
  const { toCanvas } = await import("qrcode");
  const qr = await toCanvas(token, {
    errorCorrectionLevel: "M",
    margin: 4,
    scale: 12,
  });
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 880;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 720, 880);
  ctx.fillStyle = "#153443";
  ctx.textAlign = "center";
  ctx.font = "bold 40px sans-serif";
  ctx.fillText("GymOS  /  Member pass", 360, 85);
  ctx.drawImage(qr, (720 - qr.width) / 2, 120);
  ctx.font = "bold 36px monospace";
  ctx.fillText(code, 360, 740, 650);
  ctx.font = "26px sans-serif";
  ctx.fillText("Valid until " + expires, 360, 810, 680);
  return canvas.toDataURL("image/png");
}
export function Card({
  gym,
  member,
  code,
}: {
  gym: Gym;
  member: string;
  code: string;
}) {
  const [image, setImage] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, isError, refetch } = useQuery({
    queryKey: ["qr-status", gym.gymId, gym.branchId, member, gym.role],
    queryFn: () => request(gym, { action: "status", member }),
    retry: false,
    gcTime: 0,
  });
  const [issued, setIssued] = useState<string>();
  const local = (s: string) =>
    new Date(s).toLocaleString("en-IN", { timeZone: gym.timezone }) +
    " " +
    gym.timezone;
  async function change(action: "issue" | "revoke") {
    if (!data || busy) return;
    setBusy(true);
    setImage("");
    setMessage("");
    try {
      const response = await request(gym, {
        action,
        member,
        previous: data.id,
      });
      if (response.token && response.expires && response.id) {
        setIssued(response.id);
        setImage(
          await cardImage(response.token, code, local(response.expires)),
        );
      }
      setMessage(results[response.result]);
    } catch {
      setMessage(
        "Unable to confirm card changes. Check the current status and regenerate if necessary.",
      );
    } finally {
      await refetch();
      setBusy(false);
    }
  }
  return (
    <section className="card editor">
      <h2>Member QR card</h2>
      {isError ? (
        <p role="alert">Card status unavailable. Reload and check access.</p>
      ) : (
        data && (
          <>
            <p>
              {results[data.result]} {data.expires && local(data.expires)}
            </p>
            <p>
              A static card can be copied. Keep it private and replace it if
              lost. Cards are displayed only when issued.
            </p>
            <div className="actions">
              {!data.id ? (
                <Button
                  disabled={busy || data.result !== "none"}
                  onClick={() => change("issue")}
                >
                  Generate QR card
                </Button>
              ) : (
                <>
                  <Confirm
                    trigger={<Button disabled={busy}>Regenerate card</Button>}
                    title="Replace this card?"
                    message="The old QR code will stop working immediately."
                    onConfirm={() => change("issue")}
                  />
                  <Confirm
                    trigger={
                      <Button variant="outline" disabled={busy}>
                        Revoke card
                      </Button>
                    }
                    title="Revoke this card?"
                    message="Every copy of this QR code will stop working."
                    onConfirm={() => change("revoke")}
                  />
                </>
              )}
            </div>
            {message && <p role="status">{message}</p>}
            {image && data.id === issued && data.result === "active" && (
              <>
                <img
                  className="member-pass mx-auto w-full max-w-xs"
                  src={image}
                  alt="GymOS member QR card"
                />
                <div className="actions">
                  <Button asChild>
                    <a href={image} download={"GymOS-" + code + ".png"}>
                      Download card
                    </a>
                  </Button>
                  <Button variant="outline" onClick={() => window.print()}>
                    Print card
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setImage("");
                      setMessage("");
                    }}
                  >
                    Hide card
                  </Button>
                </div>
              </>
            )}
          </>
        )
      )}
    </section>
  );
}
