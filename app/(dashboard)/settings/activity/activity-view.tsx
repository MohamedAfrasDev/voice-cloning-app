"use client";

import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTRPC } from "@/trpc/client";
import { AUDIT_ACTION_VALUES } from "@/lib/audit-actions";
import { AUDIT_LABELS, auditDetail, auditLabel } from "@/lib/audit-labels";

const ALL = "all";

export function ActivityView() {
  const trpc = useTRPC();
  const [action, setAction] = useState(ALL);

  const query = useInfiniteQuery(
    trpc.audit.list.infiniteQueryOptions(
      { action: action === ALL ? undefined : action },
      { getNextPageParam: (last) => last.nextCursor ?? undefined },
    ),
  );

  const events = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 p-4 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Select value={action} onValueChange={(v) => v && setAction(v)}>
          <SelectTrigger className="w-56" aria-label="Filter by action">
            <SelectValue>
              {action === ALL ? "All activity" : auditLabel(action)}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All activity</SelectItem>
            {AUDIT_ACTION_VALUES.map((value) => (
              <SelectItem key={value} value={value}>
                {AUDIT_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<a href="/api/audit/export" download />}
        >
          <Download className="size-4" />
          Export CSV
        </Button>
      </div>

      {query.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          Couldn&apos;t load the activity. Please retry.
        </p>
      ) : events.length === 0 ? (
        <p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
          Nothing here yet. Changes to members, voices and billing will appear
          as they happen.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {events.map((event) => {
            const detail = auditDetail(event.metadata);
            return (
              <li key={event.id} className="flex flex-col gap-0.5 p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-medium">
                    {auditLabel(event.action)}
                    {detail && (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {detail}
                      </span>
                    )}
                  </p>
                  <time
                    dateTime={event.createdAt.toISOString()}
                    title={event.createdAt.toLocaleString()}
                    className="text-xs text-muted-foreground"
                  >
                    {formatDistanceToNow(event.createdAt, { addSuffix: true })}
                  </time>
                </div>
                <p className="text-xs text-muted-foreground">
                  by {event.actorName ?? "a former member or the system"}
                  {event.ip ? ` · ${event.ip}` : ""}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      {query.hasNextPage && (
        <div className="flex justify-center">
          <Button
            variant="outline"
            onClick={() => query.fetchNextPage()}
            disabled={query.isFetchingNextPage}
          >
            {query.isFetchingNextPage ? "Loading…" : "Load more"}
          </Button>
        </div>
      )}
    </div>
  );
}
