import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { getSettledSession } from "@/integrations/supabase/session";
import { GoogleButton } from "@/components/GoogleButton";
import { Thumb } from "@/components/Primitives";
import { SiteFooter, SiteHeader } from "@/components/Site";
import { thumbUrl } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CreatorArena: see which YouTube videos work for channels like yours" },
      {
        name: "description",
        content:
          "See which videos beat the size of the channels like yours, get ideas built on them, and track how your own versions do.",
      },
      {
        property: "og:title",
        content: "CreatorArena: see which YouTube videos work for channels like yours",
      },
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
  hits: [
    {
      id: "4fkCDLszU24",
      title: "My FAVORITE Shop Upgrade...Mini Tabletop Workbench",
      views: "238,000",
    },
    {
      id: "zoscQAzR2dk",
      title: "MUST HAVE jig for a small shop...EASY circular saw crosscut jig",
      views: "766,000",
    },
  ],
};

function Example() {
  const top = Math.max(...EXAMPLE.views);
  return (
    <figure>
      <div className="relative">
        <ul className="mb-8 grid grid-cols-2 gap-5 sm:max-w-[34rem] lg:absolute lg:left-0 lg:top-0 lg:mb-0">
          {EXAMPLE.hits.map((v) => (
            <li key={v.id}>
              <Thumb id={v.id} src={thumbUrl(v.id)} title={v.title} />
              <p className="mt-2.5 font-semibold leading-snug">{v.title}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{v.views} views</p>
            </li>
          ))}
        </ul>
        <div
          role="img"
          aria-label="Bar chart of 20 videos. Eighteen have between 885 and 13,000 views. One has 238,000 and one has 766,000. The channel has 15,800 subscribers."
          className="relative flex h-[220px] items-end gap-[3px] sm:gap-1.5 lg:h-[400px]"
        >
          {EXAMPLE.views.map((v, i) => (
            <div
              key={i}
              title={`${v.toLocaleString("en")} views`}
              className={cn("relative flex-1", v > EXAMPLE.subscribers ? "bg-hit" : "bg-bar")}
              style={{ height: `max(2px, ${(v / top) * 100}%)` }}
            >
              {v > EXAMPLE.subscribers && (
                <span className="absolute right-full top-0 mr-2 whitespace-nowrap font-semibold leading-none">
                  {v.toLocaleString("en")}
                </span>
              )}
            </div>
          ))}
          <div
            className="absolute inset-x-0 h-0.5 bg-foreground"
            style={{ bottom: `${(EXAMPLE.subscribers / top) * 100}%` }}
          />
        </div>
      </div>
      <figcaption className="mt-4 max-w-[75ch] text-muted-foreground">
        These are 20 videos from{" "}
        <a
          href="https://www.youtube.com/@DaughtersWoodCo/videos"
          target="_blank"
          rel="noreferrer"
          className="link"
        >
          Daughters Wood Co
        </a>
        , a woodworking channel with 15,800 subscribers, read on 26 December 2026. The black line is
        the subscriber count. Eighteen videos stayed under it. The two in orange went far past it.
      </figcaption>
    </figure>
  );
}

const STEPS = [
  {
    title: "Find channels a little bigger than yours",
    body: "Search for one you know, or say what your videos are about and get suggestions.",
  },
  {
    title: "See which of their videos did unusually well",
    body: "Each channel's newest 20 videos are measured against its subscriber count. You also read what the best ones have in common, and you can ask questions about it.",
  },
  {
    title: "Get five ideas for your own video",
    body: "Each has an opening line, titles to choose from, a thumbnail to shoot and a keyword.",
  },
  {
    title: "Paste your link once it is published",
    body: "Your video is measured the same way, and the next five ideas take the result into account.",
  },
];

function Landing() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="page flex-1 pb-24">
        <section className="pb-12 pt-10 sm:pt-16">
          <h1 className="max-w-[22ch] text-[34px] leading-[1.12] sm:text-[46px]">
            See which videos work for channels like yours
          </h1>
          <p className="mt-4 max-w-[58ch] text-lg">
            CreatorArena finds the videos that got far more views than their channel has
            subscribers, and helps you plan your own. It is free, and made for people whose channel
            is still small.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
            <GoogleButton />
            <Link to="/auth" className="link">
              Use an email address instead
            </Link>
          </div>
        </section>

        <Example />

        <section className="mt-20">
          <h2 className="text-2xl">How it works</h2>
          <ol className="mt-5 border-t">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                className="grid grid-cols-[2rem_minmax(0,1fr)] gap-y-1 border-b py-5 md:grid-cols-[2rem_minmax(0,5fr)_minmax(0,6fr)]"
              >
                <span className="text-lg text-muted-foreground">{i + 1}</span>
                <h3 className="text-lg font-semibold leading-snug">{s.title}</h3>
                <p className="col-start-2 text-muted-foreground md:col-start-3">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-16 max-w-[68ch]">
          <h2 className="text-2xl">What you do here stays yours</h2>
          <p className="mt-2">
            Your searches, saved channels and ideas are visible to you and no other user. You can
            clear your history, download everything or delete your account at any time.{" "}
            <Link to="/privacy" className="link">
              Read what we store
            </Link>
            .
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
