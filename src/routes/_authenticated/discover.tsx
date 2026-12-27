import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ChannelRow } from "@/components/ChannelRow";
import { BarKey, Empty, PageHeader } from "@/components/Primitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { VideoCard } from "@/components/VideoCard";
import { discoverCompetitors, getWatchlistVideos } from "@/lib/discovery.functions";
import { errorText, formatDay, plural } from "@/lib/format";
import { getSuggestions } from "@/lib/history.functions";
import { pickPeerBand } from "@/lib/peer-band";
import { useProfile } from "@/lib/use-project";
import { useWatchlist } from "@/lib/use-watchlist";

export const Route = createFileRoute("/_authenticated/discover")({
  head: () => ({
    meta: [
      { title: "Discover | CreatorArena" },
      {
        name: "description",
        content:
          "Find YouTube channels on your subject that are within reach of your size, and see which of their videos got more views than they have subscribers.",
      },
      { property: "og:title", content: "Discover | CreatorArena" },
      {
        property: "og:description",
        content:
          "Find YouTube channels on your subject that are within reach of your size, and see which of their videos got more views than they have subscribers.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://creatorarena.lovable.app/discover" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "https://creatorarena.lovable.app/discover" }],
  }),
  validateSearch: (s: Record<string, unknown>): { list?: string } => ({
    list: typeof s.list === "string" ? s.list : undefined,
  }),
  component: Discover,
});

type Saved = NonNullable<Awaited<ReturnType<typeof getSuggestions>>>;

function Discover() {
  const router = useRouter();
  const { data: profile } = useProfile();
  const { data: watchlist } = useWatchlist();

  useEffect(() => {
    if (profile && !profile.onboarded) router.navigate({ to: "/onboarding" });
  }, [profile, router]);

  const empty = watchlist?.length === 0;
  return (
    <div>
      {empty ? (
        <PageHeader title="Start with a few channels">
          Pick three to five channels on your subject that are a little bigger than yours. Search
          for one you know at the top of the page, or let us suggest some.
        </PageHeader>
      ) : (
        <PageHeader title="Top recent videos from your watchlist">
          Compared with how many subscribers each channel has, so a small channel's good week shows
          up too.
        </PageHeader>
      )}

      {!empty && <TopVideos ready={!!watchlist} />}

      {!empty && (
        <section className="mb-14">
          <h2 className="mb-3">Your watchlist</h2>
          {watchlist ? (
            <ul className="border-t">
              {watchlist.map((w) => (
                <ChannelRow
                  key={w.id}
                  channel={{
                    channel_id: w.competitor_channel_id,
                    channel_name: w.channel_name,
                    subscriber_count: w.subscriber_count ?? 0,
                    thumbnail_url: w.thumbnail_url,
                    niche_tag: w.niche_tag,
                    why_watch: w.why_watch,
                  }}
                  note={w.why_watch === "Added manually" ? null : w.why_watch}
                  watchlist
                />
              ))}
            </ul>
          ) : (
            <Skeleton className="h-20 rounded-md" />
          )}
        </section>
      )}

      <SuggestedChannels />
    </div>
  );
}

const CHANNEL_ORDERS = {
  best: "Best match first",
  small: "Smallest first",
  large: "Largest first",
} as const;

function SuggestedChannels() {
  const { list: listId } = Route.useSearch();
  const navigate = Route.useNavigate();
  const qc = useQueryClient();
  const discoverFn = useServerFn(discoverCompetitors);
  const savedFn = useServerFn(getSuggestions);
  const section = useRef<HTMLElement>(null);
  const [order, setOrder] = useState<keyof typeof CHANNEL_ORDERS>("best");
  const { data: profile } = useProfile();
  const projectId = profile?.active_project?.id ?? null;
  const band = pickPeerBand(profile?.subscriber_count ?? 0);

  const { data: saved } = useQuery({
    queryKey: ["suggestions", projectId, listId ?? "newest"],
    queryFn: () => savedFn({ data: { id: listId } }),
    enabled: !!projectId,
    staleTime: 5 * 60_000,
  });
  const find = useMutation({
    mutationFn: async () => ({ projectId, found: await discoverFn() }),
    onSuccess: ({ projectId: id, found }) => {
      qc.setQueryData(["suggestions", id, "newest"], found);
      qc.invalidateQueries({ queryKey: ["history"] });
      if (listId) navigate({ search: {}, resetScroll: false });
    },
    onError: (e) => toast.error(errorText(e, "The search failed. Try again.")),
  });

  // Someone who came from the history page wants this list, which can be below the first screen.
  useEffect(() => {
    if (listId && saved) section.current?.scrollIntoView();
  }, [listId, saved]);

  if (!profile?.onboarded) return null;
  return (
    <section ref={section} className="scroll-mt-32">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div>
          <h2>Suggested channels</h2>
          <p className="mt-1 max-w-[70ch] text-muted-foreground">
            About {(profile.niche_keywords ?? []).join(", ")}, with {band.label} subscribers.{" "}
            <Link to="/projects" className="link">
              Change this
            </Link>
          </p>
        </div>
        <Button onClick={() => find.mutate()} disabled={find.isPending}>
          {find.isPending && <Loader2 className="animate-spin" />}
          {find.isPending
            ? "Searching YouTube"
            : saved
              ? "Search again"
              : "Suggest channels for me"}
        </Button>
      </div>
      {saved && (
        <Suggestions
          saved={saved}
          order={order}
          onOrder={setOrder}
          mySubs={profile.subscriber_count ?? 0}
        />
      )}
    </section>
  );
}

