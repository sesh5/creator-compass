import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Plus } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { CopyButton, CopyIcon, Empty, PageHeader, Thumb } from "@/components/Primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { errorText, formatDay, formatNumber, formatTimes, plural, thumbUrl } from "@/lib/format";
import {
  generateConceptsFromIdea,
  generatePlan,
  getOutcomes,
  getPlans,
  markConceptMade,
  saveConcept,
  untrackVideo,
  type Concept,
  type IdeaAnalysis,
} from "@/lib/plan.functions";
import { useProfile } from "@/lib/use-project";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/plan")({
  validateSearch: (s: Record<string, unknown>): { idea?: string } =>
    typeof s.idea === "string" && s.idea ? { idea: s.idea.slice(0, 300) } : {},
  head: () => ({
    meta: [
      { title: "What to make next — CreatorArena" },
      {
        name: "description",
        content:
          "Your AI-generated weekly plan: five concrete YouTube video concepts with hooks, titles, thumbnail briefs and target keywords, ranked by what's outperforming in your niche.",
      },
      { property: "og:title", content: "What to make next — CreatorArena" },
      {
        property: "og:description",
        content:
          "AI-generated weekly YouTube content plan with hooks, titles, thumbnails and target keywords, tuned to your niche.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://creatorarena.lovable.app/plan" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "https://creatorarena.lovable.app/plan" }],
  }),
  component: PlanPage,
});

type Outcome = Awaited<ReturnType<typeof getOutcomes>>[number];

const asText = (c: Concept, n: number) =>
  [
    `${n}. ${c.hook}`,
    "",
    "Titles",
    ...c.titles.map((t) => `- ${t}`),
    "",
    `Thumbnail: ${c.thumbnail_brief}`,
    `Keyword: ${c.target_keyword}`,
    `Why now: ${c.why_now}`,
  ].join("\n");

