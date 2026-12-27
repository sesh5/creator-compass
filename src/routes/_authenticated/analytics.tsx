import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BarKey, Empty, PageHeader, SizeBar, Thumb, Views } from "@/components/Primitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getProjectAnalytics } from "@/lib/analytics.functions";
import { formatNumber, formatTimes, plural, thumbUrl } from "@/lib/format";
import { useProfile } from "@/lib/use-project";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => ({
    meta: [{ title: "Analytics | CreatorArena" }, { name: "robots", content: "noindex" }],
  }),
  component: AnalyticsPage,
});

type Data = Extract<Awaited<ReturnType<typeof getProjectAnalytics>>, { hasProject: true }>;

function AnalyticsPage() {
  const fn = useServerFn(getProjectAnalytics);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["project-analytics"],
    queryFn: () => fn(),
  });
  const { data: profile } = useProfile();

  return (
    <div>
      <PageHeader title="Analytics">
        {profile?.active_project
          ? `Which subjects earn you views, and how many ideas you actually film, for ${profile.active_project.name}.`
          : "Which subjects earn you views, and how many ideas you actually film."}
      </PageHeader>
      {isLoading ? (
        <div className="space-y-6">
          <Skeleton className="h-20 rounded-md" />
          <Skeleton className="h-64 rounded-md" />
        </div>
      ) : isError ? (
        <Empty action={<Button onClick={() => refetch()}>Try again</Button>}>
          These numbers did not load.
        </Empty>
      ) : !data?.hasProject ? (
        <Empty
          action={
            <Button asChild>
              <Link to="/projects">Create a project</Link>
            </Button>
          }
        >
          There is no project to report on.
        </Empty>
      ) : (
        <Report data={data} />
      )}
    </div>
  );
}

function Report({ data: { funnel, totals, keywords, greatestHits } }: { data: Data }) {
  if (!funnel.suggested && !totals.measuredCount) {
    return (
      <Empty
        action={
          <Button asChild>
            <Link to="/plan">Write my first plan</Link>
          </Button>
        }
      >
        Numbers appear once you have ideas and have published at least one video.
      </Empty>
    );
  }
  const maxViews = Math.max(...keywords.map((k) => k.avgViews), 1);
  const maxScore = Math.max(...greatestHits.map((h) => h.outlier_score ?? 0), 1);

  return (
    <div className="space-y-12">
      {funnel.suggested > 0 && (
        <section>
          <h2>
            You have filmed {funnel.made} of {plural(funnel.suggested, "idea")}
          </h2>
          <div className="mt-3 h-3 bg-secondary" aria-hidden="true">
            <div className="h-full bg-foreground" style={{ width: `${funnel.madeRate * 100}%` }} />
          </div>
          <p className="mt-2.5 text-muted-foreground">
            {funnel.made === 0
              ? "Film one, then paste its link on the idea to start seeing what works."
              : `That is ${Math.round(funnel.madeRate * 100)}%.${funnel.measured < funnel.made ? ` ${funnel.made - funnel.measured} of them still waiting for view counts.` : ""}`}
          </p>
        </section>
      )}

      {totals.measuredCount === 0 ? (
        <Empty
          action={
            <>
              <Button asChild>
                <Link to="/plan">Go to my ideas</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/results">Add a video I already published</Link>
              </Button>
            </>
          }
        >
          There are no video numbers to compare yet. One linked video is enough to begin.
        </Empty>
      ) : (
        <>
          <dl className="grid gap-x-10 gap-y-4 border-y py-5 sm:grid-cols-[auto_auto_1fr]">
            <Figure label="Views in total" value={formatNumber(totals.totalViews)} />
            <Figure
              label="Average, against your subscriber count"
              value={formatTimes(totals.avgOutlier)}
            />
            <Figure
              label="New subscribers since your first tracked video"
              value={
                totals.channelGrowth == null
                  ? "Link your channel"
                  : totals.channelGrowth.toLocaleString("en")
              }
            />
          </dl>

          {keywords.length > 0 && (
            <section>
              <h2>Average views by keyword</h2>
              <ul className="mt-3">
                {keywords.map((k) => (
                  <li
                    key={k.keyword}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[14rem_minmax(0,1fr)_9rem]"
                  >
                    <span className="truncate font-medium" title={k.keyword}>
                      {k.keyword}
                    </span>
                    <span
                      className="order-last col-span-2 h-3 sm:order-none sm:col-span-1"
                      aria-hidden="true"
                    >
                      <span
                        className="block h-full bg-foreground"
                        style={{ width: `${Math.max(0.5, (k.avgViews / maxViews) * 100)}%` }}
                      />
                    </span>
                    <span className="text-right text-sm text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        {formatNumber(k.avgViews)}
                      </span>
                      , {plural(k.count, "video")}
                    </span>
                  </li>
                ))}
              </ul>
              <Button asChild variant="outline" size="sm" className="mt-3">
                <Link to="/plan" search={{ idea: `Another video about ${keywords[0].keyword}` }}>
                  Plan another about {keywords[0].keyword}
                </Link>
              </Button>
            </section>
          )}

          <section>
            <h2>Your videos by views</h2>
            <ol className="mt-3 border-t">
              {greatestHits.map((h) => (
                <li
                  key={h.id}
                  className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2.5 border-b py-3 md:grid-cols-[7rem_minmax(0,1fr)_17rem]"
                >
                  {h.video_id ? (
                    <Thumb id={h.video_id} src={thumbUrl(h.video_id)} title={h.hook} />
                  ) : (
                    <span className="aspect-video rounded-md bg-secondary" />
                  )}
                  <p className="line-clamp-2 font-semibold leading-snug">{h.hook}</p>
                  <div className="col-span-2 space-y-2 md:col-span-1">
                    <SizeBar score={h.outlier_score ?? 0} max={maxScore} />
                    <Views views={h.views} score={h.outlier_score} />
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-4">
              <BarKey />
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-display text-xl font-bold">{value}</dd>
    </div>
  );
}
