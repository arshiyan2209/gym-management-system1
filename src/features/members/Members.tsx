import Coaching from "../coaching/Coaching";
import { Card as QRCard } from "../qr/Card";
import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Search,
  UserRound,
  Upload,
  Archive,
  RotateCcw,
  LockKeyhole,
} from "lucide-react";
import {
  Button,
  Confirm,
  Empty,
  Input,
  Loading,
  PageHeader,
  Pagination,
  Status,
  Table,
} from "@/ui";
import { home, type Gym } from "../auth/client";
import { base, manage, complete, failure, list, write, duplicate } from "./api";
import { formSchema, type Directory, type Member } from "./model";
import { Export, Import } from "./Csv";
import { Photo } from "./Photo";
import "./members.css";

function Badge({ value }: { value: string }) {
  return (
    <Status
      tone={
        value === "Active"
          ? "green"
          : value === "Expired"
            ? "red"
            : ["Pending", "Expiring soon"].includes(value)
              ? "amber"
              : "neutral"
      }
    >
      {value}
    </Status>
  );
}
function Registration({
  gym,
  data,
  record,
}: {
  gym: Gym;
  data: Directory;
  record?: Member;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warn, setWarn] = useState(false);
  const navigate = useNavigate();
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = formSchema(data.today).safeParse({
      ...values,
      whatsapp: !!values.whatsapp,
      sms: !!values.sms,
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues
          .map((i) => i.path.join(".") + ": " + i.message)
          .join(" � "),
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const id = await write(gym, record ? "update" : "create", [
        {
          ...parsed.data,
          ...(record ? { id: record.id, version: record.version } : {}),
          ack: warn,
        },
      ]);
      navigate(base(gym) + "/" + id, { replace: true });
    } catch (e) {
      setWarn(duplicate(e));
      setError(failure(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="card editor"
      onSubmit={save}
      onChange={(e) => {
        setWarn(false);
        if (e.target instanceof HTMLInputElement && e.target.name === "phone") {
          for (const k of ["sms", "whatsapp"])
            (
              e.currentTarget.elements.namedItem(k) as HTMLInputElement
            ).checked = false;
        }
      }}
    >
      <h1>{record ? "Edit member" : "Add member"}</h1>
      <p>
        {gym.gym} � {gym.branch} � Optional fields may be left blank.
      </p>
      <div className="member-fields">
        <label>
          Full name
          <Input
            required
            name="name"
            maxLength={120}
            defaultValue={record?.name}
          />
        </label>
        <label>
          Phone number
          <Input
            required
            type="tel"
            name="phone"
            placeholder="10 digits or +country code"
            defaultValue={record?.phone ?? ""}
          />
        </label>
        <label>
          Joining date
          <Input
            required
            type="date"
            name="joined"
            max={data.today}
            defaultValue={record?.joined ?? data.today}
          />
        </label>
        <label>
          Email (optional)
          <Input
            type="email"
            name="email"
            maxLength={254}
            defaultValue={record?.email ?? ""}
          />
        </label>
        <label>
          Date of birth (optional)
          <Input
            type="date"
            name="birth"
            max={data.today}
            defaultValue={record?.birth ?? ""}
          />
        </label>
        <label>
          Emergency phone (optional)
          <Input
            type="tel"
            name="emergency"
            defaultValue={record?.emergency ?? ""}
          />
        </label>
      </div>
      {manage(gym) && (
        <>
          <label>
            Trainer (optional)
            <select
              className="field"
              name="trainer"
              defaultValue={record?.trainer ?? ""}
            >
              <option value="">Unassigned</option>
              {data.trainers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Private notes (optional)
            <textarea
              className="field"
              name="notes"
              rows={3}
              defaultValue={record?.notes ?? ""}
              maxLength={2000}
            />
            <small>
              Owners and managers only. Avoid sensitive personal information.
            </small>
          </label>
        </>
      )}
      <fieldset>
        <legend>Communication consent</legend>
        <small>
          Select only channels the member has approved. Clear a channel and save
          to record an opt-out.
        </small>
        <div className="flex gap-6 mt-3">
          {(["whatsapp", "sms"] as const).map((k) => (
            <label key={k}>
              <input type="checkbox" name={k} defaultChecked={record?.[k]} />{" "}
              {k === "sms" ? "SMS" : "WhatsApp"}
            </label>
          ))}
        </div>
      </fieldset>
      {!record && (
        <p>After saving, you can add a private photo on the profile.</p>
      )}
      {error && (
        <div className="notice" role="alert">
          {error}
          {warn && " If this is a shared contact, confirm below."}
        </div>
      )}
      <div className="actions">
        <Button type="submit" disabled={busy}>
          {busy
            ? "Saving."
            : warn
              ? "Confirm shared contact"
              : record
                ? "Save member"
                : "Register member"}
        </Button>
        <Button variant="outline" asChild>
          <Link to={base(gym) + (record ? "/" + record.id : "")}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
function Details({
  gym,
  data,
  m,
  reload,
}: {
  gym: Gym;
  data: Directory;
  m: Member;
  reload: () => void;
}) {
  const [error, setError] = useState("");
  const archived = m.status === "Archived";
  const action = archived ? "restore" : "archive";
  async function change() {
    try {
      setError("");
      await write(gym, action, [{ id: m.id, version: m.version }]);
      reload();
    } catch (e) {
      setError(failure(e));
    }
  }
  const details = [
    ["Phone", m.phone],
    ["Email", m.email],
    ["Joined", m.joined],
    ["Date of birth", m.birth],
    ["Emergency phone", m.emergency],
    [
      "Consent",
      [m.whatsapp ? "WhatsApp" : "", m.sms ? "SMS" : ""]
        .filter(Boolean)
        .join(", ") || "None",
    ],
  ];
  return (
    <>
      <section className="card editor">
        <div className="member-person">
          <Photo gym={gym} member={m} />
          <div>
            <small>
              {m.code} � {gym.branch}
            </small>
            <h1>{m.name}</h1>
            <Badge value={m.status} />
          </div>
        </div>
        <dl className="member-fields">
          {details.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v || "-"}</dd>
            </div>
          ))}
        </dl>
        {manage(gym) && (
          <>
            <h2>
              <LockKeyhole /> Private notes
            </h2>
            <p className="whitespace-pre-wrap">
              {m.notes || "No notes added."}
            </p>
          </>
        )}
        <div className="actions">
          {!archived && (
            <Button asChild>
              <Link to={base(gym) + "/" + m.id + "/edit"}>Edit member</Link>
            </Button>
          )}
          {manage(gym) && (
            <Confirm
              trigger={
                <Button variant="outline">
                  {archived ? <RotateCcw /> : <Archive />}
                  {archived ? "Restore" : "Archive"}
                </Button>
              }
              title={archived ? "Restore member?" : "Archive member?"}
              message={
                archived
                  ? "This returns the member to the register."
                  : "The member's record and history will be retained."
              }
              onConfirm={change}
            />
          )}
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
      {(gym.role === "owner" || (!archived && gym.role === "manager")) && (
        <Coaching key={m.code} code={m.code} gym={gym} archived={archived} />
      )}
      {gym.qr !== false && complete(gym) && m.id && !archived && (
        <QRCard key={m.id} member={m.id} code={m.code} gym={gym} />
      )}
      <div className="member-fields">
        <section className="card p-5">
          <h2>Membership</h2>
          <p>{archived ? "Archived" : m.status}</p>
          {complete(gym) && (
            <Link
              className="text-link"
              to={base(gym).slice(0, -7) + "plans/" + m.id}
            >
              Manage membership
            </Link>
          )}
        </section>
        <section className="card p-5">
          <h2>Trainer</h2>
          <p>
            {manage(gym)
              ? (data.trainers.find((t) => t.id === m.trainer)?.name ??
                "Unassigned")
              : "Restricted to managers and owners"}
          </p>
        </section>
        {complete(gym) && (
          <section className="card p-5">
            <h2>Payments</h2>
            <Link
              className="text-link"
              to={base(gym).slice(0, -7) + "finance/" + m.id}
            >
              Invoices and payments
            </Link>
          </section>
        )}
        {gym.role !== "authorized" && (
          <section className="card p-5">
            <h2>Attendance</h2>
            <Link
              className="text-link"
              to={base(gym).slice(0, -7) + "attendance/" + m.id}
            >
              Attendance history
            </Link>
          </section>
        )}
        {gym.role === "owner" && m.id && (
          <section className="card p-5">
            <h2>Reminders</h2>
            {!archived && (
              <p>
                <Link
                  className="text-link"
                  to={base(gym).slice(0, -7) + "messages/member/" + m.id}
                >
                  Welcome message
                </Link>
              </p>
            )}
            {gym.reminders !== false && (
              <Link
                className="text-link"
                to={base(gym).slice(0, -7) + "reminders/" + m.id}
              >
                Member reminders
              </Link>
            )}
          </section>
        )}
      </div>
    </>
  );
}
export default function Members({
  gym,
  branches,
  userId,
}: {
  gym: Gym;
  branches: Gym[];
  userId: string;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const path = base(gym);
  const [part, edit, extra] = pathname.slice(path.length + 1).split("/");
  const id = part && !["new", "import"].includes(part) ? part : undefined;
  const lookup = gym.role === "authorized";
  const full = complete(gym);
  const bad =
    !!extra ||
    (!!edit && (edit !== "edit" || !id)) ||
    (!!id && !/^[a-f\d-]{36}$/i.test(id)) ||
    (!!part && !full) ||
    (part === "import" && gym.role !== "owner");
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: [
      "members",
      userId,
      gym.gymId,
      gym.branchId,
      gym.role,
      pathname,
      filters,
      page,
    ],
    queryFn: () => list(gym, { ...filters, id, page }),
    retry: false,
    enabled: !bad,
    gcTime: 0,
    staleTime: 0,
  });
  const back = (
    <Link className="text-link justify-self-start" to={part ? path : home(gym)}>
      <ArrowLeft />
      {part ? "Members" : gym.gym}
    </Link>
  );
  if (bad || isError)
    return (
      <>
        {back}
        <Empty title="Member access unavailable">
          <p>Check the branch or return to your workspace.</p>
        </Empty>
      </>
    );
  if (isPending) return <Loading />;
  const m = data.items[0];
  if (part)
    return (
      <>
        {back}
        {part === "new" ? (
          <Registration gym={gym} data={data} />
        ) : part === "import" ? (
          <Import gym={gym} today={data.today} />
        ) : !m || (edit && m.status === "Archived") ? (
          <Empty title="Member unavailable">
            <p>Check the member ID and branch.</p>
          </Empty>
        ) : edit ? (
          <Registration gym={gym} data={data} record={m} />
        ) : (
          <Details gym={gym} m={m} data={data} reload={() => void refetch()} />
        )}
      </>
    );
  return (
    <>
      {back}
      <PageHeader
        title={lookup ? "Find a member" : full ? "Members" : "Assigned members"}
      >
        {full && (
          <Button asChild>
            <Link to={path + "/new"}>
              <Plus />
              Add member
            </Link>
          </Button>
        )}
      </PageHeader>
      <section className="card editor register">
        <form
          className={open ? "filters expanded" : "filters"}
          onSubmit={(e) => {
            e.preventDefault();
            const values = Object.fromEntries(new FormData(e.currentTarget));
            const active = Object.fromEntries(
              Object.entries(values)
                .filter(([, v]) => !!v)
                .map(([k, v]) => [k, String(v).trim()]),
            );
            if (active.from && active.to && active.from > active.to) {
              e.currentTarget
                .querySelector<HTMLInputElement>("[name=to]")
                ?.focus();
              return;
            }
            setFilters(active);
            setPage(1);
          }}
        >
          <label>
            Branch
            <select
              className="field"
              value={gym.branchId}
              onChange={(e) => {
                const match = branches.find(
                  (b) => b.branchId === e.target.value,
                );
                if (match) navigate(base(match));
              }}
            >
              {branches
                .filter((b) => b.gymId === gym.gymId)
                .map((b) => (
                  <option key={b.branchId} value={b.branchId}>
                    {b.branch}
                  </option>
                ))}
            </select>
          </label>
          <label className="query">
            {lookup ? "Exact member ID" : "Search members"}
            <Input
              type="search"
              name="q"
              defaultValue={filters.q}
              maxLength={120}
              placeholder={
                full ? "Name, ID or phone" : lookup ? "M-." : "Name or ID"
              }
            />
          </label>
          {full && (
            <>
              <Button
                variant="outline"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
              >
                Filters
                {filters.from ||
                filters.to ||
                (filters.status && filters.status !== "All")
                  ? " applied"
                  : ""}
              </Button>
              <label className="more">
                Status
                <select
                  className="field"
                  name="status"
                  defaultValue={filters.status}
                >
                  {[
                    "All",
                    "No plan",
                    "Active",
                    "Expired",
                    "Pending",
                    "Expiring soon",
                    "Frozen",
                    "Cancelled",
                    "Archived",
                  ].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="more">
                Joined from
                <Input
                  type="date"
                  name="from"
                  defaultValue={filters.from}
                  onChange={(e) => {
                    const end = e.target.form?.elements.namedItem(
                      "to",
                    ) as HTMLInputElement;
                    end.min = e.target.value;
                  }}
                />
              </label>
              <label className="more">
                Joined through
                <Input
                  type="date"
                  name="to"
                  defaultValue={filters.to}
                  min={filters.from}
                />
              </label>
            </>
          )}
          <Button type="submit">
            <Search />
            Search
          </Button>
          <Button variant="ghost" asChild>
            <a href={path}>Clear</a>
          </Button>
        </form>
        <div className="actions">
          <strong>
            {data.total} {data.total === 1 ? "result" : "results"}
          </strong>
          {gym.role === "owner" && (
            <>
              <Button variant="outline" asChild>
                <Link to={path + "/import"}>
                  <Upload />
                  Import CSV
                </Link>
              </Button>
              {data.total > 0 && <Export gym={gym} filters={filters} />}
            </>
          )}
        </div>
        {data.items.length ? (
          <Table
            caption="Members in this branch"
            columns={[
              "Member",
              "Member ID",
              ...(full ? ["Phone", "Joined"] : []),
              "Status",
            ]}
            rows={data.items.map((r) => [
              full ? (
                <Link className="text-link" to={path + "/" + r.id}>
                  {r.name}
                </Link>
              ) : gym.role === "trainer" ? (
                <>
                  {r.name}
                  <Coaching key={r.code} code={r.code} gym={gym} />
                </>
              ) : (
                r.name
              ),
              r.code,
              ...(full ? [r.phone, r.joined] : []),
              <Badge value={r.status} />,
            ])}
          />
        ) : (
          <div className="py-8 text-center">
            <UserRound className="mx-auto" />
            <p>
              {lookup
                ? "Enter a member ID to check eligibility."
                : "No matches. Check filters or choose another branch."}
            </p>
          </div>
        )}
        {data.total > 10 && (
          <Pagination
            page={page}
            totalPages={Math.ceil(data.total / 10)}
            change={setPage}
          />
        )}
      </section>
    </>
  );
}
