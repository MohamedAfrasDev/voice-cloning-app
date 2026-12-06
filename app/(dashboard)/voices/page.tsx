import { Metadata } from "next";
import { SearchParams } from "nuqs/server";
import React, { Suspense } from "react";
import { voiceSearchParamsCache } from "../features/voices/lib/params";
import { prefetch, trpc, HydrateClient } from "@/trpc/server";
import { VoicesView } from "../features/voices/views/voices-view";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "Voices" };

export default function VoicesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  return (
    <Suspense fallback={<VoicesLoading />}>
      <VoicesContent searchParams={searchParams} />
    </Suspense>
  );
}

// Runtime data (searchParams) is read inside Suspense so the shell can stream.
async function VoicesContent({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { query } = await voiceSearchParamsCache.parse(searchParams);
  prefetch(trpc.voices.getAll.queryOptions({ query }));
  return (
    <HydrateClient>
      <VoicesView />
    </HydrateClient>
  );
}

function VoicesLoading() {
  return (
    <div className="flex-1 space-y-10 overflow-y-auto p-3 lg:p-6">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-10 w-full max-w-sm" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-5 w-32" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
