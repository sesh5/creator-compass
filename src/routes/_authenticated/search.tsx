import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChannelRow } from "@/components/ChannelRow";
import { Empty, PageHeader } from "@/components/Primitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { searchCompetitorByQuery } from "@/lib/discovery.functions";
import { errorText, formatDay } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/search")({
  validateSearch: (s: Record<string, unknown>): { q?: string } => ({
    // The router reads ?q=2024 as a number.
    q: s.q == null ? undefined : String(s.q).slice(0, 200),
  }),
  head: () => ({
    meta: [{ title: "Search | CreatorArena" }, { name: "robots", content: "noindex" }],
  }),
  component: SearchPage,
});

function SearchPage() {
  const q = (Route.useSearch().q ?? "").trim();
  const qc = useQueryClient();
  const searchFn = useServerFn(searchCompetitorByQuery);
  const [again, setAgain] = useState(false);
  const key = ["search", q];
  const { data, isPending, error, refetch } = useQuery({
    queryKey: key,
    queryFn: () => searchFn({ data: { query: q } }),
    enabled: !!q,
    staleTime: 60 * 60_000,
    retry: false,
  });

  const at = data?.at;
  useEffect(() => {
    if (at) qc.invalidateQueries({ queryKey: ["history"] });
  }, [at, qc]);

  const searchAgain = async () => {
    setAgain(true);
    try {
      qc.setQueryData(key, await searchFn({ data: { query: q, fresh: true } }));
    } catch (e) {
      toast.error(errorText(e, "The search failed. Try again."));
    } finally {
      setAgain(false);
    }
  };

  if (!q)
    return (
      <PageHeader title="Search for a channel">
        Type a channel's name in the box at the top. Its link or @handle finds the exact one.
      </PageHeader>
    );

  const old = at && Date.now() - new Date(at).getTime() > 60 * 60_000;
  return (
    <div>
      <PageHeader
        title={<span className="break-words">Channels for {q}</span>}
        action={
          old && (
            <Button variant="outline" onClick={searchAgain} disabled={again}>
              {again ? "Searching YouTube" : "Search again"}
            </Button>
          )
        }
      >
        {old ? `From your own search on ${formatDay(at)}.` : undefined}
      </PageHeader>
      {error ? (
        <Empty action={<Button onClick={() => refetch()}>Try again</Button>}>
          {errorText(error, "The search failed.")}
        </Empty>
      ) : isPending ? (
        <div className="space-y-4 border-t pt-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-14 rounded-md" />
          ))}
        </div>
      ) : data.results.length === 0 ? (
        <Empty
          action={
            <Button asChild variant="outline">
              <Link to="/discover">Back to Discover</Link>
            </Button>
          }
        >
          YouTube returned no channel for that. The channel's link or @handle always finds the exact
          one.
        </Empty>
      ) : (
        <ul className="border-t">
          {data.results.map((c) => (
            <ChannelRow
              key={c.channel_id}
              channel={{ ...c, niche_tag: "manual", why_watch: null }}
              note={c.description}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
