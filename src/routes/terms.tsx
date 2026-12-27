import { createFileRoute, Link } from "@tanstack/react-router";
import { Article } from "@/components/Site";
import { publicPage } from "@/lib/site";

export const Route = createFileRoute("/terms")({
  head: () =>
    publicPage(
      "/terms",
      "Terms | CreatorArena",
      "The terms for using CreatorArena, in plain words.",
    ),
  component: Terms,
});

function Terms() {
  return (
    <Article title="Terms" updated="27 December 2026">
      <p>By using CreatorArena you agree to what is on this page.</p>

      <h2>YouTube's terms apply too</h2>
      <p>
        CreatorArena uses YouTube API Services. By using it you also agree to the{" "}
        <a href="https://www.youtube.com/t/terms" className="link">
          YouTube Terms of Service
        </a>
        .
      </p>

      <h2>What you can expect</h2>
      <p>
        The site is free. It shows public YouTube numbers as they were when we last read them, and
        ideas written by an AI model. Both can be wrong or out of date, so check anything important
        before you act on it. An idea that worked for another channel may not work for yours.
      </p>
      <p>
        We try to keep the site running, but we cannot promise that it is always available. YouTube
        limits how much we can look up each day, and searches stop when that limit is reached.
      </p>

      <h2>What we ask of you</h2>
      <ul>
        <li>Use it for your own channels, or for channels you work on.</li>
        <li>Do not copy other people's videos, titles or thumbnails. Make your own version.</li>
        <li>Do not try to reach other people's accounts, or use a program to search in bulk.</li>
      </ul>

      <h2>Your work stays yours</h2>
      <p>
        You own what you type here and the videos you make from it. You can leave whenever you like
        by deleting your account on the{" "}
        <Link to="/account" className="link">
          account page
        </Link>
        . The{" "}
        <Link to="/privacy" className="link">
          privacy page
        </Link>{" "}
        says what we store.
      </p>
    </Article>
  );
}
