"use client";

import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTRPC } from "@/trpc/client";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Spinner } from "@/components/ui/spinner";
import { VoicePreviewPanel } from "./voice-preview-panel";
import { VoicePreviewMobile } from "./voice-preview-mobile";
import VoicePreviewPlaceholder from "./voice-preview-placeholder";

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

  const { data } = useQuery(
    trpc.generations.getById.queryOptions({ id: generationId }),
  );

  if (!data) {
    return (
      <div className="flex flex-1 items-center justify-center border-t">
        <Spinner className="size-5 text-muted-foreground" />
      </div>
    );
  }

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
