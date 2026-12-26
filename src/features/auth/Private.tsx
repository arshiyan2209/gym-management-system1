import { lazy, useEffect, useState } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ArrowRight, LogOut, ShieldCheck } from "lucide-react";
import { Brand, Button, Form, Input, Loading, Toast, Status } from "@/ui";
import {
  call,
  client,
  current,
  home,
  logout,
  message,
  type Gym,
} from "./client";
import Team, { Invitations } from "../team/Team";
const Platform = lazy(() => import("../platform/Platform"));
const Analytics = lazy(() => import("../analytics/Analytics"));
const Messages = lazy(() => import("../communication/Messages"));
const Reminders = lazy(() => import("../reminders/Reminders"));
const Scanner = lazy(() => import("../qr/Scanner"));
const Attendance = lazy(() => import("../attendance/Attendance"));
const Finance = lazy(() => import("../finance/Finance"));
const Plans = lazy(() => import("../plans/Plans"));
const Members = lazy(() => import("../members/Members"));
type User = NonNullable<Awaited<ReturnType<typeof current>>>;
const labels: Record<string, string> = {
  owner: "Full name",
  phone: "Personal phone (+91.)",
  gym: "Gym name",
  contact: "Gym contact (+91.)",
  address: "Gym address",
  branch: "First branch name",
  zone: "Timezone",
  currency: "Currency",
};
const currencies = Intl.supportedValuesOf("currency");
const zones = Array.from(
  new Set(["Asia/Kolkata", "UTC", ...Intl.supportedValuesOf("timeZone")]),
);
function Editor({
  user,
  mode,
  gym,
}: {
  user: User;
  mode: "onboard" | "profile" | "settings";
  gym?: Gym;
}) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const profile = user.profile;
  const values: Record<string, string> = {
    ...(mode === "profile" || !profile
      ? { owner: profile?.name ?? user.name, phone: profile?.phone ?? "" }
      : {}),
    ...(mode !== "profile"
      ? {
          gym: gym?.gym ?? "",
          contact: gym?.phone ?? "",
          address: gym?.address ?? "",
          zone: gym?.timezone ?? "Asia/Kolkata",
          currency: gym?.currency ?? "INR",
        }
      : {}),
    ...(mode === "onboard" ? { branch: "Main" } : {}),
  };
  const title = {
    onboard: "Set up your gym",
    profile: "Your profile",
    settings: "Gym settings",
  }[mode];
  async function save(form: HTMLFormElement) {
    setBusy(true);
    setError("");
    setDone(false);
    try {
      const v = Object.fromEntries(
        Array.from(new FormData(form), ([k, x]) => [k, String(x).trim()]),
      );
      const details = {
        p_contact: v.contact,
        p_address: v.address,
        p_zone: v.zone,
        p_currency: v.currency,
      };
      let created: string | undefined;
      const key = "gymos-setup-" + user.userId;
      if (mode === "onboard") {
        const request = sessionStorage.getItem(key) ?? crypto.randomUUID();
        sessionStorage.setItem(key, request);
        created = await call("gymos_create_gym", {
          ...details,
          p_key: request,
          p_gym: v.gym,
          p_owner: profile?.name ?? v.owner,
          p_phone: profile?.phone ?? v.phone,
          p_branch: v.branch,
        });
      } else if (mode === "profile" && profile) {
        await call("gymos_profile", {
          p_name: v.owner,
          p_phone: v.phone,
          p_version: profile.version,
        });
      } else if (gym) {
        await call("gymos_settings", {
          ...details,
          p_gym: gym.gymId,
          p_name: v.gym,
          p_version: gym.version,
        });
      } else throw Error();
      const next = await current();
      if (!next || next.userId !== user.userId) throw Error();
      cache.setQueryData(["identity"], next);
      if (created) {
        const context = next.contexts.find((x) => x.gymId === created);
        if (!context) throw Error();
        sessionStorage.removeItem(key);
        navigate(home(context), { replace: true });
      } else setDone(true);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card editor">
      <h1>{title}</h1>
      <p>{user.email}</p>
      {mode === "onboard" && (
        <p>We'll create your first branch and make you the gym owner.</p>
      )}
      <Form
        onChange={() => setDone(false)}
        onSubmit={(e) => {
          e.preventDefault();
          if (e.currentTarget.reportValidity()) void save(e.currentTarget);
        }}
      >
        {Object.entries(values).map(([key, value]) => {
          const options =
            key === "zone" ? zones : key === "currency" ? currencies : null;
          const phone = key === "phone" || key === "contact";
          return (
            <label key={key}>
              {labels[key]}
              {options ? (
                <select
                  className="field"
                  name={key}
                  defaultValue={value}
                  required
                >
                  {Array.from(new Set([value, ...options])).map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              ) : (
                <Input
                  name={key}
                  defaultValue={value}
                  required
                  type={phone ? "tel" : "text"}
                  pattern={phone ? "[+][1-9][0-9]{6,14}" : ".*\\S.*"}
                  title={
                    phone
                      ? "Include + and country code, without spaces."
                      : undefined
                  }
                  maxLength={key === "address" ? 300 : 120}
                />
              )}
            </label>
          );
        })}
        {error && <p role="alert">{error}</p>}
        {done && <Toast>Changes saved.</Toast>}
        <Button type="submit" disabled={busy}>
          {busy
            ? "Saving."
            : mode === "onboard"
              ? "Create gym"
              : "Save changes"}
        </Button>
      </Form>
    </section>
  );
}
function Denied() {
  return (
    <section className="card editor">
      <h1>Access unavailable</h1>
      <p>Choose a gym and branch assigned to your account.</p>
      <Link className="text-link" to="/select">
        Choose a gym
      </Link>
    </section>
  );
}
function Content({ user }: { user: User }) {
  const { pathname } = useLocation();
  const { gymId, branchId } = useParams();
  const list = user.contexts;
  if (pathname === "/platform" || pathname === "/billing")
    return (
      <Platform
        key={pathname}
        uid={user.userId}
        admin={pathname === "/platform"}
      />
    );
  const gym = list.find(
    (c) => c.gymId === gymId && (!branchId || c.branchId === branchId),
  );
  if (pathname === "/onboard") return <Editor user={user} mode="onboard" />;
  if (pathname === "/profile" && user.profile)
    return <Editor user={user} mode="profile" />;
  if (pathname === "/dashboard" || pathname === "/select") {
    if (!list.length)
      return <Navigate replace to={user.profile ? "/billing" : "/onboard"} />;
    if (pathname === "/dashboard" && list.length === 1)
      return <Navigate replace to={home(list[0])} />;
    return (
      <section className="card editor">
        <h1>Choose a gym</h1>
        {list.map((c) => (
          <Link key={c.branchId} className="choice" to={home(c)}>
            <Building2 />
            <div>
              <strong>{c.gym}</strong>
              <small>
                {c.branch} ? {c.role}
              </small>
            </div>
            <ArrowRight />
          </Link>
        ))}
        <Link className="text-link" to="/onboard">
          Create another gym
        </Link>
      </section>
    );
  }
  if (!gym) return <Denied />;
  if (pathname === "/g/" + gymId + "/settings" && gym.role === "owner")
    return <Editor user={user} mode="settings" gym={gym} key={gym.gymId} />;
  const register = "/g/" + gym.gymId + "/b/" + gym.branchId + "/members";
  const messages = register.slice(0, -7) + "messages";
  if (
    gym.role === "owner" &&
    (pathname === messages || pathname.startsWith(messages + "/"))
  )
    return (
      <Messages
        key={pathname}
        path={pathname.slice(messages.length + 1)}
        gym={gym}
        userId={user.userId}
      />
    );
  const reminders = register.slice(0, -7) + "reminders";
  if (
    gym.role === "owner" &&
    gym.reminders !== false &&
    (pathname === reminders || pathname.startsWith(reminders + "/"))
  )
    return (
      <Reminders
        key={pathname}
        gym={gym}
        userId={user.userId}
        member={pathname.slice(reminders.length + 1) || undefined}
      />
    );
  const plans = register.slice(0, -7) + "plans";
  const allowed = ["owner", "manager", "receptionist"].includes(gym.role);
  const attendance = register.slice(0, -7) + "attendance";
  const scan = attendance + "/scan";
  if (pathname === scan)
    return gym.role === "trainer" || gym.qr === false ? (
      <Denied />
    ) : (
      <Scanner key={scan + gym.role} gym={gym} />
    );
  if (pathname === attendance || pathname.startsWith(attendance + "/"))
    return (
      <Attendance
        key={pathname + gym.role}
        gym={gym}
        userId={user.userId}
        member={pathname.slice(attendance.length + 1) || undefined}
      />
    );
  const finance = register.slice(0, -7) + "finance";
  if (allowed && (pathname === finance || pathname.startsWith(finance + "/")))
    return (
      <Finance
        key={pathname + gym.role}
        gym={gym}
        userId={user.userId}
        member={pathname.slice(finance.length + 1) || undefined}
      />
    );
  if (allowed && (pathname === plans || pathname.startsWith(plans + "/")))
    return (
      <Plans
        key={pathname + gym.role}
        gym={gym}
        userId={user.userId}
        branches={list}
        member={pathname.slice(plans.length + 1) || undefined}
      />
    );
  if (pathname === register || pathname.startsWith(register + "/"))
    return (
      <Members
        key={pathname + gym.role}
        userId={user.userId}
        gym={gym}
        branches={list}
      />
    );
  if (pathname !== home(gym)) return <Denied />;
  return (
    <>
      <div className="page-head">
        <div>
          <p>
            {gym.branch} ? {gym.timezone}
          </p>
          <h1>{gym.gym}</h1>
        </div>
        <Status>{gym.role}</Status>
      </div>
      <section className="card editor">
        <ShieldCheck />
        <h2>Welcome, {user.profile?.name}</h2>
        <p>
          You're signed in to {gym.branch}. Open the branch register to manage
          members.
        </p>
        <div className="actions">
          {gym.role === "owner" && (
            <Button asChild variant="outline">
              <Link to={messages}>Communications</Link>
            </Button>
          )}
          {gym.qr !== false && gym.role !== "trainer" && (
            <Button asChild>
              <Link to={scan}>Scan QR</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to={attendance}>Attendance</Link>
          </Button>
          <Button asChild>
            <Link to={register}>
              {gym.role === "authorized"
                ? "Find a member"
                : gym.role === "trainer"
                  ? "Assigned members"
                  : "Members"}
            </Link>
          </Button>
          {allowed && (
            <Button asChild variant="outline">
              <Link to={finance}>Finance</Link>
            </Button>
          )}
          {allowed && (
            <Button asChild variant="outline">
              <Link to={plans}>Membership plans</Link>
            </Button>
          )}
          {gym.role === "owner" && (
            <Button asChild>
              <Link to={"/g/" + gym.gymId + "/settings"}>Gym settings</Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to="/select">Switch gym</Link>
          </Button>
        </div>
      </section>
      {["owner", "trainer"].includes(gym.role) && (
        <Team key={gym.branchId + gym.role} gym={gym} userId={user.userId} />
      )}
      {gym.analytics !== false && ["owner", "manager"].includes(gym.role) && (
        <Analytics key={gym.branchId} gym={gym} user={user} />
      )}
      {gym.reminders !== false && gym.role === "owner" && (
        <Reminders compact gym={gym} userId={user.userId} />
      )}
    </>
  );
}
function ServiceLinks({ uid }: { uid: string }) {
  const { data } = useQuery({
    queryKey: ["access", uid],
    queryFn: async () => {
      const r = await call("gymos_platform", { p_data: { action: "access" } });
      return {
        admin: !!r && typeof r === "object" && "admin" in r && r.admin === true,
        billing:
          !!r && typeof r === "object" && "billing" in r && r.billing === true,
      };
    },
    retry: false,
    gcTime: 0,
    refetchInterval: 60000,
  });
  return (
    <>
      {data?.admin && <Link to="/platform">Super Admin</Link>}
      {data?.billing && <Link to="/billing">Subscription</Link>}
    </>
  );
}
export default function Private() {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const [problem, setProblem] = useState("");
  const { data, isPending, isError } = useQuery({
    queryKey: ["identity"],
    queryFn: current,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: 60000,
  });
  useEffect(() => {
    const sub = client?.auth.onAuthStateChange((event, session) => {
      if (session && data && session.user.id !== data.userId) {
        cache.clear();
        navigate("/dashboard", { replace: true });
        return;
      }
      if (event === "SIGNED_OUT") {
        cache.clear();
        navigate("/login", { replace: true });
      }
      if (["TOKEN_REFRESHED", "SIGNED_IN", "USER_UPDATED"].includes(event))
        void cache.invalidateQueries({ queryKey: ["identity"] });
    });
    return () => sub?.data.subscription.unsubscribe();
  }, [cache, navigate, data]);
  async function leave() {
    try {
      await logout();
      cache.clear();
      navigate("/login", { replace: true });
    } catch {
      setProblem("Sign out failed. Reconnect and try again.");
    }
  }
  if (isPending) return <Loading />;
  if (!isError && !data) return <Navigate to="/login" replace />;
  return (
    <div className="private">
      <title>Gym workspace ? GymOS</title>
      <header className="toolbar">
        <Brand />
        <nav className="actions ml-auto">
          {data && !isError && (
            <>
              <Link to="/dashboard">Workspace</Link>
              <ServiceLinks uid={data.userId} />
              {data.profile && <Link to="/profile">Profile</Link>}
            </>
          )}
          <Button variant="outline" onClick={leave}>
            <LogOut />
            Log out
          </Button>
        </nav>
      </header>
      <main id="content" tabIndex={-1} className="desk-content">
        {problem && <p role="alert">{problem}</p>}
        {isError || !data ? (
          <section className="card editor">
            <h1>Session unavailable</h1>
            <p>
              Access could not be verified. Check your connection or sign in
              again.
            </p>
            <Link className="text-link" to="/login">
              Log in
            </Link>
          </section>
        ) : (
          <>
            <Invitations userId={data.userId} />
            <Content user={data} key={data.userId} />
          </>
        )}
      </main>
    </div>
  );
}
