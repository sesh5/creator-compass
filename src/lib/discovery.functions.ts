import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { getActiveProject } from "./projects.functions";
import { pickPeerBand } from "./peer-band";
import { isUsableTeardown } from "./outcomes";
import type { OutlierVideo } from "./teardown.functions";

function rankCandidates<T extends { subscriberCount: number; viewCount: number }>(items: T[]): T[] {
  if (!items.length) return items;
  const ratios = items.map((c) => c.viewCount / Math.max(1, c.subscriberCount));
  const subs = items.map((c) => c.subscriberCount);
  const minR = Math.min(...ratios), maxR = Math.max(...ratios);
  const minS = Math.min(...subs), maxS = Math.max(...subs);
  const norm = (v: number, lo: number, hi: number) => (hi === lo ? 0.5 : (v - lo) / (hi - lo));
  return [...items].sort((a, b) => {
    const sa = 0.6 * norm(a.viewCount / Math.max(1, a.subscriberCount), minR, maxR) + 0.4 * norm(a.subscriberCount, minS, maxS);
    const sb = 0.6 * norm(b.viewCount / Math.max(1, b.subscriberCount), minR, maxR) + 0.4 * norm(b.subscriberCount, minS, maxS);
    return sb - sa;
  });
}

function passesKeywordGate(text: string, keywords: string[]): boolean {
  const haystack = text.toLowerCase();
  const terms = expandNicheTerms(keywords);
  return terms.some((kw) => {
    const k = kw.toLowerCase().trim();
    if (!k) return false;
    const re = new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`, "i");
    return re.test(haystack);
  });
}

function expandNicheTerms(keywords: string[]): string[] {
  const stop = new Set(["and", "or", "the", "a", "an", "to", "for", "with", "of", "in", "on", "by", "best", "top"]);
  const terms = new Set<string>();
  for (const keyword of keywords) {
    const cleaned = keyword.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
    if (!cleaned) continue;
    terms.add(cleaned);
    for (const token of cleaned.split(/[\s-]+/)) {
      if (token.length >= 3 && !stop.has(token)) terms.add(token);
      if (token.endsWith("s") && token.length > 4) terms.add(token.slice(0, -1));
    }
  }
  return Array.from(terms);
}

function buildSearchQueries(keywords: string[]): string[] {
  const terms = expandNicheTerms(keywords);
  const primary = terms.find((t) => !/^(vlog|vlogs|blog|blogs|channel|channels|creator|creators|video|videos|tips|guide|guides)$/.test(t)) ?? terms[0];
  const queries = new Set<string>();

  const phrase = keywords.join(" ").replace(/\s+/g, " ").trim();
  if (phrase) queries.add(phrase);
  for (const keyword of keywords) {
    const cleaned = keyword.replace(/\s+/g, " ").trim();
    if (cleaned) {
      queries.add(cleaned);
      queries.add(`${cleaned} channel`);
      queries.add(`${cleaned} tutorial`);
    }
  }
  // Multi-word combos of distinct keywords
  for (let i = 0; i < keywords.length; i++) {
    for (let j = i + 1; j < keywords.length; j++) {
      queries.add(`${keywords[i]} ${keywords[j]}`);
    }
  }
  if (primary) {
    queries.add(primary);
    queries.add(`${primary} channel`);
    queries.add(`${primary} creator`);
    queries.add(`${primary} youtuber`);
    if (/vlog|vlogs|blog|blogs/i.test(phrase)) {
      queries.add(`${primary} vlog`);
      queries.add(`${primary} vlogger`);
    }
  }

  return Array.from(queries).slice(0, 14);
}

/** A channel as a search returns it. */
export type ChannelHit = {
  channel_id: string;
  channel_name: string;
  subscriber_count: number;
  view_count: number;
  thumbnail_url: string;
  description: string;
};

export type Suggestions = {
  band_label: string;
  user_subs: number;
  candidate_count: number;
  competitors: {
    channel_id: string;
    channel_name: string;
    subscriber_count: number;
    thumbnail_url: string;
    view_count: number;
    video_count: number;
    niche_tag: string;
    why_watch: string;
  }[];
};

type AiVerdict = { on_niche: boolean; niche_tag: string; why_watch: string };

export const discoverCompetitors = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) throw new Error("Create a project first.");

    const { searchChannelsByQuery, getChannelsBulk } = await import("./youtube.server");
    const keywords: string[] = project.niche_keywords ?? [];
    if (!keywords.length) throw new Error("Add at least one niche keyword to this project.");

    const { createLovableAi, DEFAULT_MODEL } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const key = process.env.LOVABLE_API_KEY;

    // Semantic query expansion: surface channels whose titles don't literally
    // contain the niche keywords (e.g. creator-name channels posting AI content).
    let semanticQueries: string[] = [];
    if (key) {
      try {
        const ai = createLovableAi(key);
        const prompt = `You are a YouTube niche researcher. Niche keywords: ${keywords.join(", ")}.

Brainstorm 15 YouTube search queries that would surface channels semantically in this niche, including:
- adjacent sub-topics and tools used in this niche
- names of well-known creators (first+last name or channel handles) who post in this niche
- common channel-name patterns ("<name> AI", "<name> automation", etc.)
- format/style keywords creators in this niche typically use

Return STRICT minified JSON: {"queries":["q1","q2",...]} — no commentary.`;
        const { text } = await generateText({ model: ai(DEFAULT_MODEL), prompt });
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          if (Array.isArray(parsed.queries)) {
            semanticQueries = parsed.queries.filter((q: unknown): q is string => typeof q === "string" && q.length > 1).slice(0, 15);
          }
        }
      } catch (e) {
        console.error("semantic query expansion failed", e);
      }
    }

    const queries = Array.from(new Set([...buildSearchQueries(keywords), ...semanticQueries])).slice(0, 28);
    const searches = queries.flatMap((query) => [
      searchChannelsByQuery(query, 50, "relevance"),
      searchChannelsByQuery(query, 50, "viewCount"),
      searchChannelsByQuery(query, 50, "date"),
    ]);
    const searchResults = await Promise.all(searches);
    const allIds = Array.from(new Set(searchResults.flat()));
    if (!allIds.length) {
      throw new Error("YouTube search quota is exhausted for today. Please try again in a few hours — your watchlist and saved data are unaffected.");
    }
    const channels = await getChannelsBulk(allIds);

    const userSubs = project.subscriber_count ?? 0;
    const band = pickPeerBand(userSubs);

    const inBand = channels.filter(
      (c) => c.id !== project.channel_id && c.subscriberCount >= band.lo && c.subscriberCount <= band.hi,
    );

    let aiVerdict: Record<string, AiVerdict> = {};
    let aiAvailable = false;


    // When AI is available we let it judge fit (titles/descriptions don't always
    // contain literal keywords, e.g. "Nate Herk | AI Automation"). When AI is
    // unavailable, fall back to the strict keyword regex gate.
    const candidates = key
      ? inBand
      : inBand.filter((c) => passesKeywordGate(`${c.title} ${c.description}`, keywords));

    if (key && candidates.length) {
      try {
        const ai = createLovableAi(key);
        for (let i = 0; i < candidates.length; i += 30) {
          const batch = candidates.slice(i, i + 30);
          const prompt = `You are a strict niche classifier for a YouTube creator.
Creator's niche keywords: ${keywords.join(", ")}.
Creator's current subs: ${userSubs}.

For EACH channel below, decide if it is genuinely IN the creator's niche — same primary topic, format, and audience. A creator-name channel that consistently makes content about "${keywords.join(", ")}" IS on-niche even if those exact words are not in the channel title (e.g. for "AI automation" niche: "Nate Herk | AI Automation", "Cole Medin", "Matt Wolfe" are on-niche). Do NOT mark unrelated channels on-niche just because one word overlaps (e.g. generic tech news, gaming, ASMR).

Return STRICT minified JSON keyed by channel id:
{"<id>":{"on_niche":true|false,"niche_tag":"<2-3 word niche tag>","why_watch":"<one sentence (<=18 words) on what's notable>"}}

Channels:
${batch
            .map((c) => `- id=${c.id} | ${c.title} | subs=${c.subscriberCount} | views=${c.viewCount} | desc=${(c.description || "").slice(0, 280)}`)
            .join("\n")}

Return ONLY the JSON object, no commentary.`;
          const { text } = await generateText({ model: ai(DEFAULT_MODEL), prompt });
          const match = text.match(/\{[\s\S]*\}/);
          if (match) {
            aiVerdict = { ...aiVerdict, ...JSON.parse(match[0]) };
            aiAvailable = true;
          }
        }
      } catch (e) {
        console.error("ai niche-gate failed", e);
      }
    }

    const onNiche = aiAvailable
      ? candidates.filter((c) => aiVerdict[c.id]?.on_niche === true)
      : candidates;

    const ranked = rankCandidates(onNiche).slice(0, 12);

    const found: Suggestions = {
      band_label: band.label,
      user_subs: userSubs,
      candidate_count: channels.length,
      competitors: ranked.map((c) => ({
        channel_id: c.id,
        channel_name: c.title,
        subscriber_count: c.subscriberCount,
        thumbnail_url: c.thumbnail,
        view_count: c.viewCount,
        video_count: c.videoCount,
        niche_tag: aiVerdict[c.id]?.niche_tag ?? keywords[0] ?? "Niche",
        why_watch: aiVerdict[c.id]?.why_watch ?? "Matches your keywords and size range.",
      })),
    };
    const { remember } = await import("./history.server");
    const id = await remember(supabase, userId, {
      kind: "suggest",
      query: keywords.join(", "),
      projectId: project.id,
      results: found,
    });
    return { id, at: new Date().toISOString(), data: found };
  });

const AddInput = z.object({
  channel_id: z.string().min(1).max(64),
  channel_name: z.string().min(1).max(200),
  subscriber_count: z.number().int().nonnegative(),
  thumbnail_url: z.string().max(500).optional().nullable(),
  niche_tag: z.string().max(80).optional().nullable(),
  why_watch: z.string().max(400).optional().nullable(),
});

export const addToWatchlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => AddInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) throw new Error("Create a project first.");
    const { error } = await supabase.from("watchlist").upsert(
      {
        user_id: userId,
        project_id: project.id,
        competitor_channel_id: data.channel_id,
        channel_name: data.channel_name,
        subscriber_count: data.subscriber_count,
        thumbnail_url: data.thumbnail_url ?? null,
        niche_tag: data.niche_tag ?? null,
        why_watch: data.why_watch ?? null,
      } as any,
      { onConflict: "project_id,competitor_channel_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeFromWatchlist = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ channel_id: z.string().min(1) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) throw new Error("Create a project first.");
    const { error } = await supabase
      .from("watchlist")
      .delete()
      .eq("project_id", project.id)
      .eq("user_id", userId)
      .eq("competitor_channel_id", data.channel_id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getWatchlist = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) return [];
    const { data, error } = await supabase
      .from("watchlist")
      .select("*")
      .eq("project_id", project.id)
      .eq("user_id", userId)
      .order("added_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export type WatchedVideo = OutlierVideo & {
  channel_id: string;
  channel_name: string;
  channel_subs: number;
};

/** The best recent videos across the watchlist, from teardowns already saved. Costs no YouTube quota. */
export const getWatchlistVideos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({ context }): Promise<{ readAt: Record<string, string>; videos: WatchedVideo[] }> => {
      const { supabase, userId } = context;
      const project = await getActiveProject(supabase, userId);
      if (!project) return { readAt: {}, videos: [] };
      const { data: watched, error } = await supabase
        .from("watchlist")
        .select("competitor_channel_id")
        .eq("project_id", project.id)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
      const ids = (watched ?? []).map((w) => w.competitor_channel_id);
      if (!ids.length) return { readAt: {}, videos: [] };

      // Service-role read: the shared cache is closed to end users. Only their own watchlist is asked for.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: rows, error: cacheError } = await supabaseAdmin
        .from("cached_research")
        .select("channel_id, channel_name, subscriber_count, teardown_json, outlier_videos_json, fetched_at")
        .in("channel_id", ids);
      if (cacheError) throw new Error(cacheError.message);

      const readAt: Record<string, string> = {};
      const videos: WatchedVideo[] = [];
      for (const r of rows ?? []) {
        if (isUsableTeardown(r.teardown_json)) readAt[r.channel_id] = r.fetched_at;
        for (const v of (r.outlier_videos_json as unknown as OutlierVideo[] | null) ?? []) {
          videos.push({
            ...v,
            channel_id: r.channel_id,
            channel_name: r.channel_name ?? "",
            channel_subs: r.subscriber_count ?? 0,
          });
        }
      }
      videos.sort((a, b) => b.outlier_score - a.outlier_score);
      return { readAt, videos };
    },
  );

/** How long a search is answered from the person's own history before YouTube is asked again. */
const REUSE_DAYS = 7;

/**
 * Finds channels by name, link or @handle. A repeat of a recent search comes from the person's own
 * history, which costs no YouTube allowance. `fresh` asks YouTube again.
 */
export const searchCompetitorByQuery = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ query: z.string().trim().min(1).max(200), fresh: z.boolean().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { remember, historyTable, daysAgo } = await import("./history.server");
    if (!data.fresh) {
      const { data: row } = await historyTable(supabase)
        .select("results, created_at")
        .eq("user_id", userId)
        .eq("kind", "lookup")
        .eq("query", data.query)
        .gte("created_at", daysAgo(REUSE_DAYS))
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const channels = (row?.results as { channels?: ChannelHit[] } | undefined)?.channels;
      if (row && channels?.length) return { at: row.created_at as string, results: channels };
    }
    const results = await findChannels(data.query);
    const project = await getActiveProject(supabase, userId);
    await remember(supabase, userId, {
      kind: "lookup",
      query: data.query,
      projectId: project?.id,
      results: { channels: results },
    });
    return { at: new Date().toISOString(), results };
  });

async function findChannels(query: string): Promise<ChannelHit[]> {
    // Strip leading non-alphanumerics (stray quotes, @, whitespace) but keep inner chars.
    const q = query.trim().replace(/^[^\p{L}\p{N}]+/u, "").trim();
    if (!q) return [];

    const { getChannelByHandleOrUrl, getChannelByHandle, searchChannelsByQueryStrict, getChannelsBulk } =
      await import("./youtube.server");

    const looksLikeUrlOrId = /youtube\.com|youtu\.be|^UC[\w-]{20,}$/i.test(q) || query.trim().startsWith("@");
    const channelsMap = new Map<string, { id: string; title: string; description: string; thumbnail: string; subscriberCount: number; viewCount: number }>();

    const quotaError = () =>
      new Error("YouTube search quota is exhausted for today. Try pasting the channel URL or @handle instead.");

    if (looksLikeUrlOrId) {
      try {
        const ch = await getChannelByHandleOrUrl(q);
        if (ch) channelsMap.set(ch.id, ch);
      } catch (e) {
        if ((e as { isQuota?: boolean })?.isQuota) throw quotaError();
        throw e;
      }
    }

    // Cheap handle-candidate lookup (channels.list?forHandle, 1 unit, separate from Search quota).
    // Works for queries like "Vj Siddhu Vlogs" → handle "VjSiddhuVlogs".
    const handleCandidate = q.replace(/\s+/g, "").replace(/[^\w.-]/g, "");
    if (!channelsMap.size && handleCandidate.length >= 3 && handleCandidate.length <= 30) {
      try {
        const ch = await getChannelByHandle(handleCandidate);
        if (ch) channelsMap.set(ch.id, ch);
      } catch (e) {
        if (!(e as { isQuota?: boolean })?.isQuota) {
          // Non-quota errors here are non-fatal — fall through to search.
        }
      }
    }

    // Search fallback (expensive, may be quota-blocked).
    try {
      const ids = await searchChannelsByQueryStrict(q, 8, "relevance");
      const missing = ids.filter((id) => !channelsMap.has(id));
      if (missing.length) {
        const hydrated = await getChannelsBulk(missing);
        for (const ch of hydrated) channelsMap.set(ch.id, ch);
      }
    } catch (e) {
      if ((e as { isQuota?: boolean })?.isQuota) {
        // If we already found something via handle path, return it; otherwise surface quota.
        if (!channelsMap.size) throw quotaError();
      } else {
        if (!channelsMap.size) throw e;
      }
    }

    const channels = Array.from(channelsMap.values());
    return channels.slice(0, 8).map((c) => ({
        channel_id: c.id,
        channel_name: c.title,
        subscriber_count: c.subscriberCount,
        view_count: c.viewCount,
        thumbnail_url: c.thumbnail,
        description: (c.description || "").slice(0, 200),
      }));
}

