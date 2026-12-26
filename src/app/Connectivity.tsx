import { useEffect, useState } from "react";
type Install = Event & { prompt: () => Promise<void> };
export function Connectivity() {
  const [online, setOnline] = useState(navigator.onLine);
  const [install, setInstall] = useState<Install>();
  const [waiting, setWaiting] = useState<ServiceWorker>();
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    const offer = (event: Event) => {
      event.preventDefault();
      setInstall(event as Install);
    };
    const clear = () => setInstall(undefined);
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", clear);
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((r) => {
          if (r.waiting) setWaiting(r.waiting);
          r.onupdatefound = () => {
            const worker = r.installing;
            if (worker)
              worker.onstatechange = () => {
                if (
                  worker.state === "installed" &&
                  navigator.serviceWorker.controller
                )
                  setWaiting(worker);
              };
          };
        })
        .catch(() => {});
    }
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", clear);
    };
  }, []);
  useEffect(() => {
    const app = document.getElementById("workspace-root");
    if (app) app.inert = !online;
  }, [online]);
  if (!online)
    return (
      <aside
        role="alert"
        className="fixed inset-0 z-[9999] grid place-content-center bg-white text-black p-6"
      >
        <h2>Offline</h2>
        <p>
          Sign-in, records, payments and attendance require internet. No changes
          are queued. Reconnect and check the latest records before retrying.
        </p>
      </aside>
    );
  if (!install && !waiting) return null;
  return (
    <aside className="flex flex-wrap justify-center gap-3 bg-emerald-900 text-white p-2">
      {install && (
        <button
          className="underline"
          onClick={() => {
            void install.prompt();
            setInstall(undefined);
          }}
        >
          Install GymOS
        </button>
      )}
      {waiting && (
        <button
          className="underline"
          onClick={() => {
            if (!window.confirm("Reload GymOS? Save your work first.")) return;
            if (
              waiting.state === "activated" ||
              waiting.state === "redundant"
            ) {
              location.reload();
              return;
            }
            navigator.serviceWorker.addEventListener(
              "controllerchange",
              () => location.reload(),
              { once: true },
            );
            waiting.postMessage("apply-update");
          }}
        >
          Update available · Reload
        </button>
      )}
    </aside>
  );
}
