// Redacted, process-local signal for operator-assisted diagnostics. Never serialize the underlying error.
let remaining = 10;
export function monitor(kind: "window" | "promise" | "render") {
  if (remaining > 0) {
    remaining--;
    console.error("[GymOS]", kind, "failure");
  }
}
export function installMonitor() {
  window.addEventListener("error", () => monitor("window"));
  window.addEventListener("unhandledrejection", () => monitor("promise"));
}
