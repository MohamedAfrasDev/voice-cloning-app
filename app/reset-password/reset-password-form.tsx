"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { AuthShell } from "@/app/auth/auth-shell";
import { FormError } from "@/app/auth/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth/client";

export function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  // Better Auth sends an expired or already-used link back with `error`.
  if (!token || params.get("error")) {
    return (
      <AuthShell title="This link isn't valid">
        <div className="space-y-4 rounded-xl border bg-card p-5 text-center">
          <p className="text-sm text-muted-foreground">
            The link has expired or was already used. Request a new one to
            continue.
          </p>
          <Link
            href="/forgot-password"
            className="inline-block text-sm font-medium underline-offset-4 hover:underline"
          >
            Request a new link
          </Link>
        </div>
      </AuthShell>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(undefined);
    setPending(true);
    try {
      const { error } = await authClient.resetPassword({
        newPassword: password,
        token: token!,
      });
      if (error) {
        setError(error.message ?? "Couldn't reset the password. Try again.");
        return;
      }
      router.push("/sign-in?reset=1");
    } catch {
      setError("Couldn't reset the password. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="You'll be signed out everywhere else."
    >
      <form
        onSubmit={onSubmit}
        className="space-y-4 rounded-xl border bg-card p-5"
      >
        <div className="space-y-1.5">
          <label htmlFor="new-password" className="text-sm font-medium">
            New password
          </label>
          <Input
            id="new-password"
            name="password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            autoFocus
            placeholder="At least 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <FormError message={error} />
        <Button type="submit" disabled={pending} className="w-full">
          {pending && <Loader2 className="size-4 animate-spin" />}
          {pending ? "Saving..." : "Save new password"}
        </Button>
      </form>
    </AuthShell>
  );
}