function PlanPage() {
  const qc = useQueryClient();
  const plansFn = useServerFn(getPlans);
  const generateFn = useServerFn(generatePlan);
  const outcomesFn = useServerFn(getOutcomes);
  const markFn = useServerFn(markConceptMade);
  const untrackFn = useServerFn(untrackVideo);
  const [planId, setPlanId] = useState<string | null>(null);

  const { data: plans } = useQuery({ queryKey: ["plans"], queryFn: () => plansFn() });
  const { data: outcomes } = useQuery({ queryKey: ["outcomes"], queryFn: () => outcomesFn() });
  const plan = plans?.find((p) => p.id === planId) ?? plans?.[0];
  const concepts = (plan?.concepts_json as Concept[] | undefined) ?? [];

  const refreshResults = () => {
    qc.invalidateQueries({ queryKey: ["outcomes"] });
    qc.invalidateQueries({ queryKey: ["project-analytics"] });
  };

  const generate = useMutation({
    mutationFn: () => generateFn(),
    onSuccess: () => {
      setPlanId(null);
      qc.invalidateQueries({ queryKey: ["plans"] });
      refreshResults();
    },
    onError: (e) => toast.error(errorText(e, "The plan could not be written. Try again.")),
  });
  const mark = useMutation({
    mutationFn: (v: { outcome_id: string; video_url: string }) => markFn({ data: v }),
    onSuccess: (r) => {
      refreshResults();
      toast(`Tracking ${r.video_title}`);
    },
    onError: (e) => toast.error(errorText(e, "Could not link that video")),
  });
  const untrack = useMutation({
    mutationFn: (outcome_id: string) => untrackFn({ data: { outcome_id } }),
    onSuccess: refreshResults,
    onError: (e) => toast.error(errorText(e, "Could not unlink that video")),
  });

  return (
    <div>
      <PageHeader
        title="What to make"
        action={
          <Button
            variant={plan ? "outline" : "default"}
            onClick={() => generate.mutate()}
            disabled={generate.isPending}
          >
            {generate.isPending && <Loader2 className="animate-spin" />}
            {generate.isPending
              ? "Writing five ideas"
              : plan
                ? "Write five new ideas"
                : "Write my first plan"}
          </Button>
        }
      >
        Ideas built on what is working for the channels you watch, and on how your own videos did.
      </PageHeader>

      <IdeaPitcher />

      {plans && !plan && !generate.isPending && (
        <Empty
          action={
            <Button asChild variant="outline">
              <Link to="/discover">Choose channels to learn from</Link>
            </Button>
          }
        >
          No plan yet. The ideas are better when you have saved a few channels and opened their
          teardowns, because the plan is written from their best videos.
        </Empty>
      )}

      {plan && (
        <section>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-3">
            <h2>{plural(concepts.length, "idea")}</h2>
            <div className="flex flex-wrap items-center gap-2">
              {plans!.length > 1 && (
                <select
                  aria-label="Choose a plan"
                  value={plan.id}
                  onChange={(e) => setPlanId(e.target.value)}
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                >
                  {plans!.map((p, i) => (
                    <option key={p.id} value={p.id}>
                      {i === 0 ? "Latest, " : ""}
                      {new Date(p.created_at).toLocaleString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </option>
                  ))}
                </select>
              )}
              <CopyButton
                size="sm"
                text={() => concepts.map((c, i) => asText(c, i + 1)).join("\n\n\n")}
              >
                Copy all
              </CopyButton>
            </div>
          </div>
          {concepts.map((c, i) => {
            const outcome = outcomes?.find(
              (o) => o.content_plan_id === plan.id && o.concept_index === i,
            );
            return (
              <Idea key={`${plan.id}-${i}`} concept={c} number={i + 1}>
                {outcome && (
                  <Publish
                    outcome={outcome}
                    busy={
                      (mark.isPending && mark.variables?.outcome_id === outcome.id) ||
                      (untrack.isPending && untrack.variables === outcome.id)
                    }
                    onLink={(video_url) => mark.mutate({ outcome_id: outcome.id, video_url })}
                    onUnlink={() => untrack.mutate(outcome.id)}
                  />
                )}
              </Idea>
            );
          })}
        </section>
      )}
    </div>
  );
}

function Idea({
  concept: c,
  number,
  children,
}: {
  concept: Concept;
  number: number;
  children?: ReactNode;
}) {
  return (
    <article className="border-t py-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="mb-1 text-sm text-muted-foreground">Opening line</p>
          <h3 className="max-w-[46ch] text-[21px] font-bold leading-[1.28]">{c.hook}</h3>
        </div>
        <CopyIcon text={asText(c, number)} label="Copy this idea" />
      </div>
      <div className="mt-5 grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div>
          <p className="flex justify-between pr-9 text-sm text-muted-foreground">
            <span>Titles to choose from</span>
            <span>Characters</span>
          </p>
          <ul className="mt-1">
            {c.titles.map((t) => (
              <li
                key={t}
                className="flex items-center justify-between gap-3 border-b last:border-0"
              >
                <span className="py-1.5 font-medium">{t}</span>
                <span className="flex shrink-0 items-center">
                  <span
                    title={`${t.length} characters. YouTube allows 100.`}
                    className={cn(
                      "text-[13px]",
                      t.length > 100 ? "font-semibold text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {t.length}
                  </span>
                  <CopyIcon text={t} label="Copy title" />
                </span>
              </li>
            ))}
          </ul>
        </div>
        <dl className="space-y-3.5">
          <div>
            <dt className="text-sm text-muted-foreground">Thumbnail</dt>
            <dd>{c.thumbnail_brief}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Why now</dt>
            <dd>{c.why_now}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Keyword</dt>
            <dd>
              <a
                href={`https://www.youtube.com/results?search_query=${encodeURIComponent(c.target_keyword)}`}
                target="_blank"
                rel="noreferrer"
                title="See what already ranks on YouTube"
                className="link"
              >
                {c.target_keyword}
              </a>
            </dd>
          </div>
        </dl>
      </div>
      {children}
    </article>
  );
}

function Publish({
  outcome: o,
  busy,
  onLink,
  onUnlink,
}: {
  outcome: Outcome;
  busy: boolean;
  onLink: (url: string) => void;
  onUnlink: () => void;
}) {
  const [url, setUrl] = useState("");
  if (o.status !== "suggested" && o.video_id) {
    return (
      <div className="mt-6 grid grid-cols-[8rem_minmax(0,1fr)] items-center gap-4 rounded-md bg-muted p-3 sm:grid-cols-[8rem_minmax(0,1fr)_auto]">
        <Thumb id={o.video_id} src={thumbUrl(o.video_id)} title={o.video_url ?? "your video"} />
        <div>
          <p className="font-semibold">Published {formatDay(o.marked_made_at)}</p>
          <p className="text-sm text-muted-foreground">
            {formatNumber(o.views)} views, {formatTimes(o.outlier_score)} your subscriber count.{" "}
            <Link to="/results" className="link">
              See results
            </Link>
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onUnlink}
          disabled={busy}
          className="col-start-2 justify-self-start sm:col-start-3"
        >
          Unlink video
        </Button>
      </div>
    );
  }
  return (
    <form
      className="mt-6 flex max-w-xl gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (url.trim()) onLink(url.trim());
      }}
    >
      <Input
        aria-label="Link to the video you published from this idea"
        placeholder="Published it? Paste the video link"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
      />
      <Button type="submit" variant="outline" disabled={busy || !url.trim()}>
        {busy ? "Checking" : "Track it"}
      </Button>
    </form>
  );
}

