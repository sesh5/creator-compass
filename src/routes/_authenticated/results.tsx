import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Download, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  BarKey,
  Empty,
  IconButton,
  PageHeader,
  SizeBar,
  Thumb,
  Views,
} from "@/components/Primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  downloadText,
  errorText,
  formatDay,
  formatNumber,
  plural,
  thumbUrl,
  toCsv,
} from "@/lib/format";
import { channelGrowth, type OutcomeSnapshot } from "@/lib/outcomes";
import { getOutcomes, measureMyOutcomes, trackVideo, untrackVideo } from "@/lib/plan.functions";
import { useProfile } from "@/lib/use-project";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/results")({
  head: () => ({
    meta: [
      { title: "Results — CreatorArena" },
      {
        name: "description",
        content:
          "Track how each video you shipped actually performed — views, subs gained, and outlier score against your baseline — so the AI keeps learning what works.",
      },
      { property: "og:title", content: "Results — CreatorArena" },
      {
        property: "og:description",
        content:
          "See views, subs gained, and outlier scores for every video you've marked as made.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://creatorarena.lovable.app/results" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "https://creatorarena.lovable.app/results" }],
  }),
  component: ResultsPage,
});

const ORDERS = {
  recent: "Newest first",
  views: "Most views",
  score: "Furthest past your size",
} as const;

