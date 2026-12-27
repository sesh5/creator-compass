import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Plus, Search, Telescope, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Avatar,
  BarKey,
  CopyIcon,
  Empty,
  IconButton,
  PageHeader,
  SizeBar,
  Thumb,
  Views,
} from "@/components/Primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  addToWatchlist,
  discoverCompetitors,
  getWatchlist,
  getWatchlistVideos,
  removeFromWatchlist,
  searchCompetitorByQuery,
} from "@/lib/discovery.functions";
import {
  channelUrl,
  errorText,
  formatDay,
  formatNumber,
  formatTimes,
  ideaFrom,
  plural,
} from "@/lib/format";
import { pickPeerBand } from "@/lib/peer-band";
import { useProfile } from "@/lib/use-project";

export const Route = createFileRoute("/_authenticated/discover")({
  head: () => ({
    meta: [
      { title: "Discover competitors — CreatorArena" },
      {
        name: "description",
        content:
          "Find achievable YouTube competitors in your niche — channels within reach of your size, and see which of their videos beat their own audience.",
      },
      { property: "og:title", content: "Discover competitors — CreatorArena" },
      {
        property: "og:description",
        content:
          "Spot achievable YouTube competitors in your niche and add them to your watchlist to power your weekly plan.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://creatorarena.lovable.app/discover" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "https://creatorarena.lovable.app/discover" }],
  }),
  component: Discover,
});

type Channel = {
  channel_id: string;
  channel_name: string;
  subscriber_count: number;
  thumbnail_url?: string | null;
  niche_tag?: string | null;
  why_watch?: string | null;
};
type Suggestions = Awaited<ReturnType<typeof discoverCompetitors>>;
type Saved = { at: string; data: Suggestions };

const savedKey = (projectId: string) => `ca-suggestions:${projectId}`;

/** A search uses a large part of the day's YouTube allowance, so its answer outlives a page reload. */
function loadSaved(projectId: string | null): Saved | null {
  if (!projectId) return null;
  try {
    return JSON.parse(localStorage.getItem(savedKey(projectId)) ?? "null") as Saved | null;
  } catch {
    return null;
  }
}

