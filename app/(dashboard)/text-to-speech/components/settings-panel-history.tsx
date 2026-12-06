import { VoiceAvatar } from "@/components/voicer-avatar/voice-avatar";
import { useTRPC } from "@/trpc/client";
import { useSuspenseQuery } from "@tanstack/react-query";
import { AudioLines, AudioWaveform, Clock } from "lucide-react";
import Link from "next/link";
import React from "react";
import { formatDistanceToNow } from "date-fns";
import { DeleteGenerationButton } from "./delete-generation-button";
import { StatusLabel } from "./generation-status";

const SettingsPanelHistory = () => {
  const trpc = useTRPC();

  const { data: generations } = useSuspenseQuery(
    trpc.generations.getAll.queryOptions(),
  );

  if (!generations.length)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-8">
        <div className="relative flex w-25 items-center justify-center">
          <div className="absolute left-0 -rotate-30 rounded-full bg-muted p-3">
            <AudioLines className="size-4 text-muted-foreground" />
          </div>

          <div className="relative z-10 rounded-full bg-foreground p-3">
            <AudioWaveform className="size-4 text-background" />
          </div>

          <div className="absolute right-0 rotate-30 rounded-full bg-muted p-3">
            <Clock className="size-4 text-muted-foreground" />
          </div>
        </div>

        <p className="font-semibold tracking-tight text-foreground">
          No generations yet
        </p>
        <p className="max-w-48 text-center text-xs text-muted-foreground">
          Generate some audio and it will appear here. Generations are removed
          after 90 days.
        </p>
      </div>
    );

  return (
    <div>
      {generations.map((generation) => (
        <div key={generation.id} className="group relative">
          <Link
            href={`/text-to-speech/${generation.id}`}
            className={`flex items-center gap-3 rounded-lg p-3
      text-left transition-colors hover:bg-muted ${generation.canDelete ? "pr-12" : ""}`}
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="truncate text-sm font-medium text-foreground">
                {generation.text}
              </p>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <VoiceAvatar
                  seed={generation.id ?? generation.voiceName}
                  name={generation.voiceName}
                  className="shrink-0"
                />
                <span>{generation.voiceName}</span>
                <span>&middot;</span>
                <StatusLabel status={generation.status} />
                {generation.status !== "COMPLETED" && <span>&middot;</span>}
                <span>
                  {formatDistanceToNow(new Date(generation.createdAt), {
                    addSuffix: true,
                  })}
                </span>
              </div>
            </div>
          </Link>

          {generation.canDelete && (
            <DeleteGenerationButton
              id={generation.id}
              className="absolute right-2 top-1/2 -translate-y-1/2 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
            />
          )}
        </div>
      ))}
      <p className="p-3 text-center text-xs text-muted-foreground">
        Generations are removed after 90 days.
      </p>
    </div>
  );
};

export default SettingsPanelHistory;
