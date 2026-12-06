"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "@/trpc/client";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Spinner } from "@/components/ui/spinner";
import { VoicePreviewPanel } from "./voice-preview-panel";
import { VoicePreviewMobile } from "./voice-preview-mobile";
import VoicePreviewPlaceholder from "./voice-preview-placeholder";
import {
  FailedPanel,
  GeneratingPanel,
  isInProgress,
} from "./generation-status";

// How often to ask whether the audio is ready.
const POLL_MS = 1500;

/**
 * Tracks which generation the preview shows. A new one swaps the preview in
 * place and only rewrites the address bar, so the page doesn't navigate or
 * reload.
 */
export function useGenerationPreview(initialId: string | null) {
  const [generationId, setGenerationId] = useState(initialId);

  const showGeneration = useCallback((id: string) => {
    setGenerationId(id);
    window.history.replaceState(null, "", `/text-to-speech/${id}`);
  }, []);

  return { generationId, showGeneration };
}

/** The voice preview area: the placeholder until there is a generation. */
export function GenerationPreview({
  generationId,
}: {
  generationId: string | null;
}) {
  if (!generationId) return <VoicePreviewPlaceholder />;
  return <LoadedPreview key={generationId} generationId={generationId} />;
}

function LoadedPreview({ generationId }: { generationId: string }) {
  const trpc = useTRPC();
  // Matches the `lg` breakpoint used by the layout.
  const isDesktop = useMediaQuery("(min-width: 64rem)");

  const queryClient = useQueryClient();

  const { data } = useQuery({
    ...trpc.generations.getById.queryOptions({ id: generationId }),
    // Keeps asking while the speech is being made, then stops.
    refetchInterval: (query) =>
      query.state.data && !isInProgress(query.state.data.status)
        ? false
        : POLL_MS,
  });

  // Tell the user once, and refresh the history, when it finishes. Opening an
  // already finished generation stays silent.
  const sawInProgress = useRef(false);
  const status = data?.status;
  useEffect(() => {
    if (!status) return;
    if (isInProgress(status)) {
      sawInProgress.current = true;
      return;
    }
    if (!sawInProgress.current) return;
    sawInProgress.current = false;

    void queryClient.invalidateQueries(trpc.generations.getAll.queryFilter());
    if (status === "COMPLETED") toast.success("Audio generated successfully!");
    else toast.error("Generation failed");
  }, [status, queryClient, trpc]);

  if (!data) {
    return (
      <div className="flex flex-1 items-center justify-center border-t">
        <Spinner className="size-5 text-muted-foreground" />
      </div>
    );
  }

  if (isInProgress(data.status)) return <GeneratingPanel text={data.text} />;
  if (data.status === "FAILED") return <FailedPanel message={data.error} />;

  const voice = { id: data.voiceId ?? undefined, name: data.voiceName };

  // Mount only one player: a hidden one would still autoplay.
  if (isDesktop === false) {
    return (
      <VoicePreviewMobile
        audioUrl={data.audioUrl}
        voice={voice}
        text={data.text}
      />
    );
  }
  if (isDesktop === true) {
    return (
      <VoicePreviewPanel
        audioUrl={data.audioUrl}
        voice={voice}
        text={data.text}
      />
    );
  }
  return null;
}
