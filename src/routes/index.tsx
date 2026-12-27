import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { getSettledSession } from "@/integrations/supabase/session";
import { Mark } from "@/components/Primitives";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CreatorArena: know what to film next on YouTube" },
      {
        name: "description",
        content:
          "See which videos beat the size of the channels like yours, get ideas built on them, and track how your own versions do.",
      },
      { property: "og:title", content: "CreatorArena: know what to film next on YouTube" },
      {
        property: "og:description",
        content:
          "See which videos beat the size of the channels like yours, get ideas built on them, and track how your own versions do.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://creatorarena.lovable.app/" },
    ],
    links: [{ rel: "canonical", href: "https://creatorarena.lovable.app/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "CreatorArena",
          url: "https://creatorarena.lovable.app/",
          description:
            "See which videos beat the size of the channels like yours, get ideas built on them, and track how your own versions do.",
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "CreatorArena",
          url: "https://creatorarena.lovable.app/",
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: "CreatorArena",
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web",
          url: "https://creatorarena.lovable.app/",
          description:
            "See which videos beat the size of the channels like yours, get ideas built on them, and track how your own versions do.",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        }),
      },
    ],
  }),
  beforeLoad: async () => {
    // If signed in (or just returned from an OAuth redirect), jump to discover.
    if (typeof window === "undefined") return;
    const session = await getSettledSession();
    if (session) throw redirect({ to: "/discover" });
  },
  component: Landing,
});

/**
 * The newest 20 uploads on youtube.com/@DaughtersWoodCo, oldest last, as YouTube showed them on
 * 26 December 2026. YouTube rounds these numbers.
 */
const EXAMPLE = {
  subscribers: 15_800,
  views: [
    4700, 10000, 5100, 3300, 3000, 2500, 3100, 6300, 6300, 1200, 4800, 7700, 13000, 238000, 885,
    5100, 7300, 1700, 4200, 766000,
  ],
};

function ExampleChart() {
  const top = Math.max(...EXAMPLE.views);
  return (
    <figure>
      <div
        role="img"
        aria-label="Bar chart of 20 videos. Eighteen have between 885 and 13,000 views. One has 238,000 and one has 766,000. The channel has 15,800 subscribers."
        className="relative flex h-[min(38vh,340px)] items-end gap-[3px] sm:gap-1.5"
      >
        {EXAMPLE.views.map((v, i) => {
          const hit = v > EXAMPLE.subscribers;
          return (
            <div
              key={i}
              title={`${v.toLocaleString("en")} views`}
              className={cn("relative flex-1", hit ? "bg-hit" : "bg-bar")}
              style={{ height: `max(2px, ${(v / top) * 100}%)` }}
            >
              {hit && (
                <span className="absolute right-full top-0 mr-2 whitespace-nowrap font-display text-lg font-bold leading-none sm:text-xl">
                  {formatNumber(v)}
                </span>
              )}
            </div>
          );
        })}
        <div
          className="absolute inset-x-0 h-0.5 bg-foreground"
          style={{ bottom: `${(EXAMPLE.subscribers / top) * 100}%` }}
        />
      </div>
      <figcaption className="mt-3 max-w-[72ch] text-sm text-muted-foreground">
        The newest 20 videos on{" "}
        <a
          href="https://www.youtube.com/@DaughtersWoodCo/videos"
          target="_blank"
          rel="noreferrer"
          className="link"
        >
          a woodworking channel
        </a>{" "}
        with 15,800 subscribers, read on 26 December 2026. The black line is that subscriber count.
        Eighteen videos stayed under it. Two went far past it, and those two are the ones to learn
        from.
      </figcaption>
    </figure>
  );
}

const STEPS = [
  {
    title: "Find channels you could catch up with",
    body: "Type what your videos are about. You get channels on the same subject that are bigger than yours but still within reach.",
  },
  {
    title: "See which of their videos went past their size",
    body: "Open a channel and its newest 20 uploads are measured against its subscriber count. You also read what the best ones have in common, and you can ask questions about it.",
  },
  {
    title: "Film your own version",
    body: "You get five ideas built on those videos. Each one has an opening line, titles to choose from, a thumbnail to shoot and a keyword.",
  },
  {
    title: "Paste the link and see how it did",
    body: "Your video gets the same bar and the same line. The next set of ideas takes the result into account.",
  },
];

function Landing() {
  return (
    <div className="mx-auto max-w-[1180px] px-5 sm:px-8">
      <header className="flex h-[72px] items-center justify-between">
        <span className="flex items-center gap-2.5">
          <Mark />
          <span className="wordmark text-lg">CreatorArena</span>
        </span>
        <Button asChild variant="outline">
          <Link to="/auth">Sign in</Link>
        </Button>
      </header>

      <main>
        <section className="pt-8 sm:pt-12">
          <div className="grid gap-x-14 gap-y-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
            <h1 className="text-[clamp(2.1rem,5vw,3.75rem)] font-extrabold leading-[1.04]">
              Film the idea your niche has already proved.
            </h1>
            <div>
              <p className="text-lg">
                CreatorArena shows you which videos beat the size of the channel they are on, then
                writes you five ideas from them. It is made for channels that are just starting.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button asChild size="lg">
                  <Link to="/auth">Get my five ideas</Link>
                </Button>
                <span className="text-sm text-muted-foreground">Free, no card needed</span>
              </div>
            </div>
          </div>
          <div className="mt-10 sm:mt-14">
            <ExampleChart />
          </div>
        </section>

        <section className="mt-20 sm:mt-28">
          <h2 className="text-2xl sm:text-3xl">How you use it</h2>
          <ol className="mt-6 border-t">
            {STEPS.map((s) => (
              <li key={s.title} className="grid gap-x-14 gap-y-1.5 border-b py-6 md:grid-cols-2">
                <h3 className="text-xl font-bold leading-tight">{s.title}</h3>
                <p className="max-w-[56ch] text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
          <Button asChild size="lg" className="mt-9">
            <Link to="/auth">Get my five ideas</Link>
          </Button>
        </section>
      </main>

      <footer className="mt-20 border-t py-8 text-sm text-muted-foreground">
        CreatorArena reads public YouTube numbers. It never asks for access to your YouTube account,
        and a good score for one video does not promise the same for the next.
      </footer>
    </div>
  );
}
