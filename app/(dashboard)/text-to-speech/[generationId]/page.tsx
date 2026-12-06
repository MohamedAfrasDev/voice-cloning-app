import { Suspense } from "react";
import { HydrateClient, prefetch, trpc } from "@/trpc/server";
import Loading from "../loading";
import TextToSpeechLayout from "../components/text-to-speech-layout";
import TextToSpeechDetailView from "../components/text-to-speech-detail-view";

export default function TextToSpeechDetailPage({
  params,
}: {
  params: Promise<{ generationId: string }>;
}) {
  // The layout (header) is outside Suspense so it shows while data loads.
  return (
    <TextToSpeechLayout>
      <Suspense fallback={<Loading />}>
        <DetailContent params={params} />
      </Suspense>
    </TextToSpeechLayout>
  );
}

async function DetailContent({
  params,
}: {
  params: Promise<{ generationId: string }>;
}) {
  const { generationId } = await params;

  prefetch(trpc.generations.getById.queryOptions({ id: generationId }));
  prefetch(trpc.voices.getAll.queryOptions());

  prefetch(trpc.generations.getAll.queryOptions());

  return (
    <HydrateClient>
      {/* Keyed so opening another generation resets the shown preview. */}
      <TextToSpeechDetailView
        key={generationId}
        generationId={generationId}
      />
    </HydrateClient>
  );
}
