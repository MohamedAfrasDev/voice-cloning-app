import { VoiceAvatar } from "@/components/voicer-avatar/voice-avatar";
import { AppRouter } from "@/trpc/routers/_apps";
import { inferRouterOutputs } from "@trpc/server";
import { VOICE_CATEGORY_LABELS } from "../../data/voice-categories";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Mic, MoreHorizontal, Pause, Play, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import Link from "next/link";
import { useAudioPlayback } from "@/hooks/use-audio-playback";
import { useState } from "react";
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
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "@/trpc/client";

export type VoiceItem =
  inferRouterOutputs<AppRouter>["voices"]["getAll"]["custom"][number];

interface VoiceCardProps {
  voice: VoiceItem;
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

function parseLanguage(locale: string) {
  // Stored values may be any BCP 47 tag (e.g. "zh-Hans-CN"), so extract the
  // region subtag properly and never let a malformed value throw at render.
  let country: string | undefined;
  try {
    country = new Intl.Locale(locale).region;
  } catch {
    return { flag: "", region: locale };
  }

  if (!country) return { flag: "", region: locale };

  // Flags only exist for 2-letter regions (UN M.49 codes like "419" have none).
  const flag = /^[A-Z]{2}$/.test(country)
    ? [...country]
        .map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65))
        .join("")
    : "";

  let region = country;
  try {
    region = regionNames.of(country) ?? country;
  } catch {
    // Unknown region code: fall back to showing it as-is.
  }

  return { flag, region };
}

export function VoiceCard({ voice }: VoiceCardProps) {
  const { flag, region } = parseLanguage(voice.language);

  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  const audioSrc = `/api/voices/${encodeURIComponent(voice.id)}`;

  const { isPlaying, isLoading, togglePlay } = useAudioPlayback(audioSrc);

  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const deleteMutation = useMutation(
    trpc.voices.delete.mutationOptions({
      onSuccess: () => {
        toast.success("Voice deleted successfully");
        queryClient.invalidateQueries({
          queryKey: trpc.voices.getAll.queryKey(),
        });
      },
      onError: (error) => {
        toast.error(error.message ?? "Failed to delete voice");
      },
    }),
  );
  return (
    <div className="group/voice flex flex-col gap-4 rounded-lg border border-muted-foreground/7 bg-card p-4 shadow-md shadow-muted-foreground/5 transition-[border-color,box-shadow] duration-200 hover:border-primary/10 hover:shadow-md hover:shadow-primary/5">
      <div className="flex items-start gap-3">
        <VoiceAvatar
          seed={voice.id}
          name={voice.name}
          className="size-12 shrink-0 ring-1 ring-border"
        />

        <div className="min-w-0 flex-1 pt-0.5">
          <h4 className="truncate text-sm font-semibold tracking-tight">
            {voice.name}
          </h4>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            {flag && <span className="shrink-0">{flag}</span>}
            <span className="truncate">{region}</span>
          </p>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant={"ghost"}
                size={"icon-sm"}
                className={"-mr-1 -mt-1 rounded-full text-muted-foreground"}
                aria-label="Voice actions"
              >
                <MoreHorizontal className="size-4" />
              </Button>
            }
          ></DropdownMenuTrigger>

          <DropdownMenuContent align="end" className={"w-full"}>
            <DropdownMenuItem
              render={
                <Link
                  href={`/text-to-speech?voiceId=${encodeURIComponent(voice.id)}`}
                />
              }
            >
              <Mic className="size-4 text-foreground" />

              <span className="font-medium">Use this voice</span>
            </DropdownMenuItem>

            {voice.canDelete && (
              <DropdownMenuItem
                onClick={() => setShowDeleteDialog(true)}
                className={"text-destructive focus:text-destructive"}
              >
                <Trash2 className="size-4 text-destructive" />

                <span className="font-medium">Delete voice</span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <p className="line-clamp-2 min-h-8 text-xs leading-relaxed text-muted-foreground">
        {voice.description}
      </p>

      <div className="flex items-center justify-between gap-3 border-t border-dashed pt-3">
        <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-foreground/80">
          <span className="size-1.5 shrink-0 rounded-full bg-primary" />
          <span className="truncate">
            {VOICE_CATEGORY_LABELS[voice.category]}
          </span>
        </span>

        <Button
          variant={"outline"}
          size={"sm"}
          className={"shrink-0 rounded-full"}
          onClick={togglePlay}
          disabled={isLoading}
          aria-label={
            isLoading
              ? "Loading voice preview"
              : isPlaying
                ? "Pause voice preview"
                : "Play voice preview"
          }
        >
          {isLoading ? <Spinner /> : isPlaying ? <Pause /> : <Play />}
          {isPlaying ? "Pause" : "Preview"}
        </Button>
      </div>

      {voice.canDelete && (
        <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete voice</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete &quot;{voice.name}&quot;? This
                action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>

            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleteMutation.isPending}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                variant={"destructive"}
                disabled={deleteMutation.isPending}
                onClick={(e) => {
                  e.preventDefault();
                  deleteMutation.mutate(
                    { id: voice.id },
                    { onSuccess: () => setShowDeleteDialog(false) },
                  );
                }}
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
