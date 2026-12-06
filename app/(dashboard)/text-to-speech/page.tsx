import { Suspense } from "react";
import { Metadata } from "next";
import Loading from "./loading";
import TextToSpeechLayout from "./components/text-to-speech-layout";
import TextToSpeechView from "./components/text-to-speech-view";
import { HydrateClient, prefetch, trpc } from "@/trpc/server";

export const metadata: Metadata = { title: "Text to Speech" };

export default function TexttoSpeechPage({
  searchParams,
}: {
  searchParams: Promise<{ text?: string; voiceId?: string }>;
}) {
  // The layout (header) is outside Suspense so it shows while data loads.
  return (
    <TextToSpeechLayout>
      <Suspense fallback={<Loading />}>
        <TextToSpeechContent searchParams={searchParams} />
      </Suspense>
    </TextToSpeechLayout>
  );
}

// Runtime data (searchParams) is read inside Suspense so the shell can stream.
async function TextToSpeechContent({
  searchParams,
}: {
  searchParams: Promise<{ text?: string; voiceId?: string }>;
}) {
  const { text, voiceId } = await searchParams;
  prefetch(trpc.voices.getAll.queryOptions());
  prefetch(trpc.generations.getAll.queryOptions());

  return (
    <HydrateClient>
      <TextToSpeechView initialValues={{ text, voiceId }} />
    </HydrateClient>
  );
}