function Discover() {
  const router = useRouter();
  const qc = useQueryClient();
  const watchFn = useServerFn(getWatchlist);
  const discoverFn = useServerFn(discoverCompetitors);
  const addFn = useServerFn(addToWatchlist);
  const removeFn = useServerFn(removeFromWatchlist);
  const searchFn = useServerFn(searchCompetitorByQuery);
  const [query, setQuery] = useState("");

  const { data: profile } = useProfile();
  const projectId = profile?.active_project?.id ?? null;
  const mySubs = profile?.subscriber_count ?? 0;

  useEffect(() => {
    if (profile && !profile.onboarded) router.navigate({ to: "/onboarding" });
  }, [profile, router]);

  const { data: watchlist } = useQuery({ queryKey: ["watchlist"], queryFn: () => watchFn() });
  const watched = new Set((watchlist ?? []).map((w) => w.competitor_channel_id));

  const { data: saved } = useQuery({
    queryKey: ["suggestions", projectId],
    queryFn: () => loadSaved(projectId),
    enabled: !!projectId,
    staleTime: Infinity,
  });
  const find = useMutation({
    mutationFn: async () => ({ projectId, data: await discoverFn() }),
    onSuccess: ({ projectId: id, data }) => {
      const entry: Saved = { at: new Date().toISOString(), data };
      if (!id) return;
      qc.setQueryData(["suggestions", id], entry);
      try {
        localStorage.setItem(savedKey(id), JSON.stringify(entry));
      } catch {
        // Storage can be full or blocked. The list still shows until the page is closed.
      }
    },
    onError: (e) => toast.error(errorText(e, "The search failed. Try again.")),
  });

  const lookup = useMutation({
    mutationFn: (q: string) => searchFn({ data: { query: q } }),
    onError: (e) => toast.error(errorText(e, "The search failed. Try again.")),
  });

  const refreshWatch = () => {
    qc.invalidateQueries({ queryKey: ["watchlist"] });
    qc.invalidateQueries({ queryKey: ["watchlist-videos"] });
  };
  const add = useMutation({
    mutationFn: (c: Channel) =>
      addFn({
        data: {
          channel_id: c.channel_id,
          channel_name: c.channel_name,
          subscriber_count: c.subscriber_count,
          thumbnail_url: c.thumbnail_url,
          niche_tag: c.niche_tag,
          why_watch: c.why_watch,
        },
      }),
    onSuccess: refreshWatch,
    onError: (e) => toast.error(errorText(e, "Could not save that channel")),
  });
  const remove = useMutation({
    mutationFn: (c: Channel) => removeFn({ data: { channel_id: c.channel_id } }),
    onSuccess: (_r, c) => {
      refreshWatch();
      toast(`Removed ${c.channel_name}`, {
        action: { label: "Undo", onClick: () => add.mutate(c) },
      });
    },
    onError: (e) => toast.error(errorText(e, "Could not remove that channel")),
  });

  const rowProps = (c: Channel) => ({
    channel: c,
    mySubs,
    saved: watched.has(c.channel_id),
    busy:
      (add.isPending && add.variables?.channel_id === c.channel_id) ||
      (remove.isPending && remove.variables?.channel_id === c.channel_id),
    onToggle: () => (watched.has(c.channel_id) ? remove.mutate(c) : add.mutate(c)),
  });

  const keywords = profile?.niche_keywords ?? [];
  const band = pickPeerBand(mySubs);

  return (
    <div>
      <PageHeader title="Channels to learn from">
        Save channels a little bigger than yours. Their best videos show what your viewers already
        want.
      </PageHeader>

      <section aria-label="Find channels" className="mb-10">
        <div className="flex flex-col gap-2 lg:flex-row">
          <form
            role="search"
            className="flex flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (query.trim()) lookup.mutate(query.trim());
            }}
          >
            <Input
              type="search"
              aria-label="Channel link, @handle or name"
              placeholder="Channel link, @handle or name"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value) lookup.reset();
              }}
              className="h-10"
            />
            <Button
              type="submit"
              variant="outline"
              className="h-10"
              disabled={lookup.isPending || !query.trim()}
            >
              {lookup.isPending ? <Loader2 className="animate-spin" /> : <Search />}
              Look up
            </Button>
          </form>
          <Button
            className="h-10"
            onClick={() => find.mutate()}
            disabled={find.isPending || !profile?.onboarded}
          >
            {find.isPending ? <Loader2 className="animate-spin" /> : <Telescope />}
            {find.isPending ? "Searching YouTube" : "Suggest channels for me"}
          </Button>
        </div>
        {profile?.onboarded && (
          <p className="mt-2.5 text-sm text-muted-foreground">
            Suggestions match <span className="text-foreground">{keywords.join(", ")}</span> and
            have <span className="text-foreground">{band.label}</span> subscribers.{" "}
            <Link to="/projects" className="link">
              Change
            </Link>
          </p>
        )}
      </section>

      {lookup.data && (
        <section className="mb-12">
          <SectionHead
            title={`Results for ${lookup.data.query}`}
            aside={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  lookup.reset();
                  setQuery("");
                }}
              >
                Clear
              </Button>
            }
          />
          {lookup.data.results.length === 0 ? (
            <Empty>
              YouTube returned no channel for that. The channel's link or @handle always finds the
              exact one.
            </Empty>
          ) : (
            <ul className="border-t">
              {lookup.data.results.map((c) => (
                <ChannelRow
                  key={c.channel_id}
                  {...rowProps({ ...c, niche_tag: "manual", why_watch: null })}
                  note={c.description}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      {saved && (
        <SuggestionList
          saved={saved}
          mySubs={mySubs}
          rowProps={rowProps}
          onDismiss={() => {
            if (projectId) localStorage.removeItem(savedKey(projectId));
            qc.setQueryData(["suggestions", projectId], null);
          }}
        />
      )}

      <WorkingNow hasWatchlist={!!watchlist?.length} />

      <section>
        <SectionHead title="Your watchlist" />
        {watchlist?.length ? (
          <ul className="border-t">
            {watchlist.map((w) => (
              <ChannelRow
                key={w.id}
                {...rowProps({
                  channel_id: w.competitor_channel_id,
                  channel_name: w.channel_name,
                  subscriber_count: w.subscriber_count ?? 0,
                  thumbnail_url: w.thumbnail_url,
                  niche_tag: w.niche_tag,
                  why_watch: w.why_watch,
                })}
                note={w.why_watch === "Added manually" ? null : w.why_watch}
                watchlist
              />
            ))}
          </ul>
        ) : watchlist ? (
          <Empty>
            No channels saved yet. Look one up by name, or let the app suggest some from your
            keywords. Three to five is plenty to start.
          </Empty>
        ) : (
          <Skeleton className="h-20 rounded-md" />
        )}
      </section>
    </div>
  );
}

function SectionHead({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2>{title}</h2>
      {aside}
    </div>
  );
}

function ChannelRow({
  channel: c,
  mySubs,
  saved,
  busy,
  note,
  watchlist,
  onToggle,
}: {
  channel: Channel;
  mySubs: number;
  saved: boolean;
  busy: boolean;
  note?: string | null;
  watchlist?: boolean;
  onToggle: () => void;
}) {
  return (
    <li className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 border-b py-3.5 md:grid-cols-[2.75rem_minmax(0,1fr)_auto] md:items-center">
      <Avatar src={c.thumbnail_url} name={c.channel_name} className="h-11 w-11" />
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-2.5">
          <a
            href={channelUrl(c.channel_id)}
            target="_blank"
            rel="noreferrer"
            title="Open on YouTube"
            className="font-semibold hover:underline"
          >
            {c.channel_name}
          </a>
          <span className="text-sm text-muted-foreground">
            {formatNumber(c.subscriber_count)} subscribers
            {mySubs > 0 && `, ${formatTimes(c.subscriber_count / mySubs)} yours`}
          </span>
        </p>
        {note && <p className="line-clamp-2 max-w-[70ch] text-sm text-muted-foreground">{note}</p>}
      </div>
      <div className="col-start-2 flex items-center gap-2 md:col-start-3">
        <Button asChild variant="outline" size="sm">
          <Link to="/teardown/$channelId" params={{ channelId: c.channel_id }}>
            Teardown
          </Link>
        </Button>
        {watchlist ? (
          <IconButton label={`Remove ${c.channel_name}`} onClick={onToggle} disabled={busy}>
            <Trash2 />
          </IconButton>
        ) : (
          <Button
            size="sm"
            variant={saved ? "secondary" : "default"}
            onClick={onToggle}
            disabled={busy}
            aria-pressed={saved}
            className="w-[5.5rem]"
          >
            {saved ? <Check /> : <Plus />}
            {saved ? "Saved" : "Save"}
          </Button>
        )}
      </div>
    </li>
  );
}

const SUGGESTION_ORDERS = {
  best: "Best match first",
  small: "Smallest first",
  large: "Largest first",
} as const;

function SuggestionList({
  saved,
  mySubs,
  rowProps,
  onDismiss,
}: {
  saved: Saved;
  mySubs: number;
  rowProps: (c: Channel) => Omit<Parameters<typeof ChannelRow>[0], "note">;
  onDismiss: () => void;
}) {
  const [order, setOrder] = useState<keyof typeof SUGGESTION_ORDERS>("best");
  const list = [...saved.data.competitors];
  if (order !== "best")
    list.sort((a, b) => (a.subscriber_count - b.subscriber_count) * (order === "small" ? 1 : -1));

  return (
    <section className="mb-12">
      <SectionHead
        title="Suggested for you"
        aside={
          <div className="flex items-center gap-2">
            {list.length > 1 && (
              <Pick
                label="Order suggestions"
                value={order}
                onChange={setOrder}
                options={SUGGESTION_ORDERS}
              />
            )}
            <Button variant="ghost" size="sm" onClick={onDismiss}>
              Clear
            </Button>
          </div>
        }
      />
      <p className="mb-3 text-sm text-muted-foreground">
        Found on {formatDay(saved.at)}, from {plural(saved.data.candidate_count, "channel")}{" "}
        checked.
        {saved.data.user_subs !== mySubs &&
          " Your size has changed since then, so search again for a better fit."}
      </p>
      {list.length === 0 ? (
        <Empty
          action={
            <Button asChild variant="outline">
              <Link to="/projects">Edit keywords</Link>
            </Button>
          }
        >
          No channel in your size range matched your keywords. Try words a viewer would type, such
          as a tool, a place or a dish.
        </Empty>
      ) : (
        <ul className="border-t">
          {list.map((c) => (
            <ChannelRow key={c.channel_id} {...rowProps(c)} note={c.why_watch} />
          ))}
        </ul>
      )}
    </section>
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
      className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm sm:max-w-[13rem]"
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

function WorkingNow({ hasWatchlist }: { hasWatchlist: boolean }) {
  const videosFn = useServerFn(getWatchlistVideos);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["watchlist-videos"],
    queryFn: () => videosFn(),
    enabled: hasWatchlist,
  });
  const [order, setOrder] = useState<keyof typeof VIDEO_ORDERS>("score");
  const [channel, setChannel] = useState("all");
  const [showAll, setShowAll] = useState(false);

  if (!hasWatchlist) return null;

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
  const shown = showAll ? list : list.slice(0, 6);

  return (
    <section className="mb-12">
      <SectionHead
        title="Working for them right now"
        aside={
          all.length > 1 && (
            <div className="flex w-full gap-2 sm:w-auto">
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
          )
        }
      />
      {isLoading ? (
        <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="aspect-video rounded-md" />
          ))}
        </div>
      ) : isError ? (
        <Empty action={<Button onClick={() => refetch()}>Try again</Button>}>
          These videos did not load.
        </Empty>
      ) : list.length === 0 ? (
        <Empty>
          Open a teardown for a channel below and its best recent videos will appear here.
        </Empty>
      ) : (
        <>
          <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((v) => (
              <li key={`${v.channel_id}-${v.video_id}`} className="flex flex-col">
                <Thumb id={v.video_id} src={v.thumbnail} title={v.title} />
                <h3 className="mt-2.5 line-clamp-2 font-sans text-[15px] font-semibold leading-snug tracking-normal">
                  {v.title}
                </h3>
                <p className="mb-2.5 mt-0.5 text-[13px] text-muted-foreground">
                  {v.channel_name}, {formatDay(v.published_at)}
                </p>
                <div className="mt-auto space-y-2">
                  <SizeBar score={v.outlier_score} max={max} />
                  <Views views={v.views} score={v.outlier_score} />
                  <div className="flex items-center gap-1">
                    <Button asChild size="sm" variant="outline">
                      <Link to="/plan" search={{ idea: ideaFrom(v.title, v.channel_name) }}>
                        Make my version
                      </Link>
                    </Button>
                    <CopyIcon text={v.title} label="Copy title" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <BarKey />
            {list.length > 6 && (
              <Button variant="outline" size="sm" onClick={() => setShowAll(!showAll)}>
                {showAll ? "Show fewer" : `Show all ${list.length}`}
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
