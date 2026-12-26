import { portraitPath, portraitHeaders } from "./portrait";
import { useState, useEffect } from "react";
import { Camera, UserRound } from "lucide-react";
import { Button, Confirm } from "@/ui";
import { client, type Gym } from "../auth/client";
import type { Member } from "./model";
const configured =
  import.meta.env.VITE_MEMBER_PHOTO_URL ||
  (import.meta.env.DEV ? "http://127.0.0.1:8787" : "");
const endpoint =
  configured &&
  URL.canParse(configured) &&
  (new URL(configured).protocol === "https:" ||
    (import.meta.env.DEV && configured === "http://127.0.0.1:8787"))
    ? new URL(configured).origin
    : "";
async function compress(file: File) {
  if (
    !["image/png", "image/jpeg"].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw Error("Choose a JPEG or PNG up to 5 MB.");
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 480 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error())),
        "image/jpeg",
        0.82,
      ),
    );
  } finally {
    image.close();
  }
}
export function Photo({ gym, member }: { gym: Gym; member: Member }) {
  const [src, setSrc] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, bump] = useState(0);
  const url = endpoint + "/" + portraitPath(gym, member.id);
  const archived = member.status === "Archived";
  useEffect(() => {
    if (!endpoint || archived) return;
    const controller = new AbortController();
    let src = "";
    async function load() {
      try {
        const session = await client?.auth.getSession();
        const r = await fetch(url, {
          redirect: "error",
          headers: portraitHeaders(session?.data.session?.access_token),
          signal: controller.signal,
          cache: "no-store",
        });
        if (r.status === 404) return;
        if (!r.ok) throw Error();
        const blob = await r.blob();
        if (!controller.signal.aborted) {
          src = URL.createObjectURL(blob);
          setSrc(src);
        }
      } catch {
        if (!controller.signal.aborted) setError("Private photo unavailable.");
      }
    }
    void load();
    return () => {
      controller.abort();
      if (src) URL.revokeObjectURL(src);
      setSrc("");
    };
  }, [url, revision, archived]);
  async function change(file?: File) {
    setBusy(true);
    setError("");
    try {
      const body = file ? await compress(file) : undefined;
      const session = await client?.auth.getSession();
      const r = await fetch(url, {
        redirect: "error",
        method: file ? "PUT" : "DELETE",
        headers: portraitHeaders(
          session?.data.session?.access_token,
          member.version,
        ),
        cache: "no-store",
        body,
      });
      if (!r.ok) throw Error();
      bump((n) => n + 1);
    } catch (e) {
      setError(
        e instanceof Error && e.message.startsWith("Choose")
          ? e.message
          : "Photo change failed. Check the image and refresh before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="photo">
      {src ? (
        <img src={src} alt="Member profile" />
      ) : (
        <span className="avatar">
          <UserRound />
        </span>
      )}
      {!archived && endpoint && (
        <>
          <label className="btn outline-btn">
            <Camera />
            {src ? "Replace photo" : "Add photo"}
            <input
              className="sr-only"
              type="file"
              disabled={busy}
              accept="image/jpeg,image/png"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void change(file);
                e.target.value = "";
              }}
            />
          </label>
          {src && (
            <Confirm
              trigger={
                <Button variant="ghost" disabled={busy}>
                  Delete photo
                </Button>
              }
              title="Delete photo?"
              message="Permanently remove this profile photo?"
              onConfirm={() => void change()}
            />
          )}
        </>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
