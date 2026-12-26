import { useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Button, Input, Loading, Status } from "@/ui";
import { type Gym, home } from "../auth/client";
import { minor } from "../plans/model";
import { rpc, ledger, summary, book, money, methods } from "./model";
import { downloadCsv, downloadReceipt } from "./files";

type Command = {
  action: "pay" | "refund" | "reverse" | "expense" | "voidExpense";
  target?: string;
  version?: number;
  max?: bigint;
  label: string;
};
const titles = {
  pay: "Record payment",
  refund: "Record refund",
  reverse: "Reverse payment",
  expense: "Add expense",
  voidExpense: "Reverse expense",
};
export default function Finance({
  gym,
  userId,
  member,
}: {
  gym: Gym;
  userId: string;
  member?: string;
}) {
  const [operation, setOperation] = useState<Command>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [date, setDate] = useState("");
  const [monthly, setMonthly] = useState(false);
  const [tab, setTab] = useState("Invoices");
  const pending = useRef<{ body: string; key: string }>(undefined);
  const lock = useRef(false);
  const manager = ["owner", "manager"].includes(gym.role);
  const owner = gym.role === "owner";
  const { data, isError, isPending, refetch } = useQuery({
    queryKey: ["finance", userId, gym.gymId, gym.branchId],
    queryFn: async () => book.parse(await rpc(gym, { action: "read" })),
    gcTime: 0,
    retry: false,
    refetchInterval: 60000,
  });
  if (isPending) return <Loading />;
  if (isError || !data)
    return (
      <p role="alert">Finance unavailable. Check branch access and reload.</p>
    );
  const { invoices, payments, voids } = ledger(data);
  const bills = invoices.filter((i) => !member || i.member === member);
  const byId = new Map(bills.map((b) => [b.id, b]));
  const history = payments.filter((p) => byId.has(p.invoice));
  const payIds = new Set(history.map((p) => p.id));
  const due = bills.reduce((sum, i) => sum + i.balance, 0n);
  const cash = (value: bigint | string) => data.currency + " " + money(value);
  const period = (date || data.today).slice(0, monthly ? 7 : 10);
  const shown = bills.filter(
    (i) =>
      (filter === "All" ||
        i.status === filter ||
        (filter === "Outstanding" && i.balance > 0n)) &&
      [i.code, i.name, i.number, i.plan]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  function open(op?: Command) {
    setOperation(op);
    setNotice("");
    window.scrollTo(0, 0);
  }
  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      await task();
    } catch {
      setNotice(
        "Request unsuccessful or unconfirmed. Check the amount, reference and latest history. Retry unchanged to reuse the request key.",
      );
      await refetch();
    } finally {
      lock.current = false;
      setBusy(false);
      window.scrollTo(0, 0);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!operation) return;
    const form = new FormData(e.currentTarget);
    void run(async () => {
      const payload = {
        action: operation.action,
        target: operation.target,
        version: operation.version,
        amount: form.has("amount")
          ? minor(String(form.get("amount")))
          : undefined,
        method: form.get("method"),
        reference: form.get("reference"),
        reason: form.get("reason"),
        category: form.get("category"),
      };
      const body = JSON.stringify(payload);
      if (pending.current?.body !== body)
        pending.current = { body, key: crypto.randomUUID() };
      await rpc(gym, { ...payload, key: pending.current.key });
      pending.current = undefined;
      setOperation(undefined);
      setTab(
        operation.action === "expense" || operation.action === "voidExpense"
          ? "Expenses"
          : "Payments",
      );
      setNotice("Entry recorded.");
      await refetch();
    });
  }
  const tabs = [
    "Invoices",
    "Payments",
    ...(manager && !member ? ["Expenses", "Reports"] : []),
  ];
  return (
    <div className="grid gap-5 [overflow-wrap:anywhere]">
      <div className="actions">
        <Link className="text-link" to={home(gym)}>
          Branch workspace
        </Link>
        {member && (
          <Link
            className="text-link"
            to={"/g/" + gym.gymId + "/b/" + gym.branchId + "/members/" + member}
          >
            Back to profile
          </Link>
        )}
        {owner && !member && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(async () =>
                downloadCsv(book.parse(await rpc(gym, { action: "export" }))),
              )
            }
          >
            Export CSV
          </Button>
        )}
      </div>
      <div>
        <small>
          {gym.branch} · {data.today}
        </small>
        <h1>{member ? (bills[0]?.name ?? "Member billing") : "Finance"}</h1>
        <p>
          Outstanding including future fees · <strong>{cash(due)}</strong>
        </p>
        <p>
          Manual records only. Bank settlement is unverified. Never enter card
          or bank account details.
        </p>
      </div>
      {notice && (
        <p className="card p-4" role="status">
          {notice}
        </p>
      )}
      <fieldset className="grid gap-4 min-w-0" disabled={busy}>
        {operation ? (
          <form className="card editor" onSubmit={submit}>
            <h2>{titles[operation.action]}</h2>
            <p>{operation.label}</p>
            {operation.max !== undefined && (
              <p>Available {cash(operation.max)}</p>
            )}
            {["pay", "refund", "expense"].includes(operation.action) && (
              <label>
                Amount ({data.currency})
                <Input
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={operation.max ? money(operation.max) : "999999999.99"}
                  defaultValue={
                    operation.action === "pay" && operation.max
                      ? money(operation.max)
                      : ""
                  }
                  required
                />
              </label>
            )}
            {operation.action === "pay" && (
              <>
                <label>
                  Payment method
                  <select className="field" name="method">
                    {Object.entries(methods).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Transaction reference (optional)
                  <Input name="reference" maxLength={48} />
                </label>
                <small>
                  Use letters, digits, dot, dash, slash or underscore. At most
                  12 consecutive digits.
                </small>
              </>
            )}
            {operation.action === "expense" && (
              <label>
                Category
                <Input
                  list="categories"
                  name="category"
                  required
                  maxLength={60}
                />
                <datalist id="categories">
                  {[
                    "Rent",
                    "Utilities",
                    "Equipment",
                    "Maintenance",
                    "Payroll",
                    "Supplies",
                    "Other",
                  ].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </datalist>
              </label>
            )}
            {operation.action !== "pay" && (
              <label>
                {operation.action === "expense" ? "Description" : "Reason"}
                <Input required name="reason" maxLength={200} />
              </label>
            )}
            <div className="actions">
              <Button type="submit">Confirm entry</Button>
              <Button type="button" variant="outline" onClick={() => open()}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <>
            <div className="actions">
              {tabs.map((t) => (
                <Button
                  key={t}
                  variant={tab === t ? "primary" : "outline"}
                  onClick={() => {
                    setTab(t);
                    setNotice("");
                  }}
                >
                  {t}
                </Button>
              ))}
            </div>
            {tab === "Invoices" && (
              <>
                <div className="card editor">
                  <label>
                    Search invoices
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Member, plan or invoice"
                    />
                  </label>
                  <label>
                    Invoice status
                    <select
                      className="field"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      {[
                        "All",
                        "Outstanding",
                        "Pending",
                        "Overdue",
                        "Paid",
                        "Cancelled",
                      ].map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {!shown.length && <p>No matching invoices.</p>}
                {shown.map((i) => (
                  <section className="card editor" key={i.id}>
                    <div className="actions">
                      <h2>{i.name}</h2>
                      <Status
                        tone={
                          i.status === "Paid"
                            ? "green"
                            : i.status === "Overdue"
                              ? "red"
                              : "neutral"
                        }
                      >
                        {i.status}
                      </Status>
                    </div>
                    <small>
                      {i.code} · {i.number}
                    </small>
                    <p>
                      {i.plan} · Due {i.due}
                    </p>
                    <p>
                      Total {cash(i.amount)} including joining fee{" "}
                      {cash(i.joining)} · {i.discount}% plan discount
                    </p>
                    <strong>
                      Net paid {cash(i.paid)} · Balance {cash(i.balance)}
                    </strong>
                    {i.balance > 0n && gym.collect !== false && (
                      <Button
                        onClick={() =>
                          open({
                            action: "pay",
                            target: i.id,
                            version: i.version,
                            max: i.balance,
                            label: i.name + " / " + i.plan + " / " + i.number,
                          })
                        }
                      >
                        Record payment
                      </Button>
                    )}
                  </section>
                ))}
              </>
            )}
            {tab === "Payments" && (
              <>
                {!history.length && <p>No payments recorded.</p>}
                {history.map((p) => {
                  const bill = byId.get(p.invoice)!;
                  const label =
                    bill.name + " / R-" + p.id + " / " + cash(p.amount);
                  return (
                    <section className="card editor" key={p.id}>
                      <h2>
                        {bill.name} · {cash(p.amount)}
                      </h2>
                      <p>
                        {bill.plan} · {p.date} · {p.method.toUpperCase()}{" "}
                        {p.reference}
                      </p>
                      <small>R-{p.id}</small>
                      <strong>
                        {p.reversed
                          ? "Reversed"
                          : "Net collected " + cash(p.remaining)}
                      </strong>
                      <div className="actions">
                        <Button
                          variant="outline"
                          onClick={() =>
                            run(async () =>
                              downloadReceipt(
                                await rpc(gym, {
                                  action: "receipt",
                                  target: p.id,
                                }),
                              ),
                            )
                          }
                        >
                          Download receipt
                        </Button>
                        {owner && p.remaining > 0n && (
                          <Button
                            variant="outline"
                            onClick={() =>
                              open({
                                action: "refund",
                                target: p.id,
                                max: p.remaining,
                                label,
                              })
                            }
                          >
                            Record refund
                          </Button>
                        )}
                        {owner && p.remaining === BigInt(p.amount) && (
                          <Link
                            className="text-link"
                            to={
                              "/g/" +
                              gym.gymId +
                              "/b/" +
                              gym.branchId +
                              "/messages/payment/" +
                              p.id
                            }
                          >
                            Payment acknowledgement
                          </Link>
                        )}
                        {owner && p.remaining === BigInt(p.amount) && (
                          <Button
                            variant="outline"
                            onClick={() =>
                              open({ action: "reverse", target: p.id, label })
                            }
                          >
                            Reverse payment
                          </Button>
                        )}
                      </div>
                    </section>
                  );
                })}
                {data.changes
                  .filter((c) => c.payment && payIds.has(c.payment))
                  .map((c) => (
                    <p className="card p-4" key={c.id}>
                      {c.date} · {c.kind} · {cash(c.amount)} · R-{c.payment} ·{" "}
                      {c.reason}
                    </p>
                  ))}
              </>
            )}
            {tab === "Expenses" && (
              <>
                <Button
                  disabled={gym.collect === false}
                  onClick={() =>
                    open({
                      action: "expense",
                      label: "Record branch spending for " + data.today,
                    })
                  }
                >
                  Add expense
                </Button>
                {data.changes
                  .filter((c) => !c.payment)
                  .map((c) => (
                    <section className="card editor" key={c.id}>
                      <h2>
                        {c.category} · {cash(c.amount)}
                      </h2>
                      <p>
                        {c.date} · {c.reason}
                      </p>
                      {c.expense ? (
                        <p>Reversal of {c.expense}</p>
                      ) : (
                        <small>
                          {c.id} {voids.has(c.id) ? "Reversed" : ""}
                        </small>
                      )}
                      {owner && !c.expense && !voids.has(c.id) && (
                        <Button
                          variant="outline"
                          onClick={() =>
                            open({
                              action: "voidExpense",
                              target: c.id,
                              label:
                                c.category +
                                " / " +
                                c.reason +
                                " / " +
                                cash(c.amount),
                            })
                          }
                        >
                          Reverse expense
                        </Button>
                      )}
                    </section>
                  ))}
              </>
            )}
            {tab === "Reports" && (
              <section className="card editor">
                <h2>Branch summary · {period}</h2>
                <label>
                  Report date
                  <Input
                    type="date"
                    value={date || data.today}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={monthly}
                    onChange={(e) => setMonthly(e.target.checked)}
                  />{" "}
                  Entire month
                </label>
                {Object.entries(summary(data, period)).map(([name, total]) => (
                  <div
                    className="flex flex-wrap justify-between gap-2"
                    key={name}
                  >
                    <span>{name}</span>
                    <strong>{cash(total)}</strong>
                  </div>
                ))}
                <p>
                  Gross invoices include cancelled contracts. Collections and
                  adjustments use posting dates. Outstanding above is current
                  across all dates.
                </p>
              </section>
            )}
          </>
        )}
      </fieldset>
    </div>
  );
}
