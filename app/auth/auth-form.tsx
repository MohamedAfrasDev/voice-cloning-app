"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AudioWaveform,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MailCheck,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthShell } from "@/app/auth/auth-shell";
import { authClient } from "@/lib/auth/client";
import Logo from "@/public/logo.svg";

type Mode = "sign-in" | "sign-up";

const COPY: Record<
  Mode,
  {
    title: string;
    subtitle: string;
    submit: string;
    switchPrompt: string;
    switchAction: string;
  }
> = {
  "sign-in": {
    title: "Welcome back",
    subtitle: "Sign in to your Live Voice workspace.",
    submit: "Sign in",
    switchPrompt: "Don't have an account?",
    switchAction: "Create one",
  },
  "sign-up": {
    title: "Create your account",
    subtitle: "Start cloning and generating voices in minutes.",
    submit: "Create account",
    switchPrompt: "Already have an account?",
    switchAction: "Sign in",
  },
};

const FEATURES = [
  {
    icon: AudioWaveform,
    title: "Studio-grade voice cloning",
    body: "Replicate any voice from a short sample with natural prosody.",
  },
  {
    icon: Sparkles,
    title: "Real-time generation",
    body: "Low-latency synthesis built for production workloads.",
  },
  {
    icon: ShieldCheck,
    title: "Secure by default",
    body: "Encrypted storage, isolated workspaces and organization-level access.",
  },
];

