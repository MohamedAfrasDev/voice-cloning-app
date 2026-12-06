import { AlertCircle } from "lucide-react";
import { Spinner } from "@/components/ui/spinner";

export type GenerationStatus =
  "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";

/** Still being made, so the audio isn't there yet. */
export const isInProgress = (status: GenerationStatus) =>
  status === "PENDING" || status === "PROCESSING";

/** Shown in the preview area while the speech is being made. */
export function GeneratingPanel({ text }: { text: string }) {
  return (
    <div
      role="status"
      className="flex flex-1 flex-col items-center justify-center gap-4 border-t p-6 text-center"
    >
      <Spinner className="size-6 text-primary-text" />
      <div className="flex flex-col gap-1.5">
        <p className="text-lg font-semibold tracking-tight text-foreground">
          Generating your audio
        </p>
        <p className="max-w-sm text-sm text-muted-foreground">
          This can take a little while, especially the first time. You can leave
          this page; it will be in your history when it is ready.
        </p>
      </div>
      <p className="line-clamp-2 max-w-md text-sm text-muted-foreground">
        {text}
      </p>
    </div>
  );
}

/** Shown when the generation ended without audio. */
export function FailedPanel({ message }: { message: string | null }) {
  return (
    <div
      role="alert"
      className="flex flex-1 flex-col items-center justify-center gap-3 border-t p-6 text-center"
    >
      <AlertCircle className="size-6 text-destructive" />
      <p className="text-lg font-semibold tracking-tight text-foreground">
        This generation failed
      </p>
      <p className="max-w-sm text-sm text-muted-foreground">
        {message ?? "Something went wrong."} Your daily allowance was not used.
        Press Generate Speech to try again.
      </p>
    </div>
  );
}

/** A short label for history rows that aren't finished audio. */
export function StatusLabel({ status }: { status: GenerationStatus }) {
  if (status === "COMPLETED") return null;
  return (
    <span
      className={
        status === "FAILED" ? "text-destructive" : "text-muted-foreground"
      }
    >
      {status === "FAILED" ? "Failed" : "Generating…"}
    </span>
  );
}
