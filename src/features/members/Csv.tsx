import { useState } from "react";
import { Button, Table, Toast } from "@/ui";
import { Download } from "lucide-react";
import { list, write, failure } from "./api";
import { example, parseMembers, exportMembers } from "./model";
import type { Gym } from "../auth/client";
function download(content: string, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function Export({
  gym,
  filters,
}: {
  gym: Gym;
  filters: Record<string, unknown>;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    setError("");
    try {
      const rows: string[][] = [];
      const ids = new Set<string>();
      let total: number | undefined;
      for (let page = 1; ; page++) {
        const data = await list(gym, { ...filters, page, export: true });
        total ??= data.total;
        if (!data.items.length || total !== data.total) throw Error();
        for (const m of data.items) {
          if (ids.has(m.code)) throw Error();
          ids.add(m.code);
          rows.push([
            m.code,
            m.name,
            m.phone ?? "",
            m.email ?? "",
            m.joined ?? "",
            m.status,
          ]);
        }
        if (rows.length === total) break;
      }
      download(exportMembers(rows), "members");
    } catch {
      setError("Export failed. Refresh the list and check your permissions.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="outline" disabled={busy} onClick={run}>
        <Download />
        Export CSV
      </Button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function Import({ gym, today }: { gym: Gym; today: string }) {
  const [rows, setRows] = useState<ReturnType<typeof parseMembers>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  async function preview(file?: File) {
    setError("");
    setNotice("");
    setRows([]);
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 250000 || !file.name.toLowerCase().endsWith(".csv"))
        throw Error("Choose a CSV under 250 KB.");
      setRows(parseMembers(await file.text(), today));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read this CSV.");
    } finally {
      setBusy(false);
    }
  }
  async function commit() {
    setBusy(true);
    setError("");
    try {
      await write(
        gym,
        "import",
        rows.map((r) => ("data" in r ? r.data : null)),
      );
      setNotice(rows.length + " members imported.");
      setRows([]);
    } catch (e) {
      setError(failure(e) + " No rows were imported.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card editor">
      <h1>Import members</h1>
      <p>
        Import up to 100 members to {gym.branch}. Use YYYY-MM-DD dates. Name,
        phone and joining date are required. Leave consent blank unless
        explicitly granted. Existing or repeated contacts block the whole
        import.
      </p>
      <Button
        variant="outline"
        onClick={() => download(example, "member-template")}
      >
        Download template
      </Button>
      <label>
        Choose CSV
        <input
          className="field"
          disabled={busy}
          type="file"
          accept=".csv"
          onChange={(e) => {
            void preview(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {notice && <Toast>{notice}</Toast>}
      {!!rows.length && (
        <>
          <h2>Preview · {rows.length} rows</h2>
          <Table
            caption="Import preview"
            columns={["Row", "Name", "Phone", "Validation"]}
            rows={rows.map((r) => [
              r.row,
              r.name,
              r.phone,
              r.reason || "Valid",
            ])}
          />
          <Button
            disabled={busy || rows.some((r) => r.reason)}
            onClick={commit}
          >
            Import validated members
          </Button>
        </>
      )}
    </section>
  );
}
