import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ArrowLeft } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Brand, Form, Button, Input, Toast } from "@/ui";
import { client, message } from "./client";

const labels: Record<string, string> = {
  name: "Full name",
  email: "Email address",
  password: "Password",
  confirm: "Confirm password",
};
const screens: Record<string, [string, string, string, string[]]> = {
  login: [
    "Welcome back",
    "Sign in to your gym workspace.",
    "Log in",
    ["email", "password"],
  ],
  register: [
    "Create your account",
    "Use an email address you can verify.",
    "Create account",
    ["name", "email", "password"],
  ],
  "forgot-password": [
    "Forgot your password?",
    "Enter the email you use for GymOS.",
    "Request reset link",
    ["email"],
  ],
  "reset-password": [
    "Choose a new password",
    "Enter the same new password twice.",
    "Reset password",
    ["password", "confirm"],
  ],
  callback: [
    "Verify your email",
    "Finish signing in on this device.",
    "Continue",
    [],
  ],
  invite: [
    "Join your team",
    "Invitation management is not enabled yet.",
    "",
    [],
  ],
};

// Keep the exchange single-use even under StrictMode effect replay.
let exchange: Promise<{ recovery: boolean }> | undefined;
function finish() {
  if (exchange) return exchange;
  const code = new URLSearchParams(location.search).get("code");
  history.replaceState(history.state, "", location.pathname);
  const sdk = client;
  exchange = (async () => {
    if (!sdk || !code) throw Error("Expired");
    let recovery = false;
    const listener = sdk.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") recovery = true;
    });
    try {
      const result = await sdk.auth.exchangeCodeForSession(code);
      if (result.error || !result.data.session) throw Error("Expired");
      return { recovery };
    } finally {
      listener.data.subscription.unsubscribe();
    }
  })();
  return exchange;
}
export default function Account({ mode }: { mode: string }) {
  const [title, hint, submit, fields] = screens[mode];
  const [shown, show] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const recovery = mode === "reset-password";
  const [ready, setReady] = useState(!recovery && mode !== "callback");
  const navigate = useNavigate();
  const cache = useQueryClient();
  useEffect(() => {
    if (mode !== "callback" && !recovery) return;
    let alive = true;
    finish()
      .then((result) => {
        if (!alive) return;
        cache.clear();
        if (result.recovery && !recovery) {
          navigate("/reset-password", { replace: true });
          return;
        }
        if (result.recovery && recovery) {
          setReady(true);
          exchange = undefined;
          return;
        } else if (!recovery) navigate("/dashboard", { replace: true });
        else throw Error("Wrong link");
        setReady(true);
      })
      .catch(() => {
        if (alive)
          setError(
            "This link is invalid or expired. Request a new link in this browser.",
          );
      });
    return () => {
      alive = false;
    };
  }, [mode, recovery, navigate, cache]);
  const schema = z
    .object(
      Object.fromEntries(
        fields.map((f) => [
          f,
          f === "email"
            ? z.email("Enter a valid email address.")
            : ["password", "confirm"].includes(f)
              ? z
                  .string()
                  .min(
                    mode === "login" ? 1 : 8,
                    mode === "login"
                      ? "Enter your password."
                      : "Use at least 8 characters.",
                  )
              : z.string().trim().min(1, "Enter your name.").max(120),
        ]),
      ),
    )
    .refine((v) => !fields.includes("confirm") || v.confirm === v.password, {
      message: "Passwords must match.",
      path: ["confirm"],
    });
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Record<string, string>>({ resolver: zodResolver(schema) });
  async function send(v: Record<string, string>) {
    if (!client || !ready) return;
    setError("");
    setNotice("");
    const auth = client.auth;
    try {
      const redirectTo = location.origin + "/auth/callback";
      if (mode === "forgot-password") {
        const result = await auth.resetPasswordForEmail(v.email, {
          redirectTo,
        });
        if (result.error && result.error.status !== 400) throw result.error;
        setNotice(
          "If the account exists, open the reset email in this browser.",
        );
      } else if (recovery) {
        const result = await auth.updateUser({ password: v.password });
        if (result.error) throw result.error;
        exchange = undefined;
        const signedOut = await auth.signOut();
        if (signedOut.error) throw signedOut.error;
        cache.clear();
        setReady(false);
        setNotice("Password updated. Sign in with your new password.");
      } else {
        const input = { email: v.email, password: v.password };
        const result =
          mode === "login"
            ? await auth.signInWithPassword(input)
            : await auth.signUp({
                ...input,
                options: {
                  emailRedirectTo: redirectTo,
                  data: { display_name: v.name },
                },
              });
        if (result.error) throw result.error;
        if (result.data.session) {
          cache.clear();
          navigate("/dashboard", { replace: true });
        } else
          setNotice(
            "Check your email for a confirmation link. Open it in this browser.",
          );
      }
      reset();
    } catch (e) {
      setError(message(e));
    }
  }
  return (
    <main className="account" id="content" tabIndex={-1}>
      <title>{title + " � GymOS"}</title>
      <Brand />
      <section className="card">
        <h1>{title}</h1>
        <p>{hint}</p>
        {!client && (
          <div className="notice">
            Authentication is not configured.{" "}
            <Link to="/demo/dashboard">View demo</Link>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {notice && <Toast>{notice}</Toast>}
        {ready && fields.length > 0 && (
          <Form onSubmit={handleSubmit(send)}>
            {fields.map((f) => {
              const secret = f === "password" || f === "confirm";
              return (
                <div key={f}>
                  <label htmlFor={f}>{labels[f]}</label>
                  <div className="relative">
                    <Input
                      id={f}
                      {...register(f)}
                      type={
                        secret && !shown[f]
                          ? "password"
                          : f === "email"
                            ? "email"
                            : "text"
                      }
                      autoComplete={
                        secret
                          ? mode === "login"
                            ? "current-password"
                            : "new-password"
                          : f
                      }
                      aria-invalid={!!errors[f]}
                      aria-describedby={errors[f] ? f + "-error" : undefined}
                      required
                    />
                    {secret && (
                      <Button
                        className="reveal"
                        size="icon"
                        variant="ghost"
                        aria-label={
                          (shown[f] ? "Hide " : "Show ") +
                          labels[f].toLowerCase()
                        }
                        onClick={() => show({ ...shown, [f]: !shown[f] })}
                      >
                        {shown[f] ? <EyeOff /> : <Eye />}
                      </Button>
                    )}
                  </div>
                  {errors[f] && (
                    <small role="alert" id={f + "-error"}>
                      {errors[f]?.message}
                    </small>
                  )}
                </div>
              );
            })}
            {mode === "login" && (
              <Link to="/forgot-password">Forgot password?</Link>
            )}
            <Button type="submit" disabled={!client || isSubmitting}>
              {isSubmitting ? "Please wait." : submit}
            </Button>
          </Form>
        )}
        {(mode === "callback" || recovery) && error && (
          <Link to="/forgot-password">Request a new reset link</Link>
        )}
        <div className="account-link">
          {mode === "login" ? (
            <Link to="/register">Create an account</Link>
          ) : (
            <Link to="/login">Back to login</Link>
          )}
        </div>
      </section>
      <Link className="text-link" to="/">
        <ArrowLeft />
        Back home
      </Link>
    </main>
  );
}
