import { createFileRoute, Link } from "@tanstack/react-router";
import { Article } from "@/components/Site";
import { CONTACT_EMAIL, publicPage } from "@/lib/site";

export const Route = createFileRoute("/privacy")({
  head: () =>
    publicPage(
      "/privacy",
      "Privacy | CreatorArena",
      "What CreatorArena stores about you, who can see it, how long it is kept and how to delete it.",
    ),
  component: Privacy,
});

function Privacy() {
  return (
    <Article title="Privacy" updated="27 December 2026">
      <p>
        Your searches, history, watchlists, ideas and results belong to your account. No other user
        can see them. This page says what is stored, where it goes and how to remove it.
      </p>

      <h2>What is stored</h2>
      <ul>
        <li>
          Your sign-in: your email address and, if you use Google, the name and picture on your
          Google account. Your Google password is never shared with us.
        </li>
        <li>
          What you tell the site: your projects, subjects, goal, subscriber count and channel link.
        </li>
        <li>
          What you do here: the channels you save, the ideas you keep, the videos you track and the
          questions you ask about a channel.
        </li>
        <li>
          Your history: channels you searched for, channels suggested to you and channels you
          opened. Each entry is deleted after 30 days, and you can delete it sooner on the History
          page.
        </li>
      </ul>

      <h2>Who can see it</h2>
      <p>
        Only you. Every row in the database carries the account it belongs to, and the database
        refuses to show it to anyone else. The people who run CreatorArena can reach the database to
        keep it working.
      </p>
      <p>
        Public facts about YouTube channels, and our summary of what works for them, are stored once
        and shown to everyone who opens the same channel. They do not say who looked.
      </p>

      <h2>YouTube</h2>
      <p>
        CreatorArena uses YouTube API Services to look up public channels and videos. When you
        search here, your search words are sent to YouTube, without your name or email address.
        Google's handling of that data is described in the{" "}
        <a href="https://policies.google.com/privacy" className="link">
          Google Privacy Policy
        </a>
        . We never ask for access to your YouTube account.
      </p>

      <h2>Other companies involved</h2>
      <ul>
        <li>Lovable hosts the site and its database, handles Google sign-in and counts visits.</li>
        <li>
          Ideas, channel summaries and answers are written by a Google AI model, reached through
          Lovable. It receives your subjects, subscriber count, the idea or question you typed and
          the public video numbers.
        </li>
        <li>
          Some answers about a channel need a web search. Firecrawl does that search and receives
          the search words.
        </li>
        <li>
          Your browser loads video pictures from YouTube and the typeface from Google, so both see
          that your browser asked for them.
        </li>
      </ul>
      <p>We do not sell your data, and there are no adverts.</p>

      <h2>In your browser</h2>
      <p>
        The site keeps you signed in and remembers whether you chose the light or dark theme. Both
        are stored in your browser.
      </p>

      <h2>Getting a copy, or deleting everything</h2>
      <p>
        Your{" "}
        <Link to="/account" className="link">
          account page
        </Link>{" "}
        has a button that downloads everything stored for you and another that deletes your account
        with everything in it. If you signed in with Google, you can also remove the connection in{" "}
        <a href="https://myaccount.google.com/connections" className="link">
          your Google Account
        </a>
        .
      </p>
      {CONTACT_EMAIL && (
        <p>
          Questions about any of this can go to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="link">
            {CONTACT_EMAIL}
          </a>
          .
        </p>
      )}
    </Article>
  );
}
