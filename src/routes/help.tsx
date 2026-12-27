import { createFileRoute, Link } from "@tanstack/react-router";
import { SizeBar } from "@/components/Primitives";
import { Article } from "@/components/Site";
import { CONTACT_EMAIL, publicPage } from "@/lib/site";

export const Route = createFileRoute("/help")({
  head: () =>
    publicPage(
      "/help",
      "Help | CreatorArena",
      "How to read the bars, find a channel, get ideas and track your own videos in CreatorArena.",
    ),
  component: Help,
});

function Help() {
  return (
    <Article title="Help">
      <h2>How do I read the bars?</h2>
      <p>
        The bar is a video's views. The upright line is how many subscribers its channel has. This
        video has 24,000 views on a channel with 8,000 subscribers, so it went three times past the
        line and the bar is orange.
      </p>
      <div className="max-w-md">
        <SizeBar score={3} max={3.4} />
      </div>
      <p>
        This one has 5,000 views on the same channel. It stayed short of the line, so the bar is
        grey.
      </p>
      <div className="max-w-md">
        <SizeBar score={0.625} max={3.4} />
      </div>
      <p>
        When a video goes far past the line, many people who do not follow the channel came to watch
        it. That makes its subject and title worth a look.
      </p>

      <h2>I cannot find a channel. What now?</h2>
      <p>
        Paste its link or its @handle into the search box. That always finds the exact channel,
        while a name can match many. Channels that hide their subscriber count cannot be measured.
      </p>

      <h2>Which channels should I save?</h2>
      <p>
        Three to five on your subject that are somewhat bigger than yours. People often watch a very
        large channel because they already know it, so its videos tell you less about what would
        work for you.
      </p>

      <h2>How fresh are the numbers?</h2>
      <p>
        Each channel page says when it was read. It is read again when it is more than a week old,
        or when you press the refresh button on it. On the Results page, Update numbers reads your
        own videos again.
      </p>

      <h2>Why does it say the YouTube allowance has run out?</h2>
      <p>
        YouTube limits how much this site can look up each day, for everyone together. The limit
        resets at midnight in California. Everything you have already opened still works, and so
        does a search you made in the last week.
      </p>

      <h2>Can other people see what I search for?</h2>
      <p>
        No. Your history, watchlists, ideas and results are only visible to you. The{" "}
        <Link to="/privacy" className="link">
          privacy page
        </Link>{" "}
        has the details.
      </p>

      <h2>Why does Google mention Lovable when I sign in?</h2>
      <p>
        Lovable is the company that hosts CreatorArena and handles its sign-in, so Google shows
        their name. You come straight back here afterwards.
      </p>

      {CONTACT_EMAIL && (
        <>
          <h2>Something else?</h2>
          <p>
            Write to{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="link">
              {CONTACT_EMAIL}
            </a>
            .
          </p>
        </>
      )}
    </Article>
  );
}