function Suggestions({
  saved,
  order,
  onOrder,
  mySubs,
}: {
  saved: Saved;
  order: keyof typeof CHANNEL_ORDERS;
  onOrder: (o: keyof typeof CHANNEL_ORDERS) => void;
  mySubs: number;
}) {
  const list = [...saved.data.competitors];
  if (order !== "best")
    list.sort((a, b) => (a.subscriber_count - b.subscriber_count) * (order === "small" ? 1 : -1));
  if (!list.length)
    return (
      <Empty
        action={
          <Button asChild variant="outline">
            <Link to="/projects">Edit keywords</Link>
          </Button>
        }
      >
        No channel in your size range matched your keywords. Try words a viewer would type, such as
        a tool, a place or a dish.
      </Empty>
    );
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Found on {formatDay(saved.at)}, from {plural(saved.data.candidate_count, "channel")}{" "}
          checked.
          {saved.data.user_subs !== mySubs &&
            " Your size has changed since then, so search again for a better fit."}
        </p>
        {list.length > 1 && (
          <Pick
            label="Order suggestions"
            value={order}
            onChange={onOrder}
            options={CHANNEL_ORDERS}
          />
        )}
      </div>
      <ul className="border-t">
        {list.map((c) => (
          <ChannelRow key={c.channel_id} channel={c} note={c.why_watch} />
        ))}
      </ul>
    </>
  );
}

function Pick<K extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: K;
  onChange: (v: K) => void;
  options: Record<K, string>;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as K)}
      className="h-10 min-w-[9rem] flex-1 rounded-md border border-input bg-background px-2.5 text-[15px] sm:max-w-[14rem] sm:flex-none"
    >
      {(Object.entries(options) as [K, string][]).map(([k, text]) => (
        <option key={k} value={k}>
          {text}
        </option>
      ))}
    </select>
  );
}

const VIDEO_ORDERS = {
  score: "Furthest past their size",
  views: "Most views",
  date: "Newest",
} as const;

const FIRST = 8;

function TopVideos({ ready }: { ready: boolean }) {
  const videosFn = useServerFn(getWatchlistVideos);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["watchlist-videos"],
    queryFn: () => videosFn(),
    enabled: ready,
  });
  const [order, setOrder] = useState<keyof typeof VIDEO_ORDERS>("score");
  const [channel, setChannel] = useState("all");
  const [showAll, setShowAll] = useState(false);

  const all = data?.videos ?? [];
  const channels = Object.fromEntries(all.map((v) => [v.channel_id, v.channel_name]));
  const active = channel in channels ? channel : "all";
  const list = all
    .filter((v) => active === "all" || v.channel_id === active)
    .sort((a, b) =>
      order === "views"
        ? b.views - a.views
        : order === "date"
          ? b.published_at.localeCompare(a.published_at)
          : b.outlier_score - a.outlier_score,
    );
  const max = Math.max(...list.map((v) => v.outlier_score), 1);
  const shown = showAll ? list : list.slice(0, FIRST);
  const grid = "grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

  return (
    <section aria-label="Top recent videos" className="mb-14">
      {all.length > 1 && (
        <div className="mb-5 flex gap-2">
          {Object.keys(channels).length > 1 && (
            <Pick
              label="Show videos from"
              value={active}
              onChange={setChannel}
              options={{ all: "All channels", ...channels }}
            />
          )}
          <Pick label="Order videos" value={order} onChange={setOrder} options={VIDEO_ORDERS} />
        </div>
      )}
      {isPending ? (
        <div className={grid}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="aspect-video rounded-md" />
          ))}
        </div>
      ) : isError ? (
        <Empty action={<Button onClick={() => refetch()}>Try again</Button>}>
          These videos did not load.
        </Empty>
      ) : list.length === 0 ? (
        <Empty>
          Press See what works on a channel below. Its best recent videos will then appear here.
        </Empty>
      ) : (
        <>
          <ul className={grid}>
            {shown.map((v) => (
              <VideoCard
                key={`${v.channel_id}-${v.video_id}`}
                video={v}
                max={max}
                channel={v.channel_name}
                channelId={v.channel_id}
              />
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <BarKey />
            {list.length > FIRST && (
              <Button variant="outline" onClick={() => setShowAll(!showAll)}>
                {showAll ? "Show fewer" : `Show all ${list.length}`}
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