export function AuthForm({ mode: initialMode }: { mode: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  // Set when the next step is in the person's inbox, not on this page.
  const [verifyEmail, setVerifyEmail] = useState<string>();
  const [resent, setResent] = useState<"idle" | "sending" | "sent">("idle");
  const justReset = useSearchParams().get("reset") === "1";
  const isSignIn = mode === "sign-in";
  const copy = COPY[mode];

  function switchMode() {
    const next: Mode = isSignIn ? "sign-up" : "sign-in";
    setMode(next);
    setError(undefined);
    setShowPassword(false);
    // Keep the URL in sync without a navigation / remount.
    window.history.replaceState(null, "", `/${next}`);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(undefined);
    setPending(true);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const name = String(form.get("name") ?? "").trim();

    try {
      if (isSignIn) {
        const { error } = await authClient.signIn.email({ email, password });
        if (error) {
          if (error.code === "EMAIL_NOT_VERIFIED") {
            // Signing in sent a fresh link; the next step is the inbox.
            setVerifyEmail(email);
            return;
          }
          setError(error.message ?? "Something went wrong");
          return;
        }
      } else {
        const { data, error } = await authClient.signUp.email({
          email,
          password,
          name: name || email.split("@")[0],
        });
        if (error) {
          setError(error.message ?? "Something went wrong");
          return;
        }
        // No session means the email has to be verified first. The same
        // answer comes back for an address that already has an account.
        if (!data?.token) {
          setVerifyEmail(email);
          return;
        }
      }
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setPending(false);
    }
  }

  async function resend(email: string) {
    setResent("sending");
    try {
      await authClient.sendVerificationEmail({ email, callbackURL: "/" });
    } finally {
      setResent("sent");
    }
  }

  if (verifyEmail) {
    return (
      <AuthShell title="Check your email">
        <div className="space-y-4 rounded-xl border bg-card p-5 text-center">
          <MailCheck className="mx-auto size-8 text-primary-text" />
          <p className="text-sm text-muted-foreground">
            We sent a verification link to{" "}
            <span className="font-medium text-foreground">{verifyEmail}</span>.
            Open it to finish setting up your account. The link works for one
            hour.
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={resent !== "idle"}
            onClick={() => resend(verifyEmail)}
          >
            {resent === "sent"
              ? "Sent again"
              : resent === "sending"
                ? "Sending..."
                : "Send the link again"}
          </Button>
          <div>
            <button
              type="button"
              onClick={() => {
                setVerifyEmail(undefined);
                setResent("idle");
                setMode("sign-in");
                window.history.replaceState(null, "", "/sign-in");
              }}
              className="text-sm font-medium underline-offset-4 hover:underline"
            >
              Back to sign in
            </button>
          </div>
        </div>
      </AuthShell>
    );
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Left: product intro */}
      <aside className="relative hidden overflow-hidden bg-muted/10 border-r lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "radial-gradient(60% 50% at 20% 0%, color-mix(in oklab, var(--primary) 22%, transparent), transparent 70%), radial-gradient(50% 40% at 100% 100%, color-mix(in oklab, var(--primary) 12%, transparent), transparent 70%)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, var(--foreground) 1px, transparent 1px), linear-gradient(to bottom, var(--foreground) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage:
              "radial-gradient(ellipse at center, black 30%, transparent 75%)",
          }}
        />

        <div className="relative flex items-center gap-2.5">
          <Image src={Logo} alt="" width={32} height={32} className="size-8" />
          <span className="text-lg font-semibold text-foreground tracking-tight">
            Live Voice
          </span>
        </div>

        <div className="relative max-w-lg space-y-10">
          <div className="space-y-4">
            <h2 className="text-5xl font-semibold text-foreground leading-[50px] tracking-tight text-balance">
              Voice AI infrastructure your team can trust.
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground">
              Clone, manage and generate lifelike speech from a single secure
              workspace — built for teams shipping voice at scale.
            </p>
          </div>

          <ul className="space-y-6">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <span className="flex bg-primary/10 size-10 shrink-0 items-center justify-center rounded-lg border border-border">
                  <Icon className="size-5 text-primary-text" />
                </span>
                <div>
                  <p className="text-sm text-foreground font-medium">{title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center gap-2 text-xs text-foreground">
          <Lock className="size-3.5" />
          <span>Encrypted in transit and at rest</span>
          <span aria-hidden>·</span>
          <span>Live Voice</span>
        </div>
      </aside>

      {/* Right: auth card */}
      <main className="flex items-center justify-center bg-background px-6 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <Image
              src={Logo}
              alt=""
              width={28}
              height={28}
              className="size-7"
            />
            <span className="text-lg font-semibold tracking-tight">
              Live Voice
            </span>
          </div>

          <div className="mb-8 space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">
              {copy.title}
            </h1>
            <p className="text-sm text-muted-foreground">{copy.subtitle}</p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4" noValidate={false}>
            {!isSignIn && (
              <div className="space-y-1.5">
                <label htmlFor="name" className="text-sm font-medium">
                  Full name
                </label>
                <Input
                  id="name"
                  name="name"
                  type="text"
                  placeholder="Jane Cooper"
                  autoComplete="name"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="email" className="text-sm font-medium">
                Work email
              </label>
              <Input
                id="email"
                name="email"
                type="email"
                placeholder="you@company.com"
                required
                autoComplete="email"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium">
                  Password
                </label>
                {isSignIn && (
                  <Link
                    href="/forgot-password"
                    className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder={
                    isSignIn ? "Enter your password" : "At least 8 characters"
                  }
                  required
                  minLength={8}
                  autoComplete={isSignIn ? "current-password" : "new-password"}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
            </div>

            {justReset && isSignIn && !error && (
              <p
                role="status"
                className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm"
              >
                Password updated. Sign in with your new password.
              </p>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" disabled={pending} className="w-full">
              {pending && <Loader2 className="size-4 animate-spin" />}
              {pending ? "Please wait..." : copy.submit}
            </Button>

            {!isSignIn && (
              <p className="text-center text-xs text-muted-foreground">
                By creating an account you agree to the{" "}
                <Link
                  href="/terms"
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  Terms
                </Link>{" "}
                and{" "}
                <Link
                  href="/privacy"
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  Privacy Policy
                </Link>
                .
              </p>
            )}
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            {copy.switchPrompt}{" "}
            <button
              type="button"
              onClick={switchMode}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              {copy.switchAction}
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}
