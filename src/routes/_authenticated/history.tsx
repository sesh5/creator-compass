import { createFileRoute, Link } from "@tanstack/react-router";
import { ListChecks, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Avatar, Empty, IconButton, PageHeader } from "@/components/Primitives";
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
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { dayLabel, errorText, formatNumber, formatTime, plural } from "@/lib/format";
import type { HistoryEntry } from "@/lib/history.functions";
import { useDeleteHistory, useHistory } from "@/lib/use-history";
import { useProfile } from "@/lib/use-project";
import { useWatchlist } from "@/lib/use-watchlist";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/history")({
  head: () => ({
    meta: [{ title: "History | CreatorArena" }, { name: "robots", content: "noindex" }],
  }),
  component: HistoryPage,
});

const SHOW = {
  all: "Everything",
  lookup: "Searches",
  channel: "Channels opened",
  suggest: "Suggestions",
} as const;

function HistoryPage() {
  const { data: history, isPending, error, refetch } = useHistory();
  const { data: watchlist } = useWatchlist();
  const { data: profile } = useProfile();
  const remove = useDeleteHistory();
  const [show, setShow] = useState<keyof typeof SHOW>("all");
  const [clearing, setClearing] = useState(false);

  // Searches carry the channel pictures. Opened channels borrow them from there.
  const pictures = new Map<string, string>();
  for (const w of watchlist ?? [])
    if (w.thumbnail_url) pictures.set(w.competitor_channel_id, w.thumbnail_url);
  for (const h of history ?? []) {
    const channels =
      h.kind === "lookup" ? h.results.channels : h.kind === "suggest" ? h.results.competitors : [];
    for (const c of channels) if (c.thumbnail_url) pictures.set(c.channel_id, c.thumbnail_url);
  }

  const days = new Map<string, HistoryEntry[]>();
  for (const h of history ?? []) {
    if (show !== "all" && h.kind !== show) continue;
    const day = dayLabel(h.created_at);
    days.set(day, [...(days.get(day) ?? []), h]);
  }
  const projectName = (id: string | null) => profile?.projects?.find((p) => p.id === id)?.name;

  return (
    <div className="max-w-[860px]">
      <PageHeader
        title="History"
        action={
          !!history?.length && (
            <Button variant="outline" onClick={() => setClearing(true)}>
              Clear all history
            </Button>
          )
        }
      >
        Only you can see this. Each entry is deleted after 30 days.
      </PageHeader>

      {!!history?.length && (
        <div role="group" aria-label="Show" className="mb-7 flex flex-wrap gap-2">
          {(Object.entries(SHOW) as [keyof typeof SHOW, string][]).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={show === k}
              onClick={() => setShow(k)}
              className={cn(
                "h-9 rounded-md px-3 text-[15px]",
                show === k ? "bg-primary text-primary-foreground" : "bg-secondary hover:bg-border",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {error ? (
        <Empty action={<Button onClick={() => refetch()}>Try again</Button>}>
          {errorText(error, "Your history did not load.")}
        </Empty>
      ) : isPending ? (
        <Skeleton className="h-40 rounded-md" />
      ) : days.size === 0 ? (
        <Empty>
          {history?.length
            ? "Nothing of this kind in the last 30 days."
            : "Nothing yet. Channels you search for and open will be listed here."}
        </Empty>
      ) : (
        [...days].map(([day, entries]) => (
          <section key={day} className="mb-9">
            <h2 className="mb-2">{day}</h2>
            <ul className="border-t">
              {entries.map((h) => (
                <li key={h.id} className="flex items-center gap-4 border-b py-3">
                  <Entry entry={h} pictures={pictures} project={projectName(h.project_id)} />
                  <time
                    dateTime={h.created_at}
                    className="ml-auto shrink-0 text-sm text-muted-foreground"
                  >
                    {formatTime(h.created_at)}
                  </time>
                  <IconButton
                    label={`Remove ${h.query}`}
                    onClick={() => remove.mutate(h.id)}
                    className="-mr-2"
                  >
                    <Trash2 />
                  </IconButton>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <AlertDialog open={clearing} onOpenChange={setClearing}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear all history?</AlertDialogTitle>
            <AlertDialogDescription>
              Your searches, suggested channels and opened channels are deleted for all your
              projects. Your watchlists, ideas and results stay. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => remove.mutate(undefined)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Clear history
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Entry({
  entry: h,
  pictures,
  project,
}: {
  entry: HistoryEntry;
  pictures: Map<string, string>;
  project?: string;
}) {
  const icon = "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary";
  const name = "block truncate font-semibold hover:underline";
  const detail = "block truncate text-sm text-muted-foreground";
  if (h.kind === "channel")
    return (
      <>
        <Avatar src={pictures.get(h.results.channel_id)} name={h.query} className="h-10 w-10" />
        <div className="min-w-0">
          <Link
            to="/teardown/$channelId"
            params={{ channelId: h.results.channel_id }}
            className={name}
          >
            {h.query}
          </Link>
          <span className={detail}>
            Channel opened, {formatNumber(h.results.subscriber_count)} subscribers
          </span>
        </div>
      </>
    );
  if (h.kind === "suggest")
    return (
      <>
        <span className={icon}>
          <ListChecks className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0">
          <Link to="/discover" search={{ list: h.id }} className={name}>
            {plural(h.results.competitors.length, "suggested channel")}
          </Link>
          <span className={detail}>
            For {h.query}
            {project && `, in ${project}`}
          </span>
        </div>
      </>
    );
  return (
    <>
      <span className={icon}>
        <Search className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <Link to="/search" search={{ q: h.query }} className={name}>
          {h.query}
        </Link>
        <span className={detail}>
          {h.results.channels.length
            ? h.results.channels
                .slice(0, 3)
                .map((c) => c.channel_name)
                .join(", ")
            : "No channel found"}
        </span>
      </div>
    </>
  );
}