type Pitch = { analysis: IdeaAnalysis; concepts: Concept[] };

function IdeaPitcher() {
  const qc = useQueryClient();
  const { idea: fromLink } = Route.useSearch();
  const ideaFn = useServerFn(generateConceptsFromIdea);
  const saveFn = useServerFn(saveConcept);
  const { data: profile } = useProfile();
  const projectId = profile?.active_project?.id ?? null;
  const [idea, setIdea] = useState(fromLink ?? "");
  const [count, setCount] = useState(3);
  const [savedHooks, setSavedHooks] = useState<string[]>([]);

  useEffect(() => {
    if (fromLink) setIdea(fromLink);
  }, [fromLink]);

  // Kept per project so leaving the page and coming back does not lose a paid-for answer.
  const { data: result } = useQuery<Pitch | null>({
    queryKey: ["idea-analysis", projectId],
    queryFn: () => null,
    enabled: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const pitch = useMutation({
    mutationFn: async (v: { idea: string; count: number }) => ({
      projectId,
      r: await ideaFn({ data: v }),
    }),
    onSuccess: ({ projectId: id, r }) => {
      setSavedHooks([]);
      qc.setQueryData(["idea-analysis", id], r);
    },
    onError: (e) => toast.error(errorText(e, "Could not work on that idea. Try again.")),
  });
  const save = useMutation({
    mutationFn: (c: Concept) => saveFn({ data: c }),
    onSuccess: (_r, c) => {
      setSavedHooks((s) => [...s, c.hook]);
      qc.invalidateQueries({ queryKey: ["plans"] });
      qc.invalidateQueries({ queryKey: ["outcomes"] });
    },
    onError: (e) => toast.error(errorText(e, "Could not add that idea")),
  });

  const a = result?.analysis;
  const checks = a
    ? ([
        ["Fits your channel", a.fit],
        ["Demand", a.demand],
        ["Effort", a.difficulty],
        ["Who watches", a.audience],
        ["Your angle", a.angle],
      ].filter(([, v]) => v) as [string, string][])
    : [];

  return (
    <section className="mb-11">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (idea.trim().length >= 3) pitch.mutate({ idea: idea.trim(), count });
        }}
      >
        <label htmlFor="idea" className="font-display text-lg font-bold">
          Have an idea already?
        </label>
        <Textarea
          id="idea"
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          placeholder="Say it the way you would tell a friend. You will hear if it suits your channel, and get versions of it to film."
          maxLength={300}
          rows={2}
          className="mt-2"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pitch.isPending || idea.trim().length < 3}>
            {pitch.isPending && <Loader2 className="animate-spin" />}
            {pitch.isPending ? "Checking it" : "Check my idea"}
          </Button>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Versions
            <select
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="h-9 rounded-md border border-input bg-background px-2 text-foreground"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <span className="ml-auto text-[13px] text-muted-foreground">{idea.length} of 300</span>
        </div>
      </form>

      {result && (
        <div className="mt-6 rounded-md bg-muted px-5 pt-5">
          <div className="flex items-center justify-between gap-4">
            <h2>What we think of it</h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => qc.setQueryData(["idea-analysis", projectId], null)}
            >
              Clear
            </Button>
          </div>
          <dl className="mt-2 grid gap-x-12 gap-y-3.5 pb-6 md:grid-cols-2">
            {checks.map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm text-muted-foreground">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {result.concepts.length === 0 ? (
            <p className="border-t py-5">
              No versions this time, because the idea sits outside your channel's subject. Try
              linking it to {profile?.niche_keywords?.[0] ?? "your subject"}.
            </p>
          ) : (
            result.concepts.map((c, i) => {
              const done = savedHooks.includes(c.hook);
              return (
                <Idea key={c.hook} concept={c} number={i + 1}>
                  <Button
                    className="mt-6"
                    variant={done ? "secondary" : "default"}
                    onClick={() => save.mutate(c)}
                    disabled={done || (save.isPending && save.variables?.hook === c.hook)}
                  >
                    {done ? <Check /> : <Plus />}
                    {done ? "In your plan" : "Add to my plan"}
                  </Button>
                </Idea>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
