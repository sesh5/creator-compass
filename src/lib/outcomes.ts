/** Pure rules for scoring a published video, shared by the app and the weekly refresh. */

export type OutcomeSnapshot = {
  hook?: string;
  titles?: string[];
  target_keyword?: string;
  /** Subscribers on the day the video was marked as published. */
  subs_at_made?: number;
  /** "own" = a video the creator added, not one of our suggestions. */
  source?: "own";
};

/** Views divided by subscribers. Above 1 the video travelled further than the channel's own audience. */
export function outlierScore(views: number, subs: number): number | null {
  return subs > 0 ? Number((views / subs).toFixed(2)) : null;
}

/**
 * Subscribers added since the video was marked as published. Null when we cannot know: no linked
 * channel, or a row saved before the starting count was recorded.
 */
export function subsSince(
  currentSubs: number | null,
  snapshot: OutcomeSnapshot | null | undefined,
): number | null {
  const start = snapshot?.subs_at_made;
  if (currentSubs == null || typeof start !== "number") return null;
  return Math.max(0, currentSubs - start);
}

/**
 * Videos overlap in time, so adding their gains would count the same subscriber twice. The largest
 * single gain is the growth since the first tracked video.
 */
export function channelGrowth(rows: { subs_gained: number | null }[]): number | null {
  const known = rows.map((r) => r.subs_gained).filter((v): v is number => v != null);
  return known.length ? Math.max(...known) : null;
}

/** The AI sometimes returns the right shape with nothing in it. That must never be saved or shown. */
export function isUsableTeardown(t: unknown): boolean {
  if (!t || typeof t !== "object") return false;
  const r = t as Record<string, unknown>;
  const filled = (k: string) => typeof r[k] === "string" && (r[k] as string).trim().length > 0;
  return (
    filled("why_winning") &&
    ["cadence", "hook_style", "title_patterns", "thumbnail_approach", "typical_length"].filter(
      filled,
    ).length >= 3
  );
}
