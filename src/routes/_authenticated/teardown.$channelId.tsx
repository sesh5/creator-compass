import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, ExternalLink, Plus, RefreshCw } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import {
  Avatar,
  BarKey,
  CopyButton,
  CopyIcon,
  Empty,
  IconButton,
  PageHeader,
  SizeBar,
  Thumb,
  Views,
} from "@/components/Primitives";
import { TeardownChat } from "@/components/TeardownChat";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { addToWatchlist, getWatchlist, removeFromWatchlist } from "@/lib/discovery.functions";
import {
  channelUrl,
  errorText,
  formatDay,
  formatNumber,
  ideaFrom,
  thumbUrl,
  videoUrl,
} from "@/lib/format";
import { getTeardown, type Teardown } from "@/lib/teardown.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/teardown/$channelId")({
  head: () => ({
    meta: [{ title: "Channel teardown | CreatorArena" }, { name: "robots", content: "noindex" }],
  }),
  component: TeardownPage,
});

function TeardownPage() {
  const { channelId } = Route.useParams();
  const qc = useQueryClient();
  const teardownFn = useServerFn(getTeardown);
  const watchFn = useServerFn(getWatchlist);
  const addFn = useServerFn(addToWatchlist);
  const removeFn = useServerFn(removeFromWatchlist);

  const queryKey = ["teardown", channelId];
  const { data, isLoading, error, refetch } = useQuery({
    queryKey,
    queryFn: () => teardownFn({ data: { channel_id: channelId } }),
    staleTime: 1000 * 60 * 60,
    retry: false,
  });
  const { data: watchlist } = useQuery({ queryKey: ["watchlist"], queryFn: () => watchFn() });
  const watched = watchlist?.find((w) => w.competitor_channel_id === channelId);

  const refreshLists = () => {
    qc.invalidateQueries({ queryKey: ["watchlist"] });
    qc.invalidateQueries({ queryKey: ["watchlist-videos"] });
  };

  // A finished teardown feeds the video wall on Discover and corrects the saved subscriber count.
  const readAt = data?.fetched_at;
  useEffect(() => {
    if (!readAt) return;
    qc.invalidateQueries({ queryKey: ["watchlist"] });
    qc.invalidateQueries({ queryKey: ["watchlist-videos"] });
  }, [readAt, qc]);

  const redo = useMutation({
    mutationFn: () => teardownFn({ data: { channel_id: channelId, force: true } }),
    onSuccess: (r) => qc.setQueryData(queryKey, r),
    onError: (e) => toast.error(errorText(e, "Could not redo the teardown")),
  });
  const toggle = useMutation({
    mutationFn: async () => {
      if (watched) await removeFn({ data: { channel_id: channelId } });
      else if (data)
        await addFn({
          data: {
            channel_id: channelId,
            channel_name: data.channel_name,
            subscriber_count: data.subscriber_count,
          },
        });
    },
    onSuccess: refreshLists,
    onError: (e) => toast.error(errorText(e, "Could not change your watchlist")),
  });

  if (isLoading) {
    return (
      <div aria-live="polite">
        <PageHeader title={watched?.channel_name ?? "Teardown"}>
          Reading the newest 20 uploads and working out what they have in common. The first time
          takes up to half a minute. After that it opens straight away for a week.
        </PageHeader>
        <div className="grid gap-5 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="aspect-video rounded-md" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div>
        <PageHeader title={watched?.channel_name ?? "Teardown"} />
        <Empty
          action={
            <>
              <Button onClick={() => refetch()}>Try again</Button>
              <Button asChild variant="outline">
                <Link to="/discover">Back to Discover</Link>
              </Button>
            </>
          }
        >
          {errorText(error, "The teardown did not load.")}
        </Empty>
      </div>
    );
  }

  const { teardown: t, outliers } = data;
  const max = Math.max(...outliers.map((v) => v.outlier_score), 1);
  const habits = (
    [
      ["Opens with", t.hook_style],
      ["Titles", t.title_patterns],
      ["Thumbnails", t.thumbnail_approach],
      ["Length", t.typical_length],
      ["Posts", t.cadence],
      ["Subjects", (t.content_pillars ?? []).join(", ")],
    ] as [string, string][]
  ).filter(([, v]) => v?.trim());

  const asText = () =>
    [
      `${data.channel_name}, ${formatNumber(data.subscriber_count)} subscribers`,
      "",
      t.why_winning,
      "",
      ...habits.map(([k, v]) => `${k}: ${v}`),
      "",
      "Best recent videos",
      ...outliers.map(
        (v) => `- ${v.title} (${formatNumber(v.views)} views) ${videoUrl(v.video_id)}`,
      ),
    ].join("\n");

  return (
    <div>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {watched && (
              <Avatar src={watched.thumbnail_url} name={data.channel_name} className="h-11 w-11" />
            )}
            {data.channel_name}
          </span>
        }
        action={
          <>
            <Button
              variant={watched ? "secondary" : "default"}
              onClick={() => toggle.mutate()}
              disabled={toggle.isPending || !watchlist}
              aria-pressed={!!watched}
            >
              {watched ? <Check /> : <Plus />}
              {watched ? "Saved" : "Save channel"}
            </Button>
            <CopyButton text={asText}>Copy</CopyButton>
            <IconButton label="Open channel on YouTube" variant="outline" asChild>
              <a href={channelUrl(data.channel_id)} target="_blank" rel="noreferrer">
                <ExternalLink />
              </a>
            </IconButton>
            <IconButton
              label={redo.isPending ? "Reading the channel again" : "Read the channel again"}
              variant="outline"
              onClick={() => redo.mutate()}
              disabled={redo.isPending}
            >
              <RefreshCw className={cn(redo.isPending && "animate-spin")} />
            </IconButton>
          </>
        }
      >
        {formatNumber(data.subscriber_count)} subscribers. Read on {formatDay(data.fetched_at)} from
        the newest 20 uploads.
      </PageHeader>

      <div className="grid gap-x-14 gap-y-12 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-12">
          <section>
            <h2 className="sr-only">Why it works</h2>
            <p className="max-w-[60ch] text-[19px] leading-[1.5]">{t.why_winning}</p>
            <dl className="mt-7 grid gap-x-10 gap-y-5 sm:grid-cols-2">
              {habits.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-sm text-muted-foreground">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2>Best recent videos</h2>
            <ul className="mt-4 grid gap-x-5 gap-y-8 sm:grid-cols-2">
              {outliers.map((v) => (
                <li key={v.video_id} className="flex flex-col">
                  <Thumb id={v.video_id} src={v.thumbnail} title={v.title} />
                  <h3 className="mb-2.5 mt-2.5 line-clamp-2 font-sans text-[15px] font-semibold leading-snug tracking-normal">
                    {v.title}
                  </h3>
                  <div className="mt-auto space-y-2">
                    <SizeBar score={v.outlier_score} max={max} />
                    <Views views={v.views} score={v.outlier_score} />
                    <div className="flex items-center gap-1">
                      <Button asChild size="sm" variant="outline">
                        <Link to="/plan" search={{ idea: ideaFrom(v.title, data.channel_name) }}>
                          Make my version
                        </Link>
                      </Button>
                      <CopyIcon text={v.title} label="Copy title" />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-6">
              <BarKey />
            </div>
          </section>

          <section className="grid gap-8 md:grid-cols-2">
            <Extreme label="Why the best one worked" video={t.best_video} />
            <Extreme label="Why the weakest one did not" video={t.worst_video} />
          </section>
        </div>

        <TeardownChat channelId={channelId} channelName={data.channel_name} />
      </div>
    </div>
  );
}

function Extreme({ label, video: v }: { label: string; video: Teardown["best_video"] }) {
  return (
    <div>
      <h2>{label}</h2>
      {v.video_id && (
        <Thumb id={v.video_id} src={thumbUrl(v.video_id)} title={v.title} className="mt-3" />
      )}
      <p className="mt-2.5 font-semibold leading-snug">{v.title}</p>
      <p className="text-[13px] text-muted-foreground">{formatNumber(v.views)} views</p>
      {v.why && <p className="mt-2">{v.why}</p>}
    </div>
  );
}