function ResultsPage() {
  const qc = useQueryClient();
  const outcomesFn = useServerFn(getOutcomes);
  const measureFn = useServerFn(measureMyOutcomes);
  const trackFn = useServerFn(trackVideo);
  const untrackFn = useServerFn(untrackVideo);
  const { data: profile } = useProfile();
  const [url, setUrl] = useState("");
  const [order, setOrder] = useState<keyof typeof ORDERS>("recent");

  const { data: outcomes } = useQuery({ queryKey: ["outcomes"], queryFn: () => outcomesFn() });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["outcomes"] });
    qc.invalidateQueries({ queryKey: ["project-analytics"] });
  };

  const measure = useMutation({
    mutationFn: () => measureFn(),
    onSuccess: (r) => {
      refresh();
      if (r.skipped > 0) {
        toast.error(
          `${plural(r.skipped, "video")} could not be read. Check that each one is public.`,
        );
      } else {
        toast(`Updated ${plural(r.measured, "video")}`);
      }
    },
    onError: (e) => toast.error(errorText(e, "Could not update the numbers")),
  });
  const track = useMutation({
    mutationFn: (video_url: string) => trackFn({ data: { video_url } }),
    onSuccess: (r) => {
      setUrl("");
      refresh();
      toast(`Tracking ${r.video_title}`);
    },
    onError: (e) => toast.error(errorText(e, "Could not add that video")),
  });
  const untrack = useMutation({
    mutationFn: (outcome_id: string) => untrackFn({ data: { outcome_id } }),
    onSuccess: refresh,
    onError: (e) => toast.error(errorText(e, "Could not remove that video")),
  });

  // Refresh quietly once an hour when the page opens, so views stay current.
  const autoRefreshed = useRef(false);
  useEffect(() => {
    if (autoRefreshed.current) return;
    autoRefreshed.current = true;
    try {
      const last = Number(sessionStorage.getItem("results:lastAutoMeasure") ?? "0");
      if (Date.now() - last < 60 * 60 * 1000) return;
      sessionStorage.setItem("results:lastAutoMeasure", String(Date.now()));
    } catch {
      // Without storage the refresh simply runs on each visit.
    }
    measureFn()
      .then(() => qc.invalidateQueries({ queryKey: ["outcomes"] }))
      .catch((e) => console.warn("auto-measure failed", e));
  }, [measureFn, qc]);

  const made = (outcomes ?? []).filter((o) => o.status !== "suggested");
  const sorted = [...made].sort((a, b) =>
    order === "views"
      ? (b.views ?? 0) - (a.views ?? 0)
      : order === "score"
        ? (b.outlier_score ?? 0) - (a.outlier_score ?? 0)
        : (b.marked_made_at ?? "").localeCompare(a.marked_made_at ?? ""),
  );
  const totalViews = made.reduce((s, o) => s + (o.views ?? 0), 0);
  const max = Math.max(...made.map((o) => o.outlier_score ?? 0), 1);
  const past = made.filter((o) => (o.outlier_score ?? 0) >= 1).length;
  const growth = channelGrowth(made);
  const snap = (o: (typeof made)[number]) => (o.concept_snapshot ?? {}) as OutcomeSnapshot;

  const exportCsv = () =>
    downloadText(
      "creatorarena-results.csv",
      toCsv([
        [
          "Video",
          "Keyword",
          "Link",
          "Tracked since",
          "Views",
          "Views per subscriber",
          "Subscribers since",
          "Updated",
        ],
        ...sorted.map((o) => [
          snap(o).hook,
          snap(o).target_keyword,
          o.video_url,
          o.marked_made_at?.slice(0, 10),
          o.views,
          o.outlier_score,
          o.subs_gained,
          o.measured_at?.slice(0, 10),
        ]),
      ]),
    );

  return (
    <div>
      <PageHeader
        title="Results"
        action={
          made.length > 0 && (
            <>
              <Button variant="outline" onClick={exportCsv}>
                <Download /> Download CSV
              </Button>
              <Button
                variant="outline"
                onClick={() => measure.mutate()}
                disabled={measure.isPending}
              >
                <RefreshCw className={cn(measure.isPending && "animate-spin")} />
                {measure.isPending ? "Updating" : "Update numbers"}
              </Button>
            </>
          )
        }
      >
        {made.length === 0 ? (
          "Link a video you have published and its numbers stay up to date here."
        ) : (
          <>
            {plural(made.length, "video")} with {formatNumber(totalViews)} views in total.{" "}
            {past === 0 ? "None has" : past === 1 ? "One has" : `${past} have`} more views than you
            have subscribers.
            {growth != null &&
              ` Your channel has gained ${growth.toLocaleString("en")} subscribers since you started tracking.`}
          </>
        )}
      </PageHeader>

      <form
        className="mb-8 flex max-w-xl gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) track.mutate(url.trim());
        }}
      >
        <Input
          aria-label="Link to a video you published"
          placeholder="Paste a link to one of your videos"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <Button type="submit" disabled={track.isPending || !url.trim()}>
          {track.isPending ? "Checking" : "Track it"}
        </Button>
      </form>

      {outcomes && made.length === 0 && (
        <Empty
          action={
            <Button asChild variant="outline">
              <Link to="/plan">Go to my ideas</Link>
            </Button>
          }
        >
          Nothing tracked yet. If a video came from one of your ideas, link it on that idea instead,
          so you can see which ideas paid off.
        </Empty>
      )}

      {made.length > 0 && (
        <section aria-label="Tracked videos">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <BarKey />
            {made.length > 1 && (
              <select
                aria-label="Order videos"
                value={order}
                onChange={(e) => setOrder(e.target.value as keyof typeof ORDERS)}
                className="h-9 rounded-md border border-input bg-background px-2 text-sm"
              >
                {Object.entries(ORDERS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            )}
          </div>
          <ul className="border-t">
            {sorted.map((o) => {
              const s = snap(o);
              const title = s.hook ?? "Untitled video";
              return (
                <li
                  key={o.id}
                  className="grid grid-cols-[7rem_minmax(0,1fr)_auto] gap-x-4 gap-y-3 border-b py-4 sm:grid-cols-[10rem_minmax(0,1fr)_auto] lg:grid-cols-[10rem_minmax(0,1fr)_17rem_auto] lg:items-center"
                >
                  {o.video_id ? (
                    <Thumb id={o.video_id} src={thumbUrl(o.video_id)} title={title} />
                  ) : (
                    <span className="aspect-video rounded-md bg-secondary" />
                  )}
                  <div className="min-w-0">
                    <p className="line-clamp-3 font-semibold leading-snug">{title}</p>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                      {s.source === "own" ? "Your own video" : s.target_keyword}
                      {`, tracked since ${formatDay(o.marked_made_at)}`}
                    </p>
                  </div>
                  <div className="order-last col-span-3 space-y-2 lg:order-none lg:col-span-1">
                    <SizeBar score={o.outlier_score ?? 0} max={max} />
                    <Views views={o.views ?? 0} score={o.outlier_score} />
                    <p className="text-[13px] text-muted-foreground">
                      {o.subs_gained == null
                        ? profile?.channel_id
                          ? "Subscriber growth not recorded"
                          : "Link your channel to see subscriber growth"
                        : `${o.subs_gained.toLocaleString("en")} new subscribers since`}
                    </p>
                  </div>
                  <IconButton
                    label={s.source === "own" ? "Stop tracking" : "Unlink from idea"}
                    onClick={() => untrack.mutate(o.id)}
                    disabled={untrack.isPending && untrack.variables === o.id}
                  >
                    <Trash2 />
                  </IconButton>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
