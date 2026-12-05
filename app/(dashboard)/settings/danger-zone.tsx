"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { authClient } from "@/lib/auth/client";

type Props = {
  /** Set only when the signed-in user owns the current workspace. */
  workspace: { id: string; name: string } | null;
};

export function DangerZone({ workspace }: Props) {
  return (
    <div className="divide-y">
      {workspace && <DeleteWorkspace workspace={workspace} />}
      <DeleteAccount />
    </div>
  );
}

function Row({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="space-y-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="max-w-md text-sm text-muted-foreground">{body}</p>
      </div>
      {action}
    </div>
  );
}

function ErrorMessage({ message }: { message?: string }) {
  if (!message) return null;

  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

function DeleteWorkspace({
  workspace,
}: {
  workspace: { id: string; name: string };
}) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function onDelete() {
    setPending(true);
    setError(undefined);

    const { error } = await authClient.organization.delete({
      organizationId: workspace.id,
    });

    if (error) {
      setError(error.message ?? "Could not delete the workspace");
      setPending(false);
      return;
    }

    // A full load drops the cached data; the layout sends the user on.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  }

  return (
    <>
      <Row
        title="Delete workspace"
        body="Permanently removes this workspace, its voices, generations and stored audio for every member, and cancels its subscription."
        action={
          <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
            Delete workspace
          </Button>
        }
      />

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (pending) return;
          setOpen(next);
          setConfirmation("");
          setError(undefined);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {workspace.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This cannot be undone. Type the workspace name to confirm.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <Input
            aria-label="Workspace name"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder={workspace.name}
            autoComplete="off"
          />
          <ErrorMessage message={error} />

          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending || confirmation !== workspace.name}
              onClick={(e) => {
                e.preventDefault();
                onDelete();
              }}
            >
              {pending ? "Deleting..." : "Delete workspace"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function onDelete() {
    setPending(true);
    setError(undefined);

    const { error } = await authClient.deleteUser({ password });

    if (error) {
      setError(error.message ?? "Could not delete the account");
      setPending(false);
      return;
    }

    // A full load drops all cached data and the signed-out session.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  }

  return (
    <>
      <Row
        title="Delete account"
        body="Permanently removes your account. Workspaces where you are the only member are deleted with it. If you are the only owner of a workspace with other members, make someone else an owner first."
        action={
          <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
            Delete account
          </Button>
        }
      />

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (pending) return;
          setOpen(next);
          setPassword("");
          setError(undefined);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              This cannot be undone. Enter your password to confirm.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <Input
            type="password"
            aria-label="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
          <ErrorMessage message={error} />

          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending || password.length === 0}
              onClick={(e) => {
                e.preventDefault();
                onDelete();
              }}
            >
              {pending ? "Deleting..." : "Delete account"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
