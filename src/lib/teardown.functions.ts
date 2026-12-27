import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { isUsableTeardown } from "./outcomes";

const Input = z.object({ channel_id: z.string().min(1).max(64), force: z.boolean().optional() });

function extractJson(response: string): unknown {
  let cleaned = response.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
  const start = cleaned.search(/[\{\[]/);
  const openChar = start !== -1 ? cleaned[start] : "";
  const endChar = openChar === "[" ? "]" : "}";
  const end = cleaned.lastIndexOf(endChar);
  if (start === -1 || end === -1) throw new Error("No JSON found in AI response");
  cleaned = cleaned.substring(start, end + 1);
  try {
    return JSON.parse(cleaned);
  } catch {
    const fixed = cleaned
      .replace(/,\s*}/g, "}")
      .replace(/,\s*]/g, "]")
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
      .replace(/([{,]\s*"[^"]+"\s*:\s*")((?:[^"\\]|\\.)*?)(?<!\\)\n((?:[^"\\]|\\.)*?)"/g, '$1$2\\n$3"');
    return JSON.parse(fixed);
  }
}

export type Teardown = {
  why_winning: string;
  cadence: string;
  hook_style: string;
  title_patterns: string;
  thumbnail_approach: string;
  typical_length: string;
  content_pillars: string[];
  best_video: { title: string; video_id: string; views: number; why: string };
  worst_video: { title: string; video_id: string; views: number; why: string };
};

export type OutlierVideo = {
  video_id: string;
  title: string;
  thumbnail: string;
  views: number;
  published_at: string;
  outlier_score: number;
};

export const getTeardown = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => Input.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const TTL = 1000 * 60 * 60 * 24 * 7;

    // The shared cache is closed to end users, so it has to be read with the service role. Reading it
    // as the user silently returned nothing, and every visit paid for a new AI run.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: cached } = await supabaseAdmin
      .from("cached_research")
      .select("*")
      .eq("channel_id", data.channel_id)
      .maybeSingle();
    const saved =
      cached && isUsableTeardown(cached.teardown_json)
        ? {
            channel_id: cached.channel_id,
            channel_name: cached.channel_name ?? "",
            subscriber_count: cached.subscriber_count ?? 0,
            teardown: cached.teardown_json as unknown as Teardown,
            outliers: cached.outlier_videos_json as unknown as OutlierVideo[],
            fetched_at: cached.fetched_at,
          }
        : null;
    const { remember } = await import("./history.server");
    const opened = (name: string, subs: number) =>
      remember(supabase, userId, {
        kind: "channel",
        query: name || data.channel_id,
        results: { channel_id: data.channel_id, subscriber_count: subs },
      });
    if (saved && !data.force && Date.now() - new Date(saved.fetched_at).getTime() < TTL) {
      await opened(saved.channel_name, saved.subscriber_count);
      return saved;
    }

    const { getChannelById, getRecentVideos } = await import("./youtube.server");
    const channel = await getChannelById(data.channel_id);
    if (!channel) throw new Error("Channel not found");
    const videos = await getRecentVideos(channel, 20);
    if (!videos.length) throw new Error("No recent videos found for this channel");

    const subs = Math.max(1, channel.subscriberCount);
    const ranked = videos.map((v) => ({ ...v, outlier_score: v.viewCount / subs }));
    ranked.sort((a, b) => b.outlier_score - a.outlier_score);
    const outliers: OutlierVideo[] = ranked.slice(0, 6).map((v) => ({
      video_id: v.id,
      title: v.title,
      thumbnail: v.thumbnail,
      views: v.viewCount,
      published_at: v.publishedAt,
      outlier_score: Number(v.outlier_score.toFixed(2)),
    }));

    // AI teardown
    const { createLovableAi, DEFAULT_MODEL } = await import("./ai-gateway.server");
    const { generateObject } = await import("ai");
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY missing");
    const ai = createLovableAi(apiKey);

    const videosForPrompt = ranked
      .map(
        (v, i) =>
          `${i + 1}. id=${v.id} | "${v.title}" | views=${v.viewCount} | outlier=${v.outlier_score.toFixed(2)} | published=${v.publishedAt} | duration=${v.duration}`,
      )
      .join("\n");

    const str = z.preprocess((v) => (v == null ? "" : Array.isArray(v) ? v.join(", ") : String(v)), z.string());
    const num = z.preprocess((v) => {
      const n = Number(String(v ?? 0).replace(/[^0-9.]/g, ""));
      return Number.isFinite(n) ? Math.round(n) : 0;
    }, z.number());
    const videoSchema = z.object({
      video_id: str,
      title: str,
      views: num,
      why: str,
    });
    const teardownSchema = z.object({
      why_winning: str,
      cadence: str,
      hook_style: str,
      title_patterns: str,
      thumbnail_approach: str,
      typical_length: str,
      content_pillars: z.preprocess(
        (v) => (Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) : []),
        z.array(z.string()),
      ),
      best_video: videoSchema,
      worst_video: videoSchema,
    });

    const prompt = `You are a YouTube growth strategist analysing the channel "${channel.title}" (${channel.subscriberCount.toLocaleString()} subs).\n\nRecent videos (sorted best-to-worst by outlier score = views ÷ subscriber count):\n${videosForPrompt}\n\nProduce a concise teardown. content_pillars should have 3 items. best_video/worst_video video_id must be one of the ids above. views must be a plain integer. Fill in every field. Write plainly, for a creator who will act on it.`;

    const { generateText } = await import("ai");
    const attempts: (() => Promise<unknown>)[] = [
      async () =>
        (await generateObject({ model: ai(DEFAULT_MODEL), schema: teardownSchema, prompt })).object,
      // Fallback: ask for raw JSON and parse leniently
      async () =>
        extractJson(
          (
            await generateText({
              model: ai(DEFAULT_MODEL),
              prompt: `${prompt}\n\nReturn ONLY a JSON object with keys: why_winning, cadence, hook_style, title_patterns, thumbnail_approach, typical_length (non-empty strings), content_pillars (array of strings), best_video and worst_video (objects with video_id, title, views, why).`,
            })
          ).text,
        ),
    ];
    let teardown: z.infer<typeof teardownSchema> | null = null;
    for (const attempt of attempts) {
      try {
        const candidate = teardownSchema.parse(await attempt());
        if (isUsableTeardown(candidate)) {
          teardown = candidate;
          break;
        }
        console.warn("teardown came back blank", channel.id);
      } catch (e) {
        console.error("teardown attempt failed", channel.id, e);
      }
    }
    if (!teardown) {
      throw new Error(
        saved
          ? "The new analysis came back blank, so your earlier teardown was kept. Try again in a minute."
          : "The analysis came back blank, so nothing was saved. Try again in a minute.",
      );
    }

    // Take titles and view counts from YouTube, never from the AI's copy of them.
    const factual = (v: Teardown["best_video"], fallback: (typeof ranked)[number]) => {
      const real = ranked.find((r) => r.id === v.video_id) ?? fallback;
      const why = real.id === v.video_id ? v.why : "";
      return { video_id: real.id, title: real.title, views: real.viewCount, why };
    };
    teardown.best_video = factual(teardown.best_video, ranked[0]);
    teardown.worst_video = factual(teardown.worst_video, ranked[ranked.length - 1]);

    const row = {
      channel_id: channel.id,
      channel_name: channel.title,
      subscriber_count: channel.subscriberCount,
      teardown_json: teardown,
      outlier_videos_json: outliers,
      fetched_at: new Date().toISOString(),
    };

    await supabaseAdmin.from("cached_research").upsert(row as any, { onConflict: "channel_id" });
    await opened(channel.title, channel.subscriberCount);
    // Keep the watchlist's copy of the size and picture current too.
    await supabase
      .from("watchlist")
      .update({
        channel_name: channel.title,
        subscriber_count: channel.subscriberCount,
        thumbnail_url: channel.thumbnail || null,
      })
      .eq("user_id", userId)
      .eq("competitor_channel_id", channel.id);

    return {
      channel_id: channel.id,
      channel_name: channel.title,
      subscriber_count: channel.subscriberCount,
      teardown: teardown,
      outliers: outliers,
      fetched_at: row.fetched_at,
    };
  });
