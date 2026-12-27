import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { getActiveProject } from "./projects.functions";
import { outlierScore, subsSince, type OutcomeSnapshot } from "./outcomes";

export type Concept = {
  hook: string;
  titles: string[];
  thumbnail_brief: string;
  target_keyword: string;
  why_now: string;
};

const groundRules = () =>
  `Today is ${new Date().toISOString().slice(0, 10)}. Never put an earlier year in a title, hook or keyword.
You have no search volume, trend or survey data. In your analysis and in why_now, use only numbers that appear in this message, never state a percentage or claim that searches are high or rising, and point to the videos listed here as the evidence.`;

/** What happened to this creator's own videos, so new ideas can lean on it. */
async function pastResults(supabase: any, projectId: string): Promise<string> {
  const { data } = await supabase
    .from("concept_outcomes")
    .select("concept_snapshot, views, outlier_score")
    .eq("project_id", projectId)
    .eq("status", "measured")
    .order("outlier_score", { ascending: false, nullsFirst: false })
    .limit(12);
  return ((data ?? []) as any[])
    .map((r) => `- "${r.concept_snapshot?.hook ?? "video"}": ${r.views ?? 0} views (${r.outlier_score ?? "?"}x channel size)`)
    .join("\n");
}

/** Live subscriber count of the linked channel, or null when no channel is linked. */
async function linkedChannelSubs(project: any): Promise<number | null> {
  if (!project.channel_id) return null;
  try {
    const { getChannelById } = await import("./youtube.server");
    return (await getChannelById(project.channel_id))?.subscriberCount ?? null;
  } catch {
    return null;
  }
}

export type IdeaAnalysis = {
  fit: string;
  demand: string;
  difficulty: string;
  audience: string;
  angle?: string;
};

const IdeaInput = z.object({
  idea: z.string().trim().min(3).max(300),
  count: z.number().int().min(1).max(5).optional(),
});

export const generateConceptsFromIdea = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => IdeaInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) throw new Error("Create a project first.");
    const keywords: string[] = project.niche_keywords ?? [];
    if (!keywords.length) throw new Error("Add niche keywords to this project first.");

    const { data: watch } = await supabase.from("watchlist").select("*").eq("project_id", project.id).limit(8);
    const competitorIds = (watch ?? []).map((w: any) => w.competitor_channel_id);
    let cached: any[] = [];
    if (competitorIds.length) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data } = await supabaseAdmin.from("cached_research").select("*").in("channel_id", competitorIds);
      cached = data ?? [];
    }
    const competitorSummary = cached
      .map((c) => {
        const outliers = (c.outlier_videos_json as any[] | null)?.slice(0, 5) ?? [];
        const lines = outliers
          .map((v) => `    • "${v.title}" — ${v.views?.toLocaleString?.() ?? v.views} views (${v.outlier_score}x)`)
          .join("\n");
        return `  - ${c.channel_name} (${c.subscriber_count?.toLocaleString?.() ?? "?"} subs):\n${lines || "    (no outliers cached)"}`;
      })
      .join("\n");

    const count = data.count ?? 3;
    const { createLovableAi } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY missing");
    const ai = createLovableAi(apiKey);

    const prompt = `You are a senior YouTube growth strategist working 1:1 with a creator. Be specific, not generic.
${groundRules()}

Creator context:
- Niche keywords (HARD constraint — every concept must stay strictly within this niche): ${keywords.join(", ")}
- Channel size: ${project.subscriber_count?.toLocaleString() ?? "0"} subs
- Goal: ${project.goal ?? "growth"}

What is ACTUALLY outperforming in their niche right now (competitor outlier videos):
${competitorSummary || "(no competitor data cached yet — use deep knowledge of this exact niche, name real channels/videos you know to be working)"}

How the creator's own past videos did:
${(await pastResults(supabase, project.id)) || "(none tracked yet)"}

The creator pitched THIS idea (verbatim):
"""${data.idea}"""

Your job:
1. Decide niche fit honestly. If OFF-NICHE (e.g. cooking pitched by a travel creator), set analysis.fit to explain why, return concepts: [].
2. Otherwise, do a real strategic analysis — not generic advice. Reference specific competitor outliers above when you can. Identify the non-obvious angle.
3. Produce EXACTLY ${count} concepts that reframe the pitch through a DIFFERENTIATED angle. Each concept MUST:
   - Name 1-2 specific competitor videos (from the list above, or real videos you know in this niche) it builds on, in why_now.
   - Use a hook that's specific and concrete — NEVER generic phrases like "Top 5...", "Ultimate guide to...", "Everything you need to know about...", "The complete...", "Why X is the best".
   - Have a sharp, contrarian or insight-driven angle, not the obvious take everyone else is doing.
   - Be makeable solo with no big budget.

Return ONLY strict minified JSON, no markdown, exact shape:
{"analysis":{"fit":"1-2 sentences on niche fit","demand":"1 sentence on what the listed videos suggest about interest in THIS pitch, or say plainly that they do not show it either way","difficulty":"1 sentence on production effort","audience":"1 sentence on exactly who watches this","angle":"1 sentence: the specific differentiated angle you're taking vs the obvious take"},"concepts":[{"hook":"1-sentence hook (specific, no generic phrasing)","titles":["t1","t2","t3"],"thumbnail_brief":"what to show + overlay text","target_keyword":"primary keyword","why_now":"1 sentence naming 1-2 specific competitor videos this builds on"}]}`;

    const { text } = await generateText({ model: ai("google/gemini-3.1-pro-preview"), prompt });
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error("AI returned no JSON");
    const parsed = JSON.parse(m[0]) as { analysis: IdeaAnalysis; concepts: Concept[] };
    return { analysis: parsed.analysis, concepts: parsed.concepts ?? [] };
  });

export const generatePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) throw new Error("Create a project first.");
    const keywords: string[] = project.niche_keywords ?? [];
    if (!keywords.length) throw new Error("Add niche keywords to this project first.");

    const { data: watch } = await supabase.from("watchlist").select("*").eq("project_id", project.id).limit(10);
    const competitorIds = (watch ?? []).map((w: any) => w.competitor_channel_id);
    let cached: any[] = [];
    if (competitorIds.length) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data } = await supabaseAdmin.from("cached_research").select("*").in("channel_id", competitorIds);
      cached = data ?? [];
    }

    const outlierSummary = cached
      .flatMap((c) =>
        (c.outlier_videos_json as any[] | null)?.slice(0, 3).map((v) => `- "${v.title}" (${v.views} views, ${v.outlier_score}x) on ${c.channel_name}`) ?? [],
      )
      .join("\n");

    const { createLovableAi, DEFAULT_MODEL } = await import("./ai-gateway.server");
    const { generateText } = await import("ai");
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) throw new Error("LOVABLE_API_KEY missing");
    const ai = createLovableAi(apiKey);

    const prompt = `You are a YouTube growth coach for a small creator.\n${groundRules()}\nNiche keywords: ${keywords.join(", ")}\nGoal: ${project.goal ?? "growth"}\nTheir channel size: ${project.subscriber_count?.toLocaleString() ?? "0"} subs.\n\nWhat is outperforming in their niche right now:\n${outlierSummary || "(no competitor data yet — use your knowledge of the niche)"}\n\nHow this creator's own past videos did (do more of what worked, avoid repeating what did not):\n${(await pastResults(supabase, project.id)) || "(none tracked yet)"}\n\nProduce EXACTLY 5 video concepts they should make this week. Each must be:\n- Achievable solo, no big budget\n- Tied to a pattern actually working in this niche\n- Worth the creator's time\n\nReturn ONLY strict minified JSON of this exact shape:\n{"concepts":[\n  {\n    "hook":"1-sentence hook the video opens with",\n    "titles":["title option 1","title option 2","title option 3"],\n    "thumbnail_brief":"What to show + overlay text (1-2 sentences)",\n    "target_keyword":"primary keyword they should target",\n    "why_now":"1 sentence on why this works now in their niche"\n  }\n]}\nNo markdown, no commentary.`;

    const { text } = await generateText({ model: ai(DEFAULT_MODEL), prompt });
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error("AI returned no JSON");
    const parsed = JSON.parse(m[0]) as { concepts: Concept[] };
    if (!parsed.concepts?.length) throw new Error("AI returned no concepts");

    const { data: plan, error } = await supabase
      .from("content_plans")
      .insert({
        user_id: userId,
        project_id: project.id,
        concepts_json: parsed.concepts as any,
        source_competitors: competitorIds,
      } as any)
      .select()
      .single();
    if (error) throw new Error(error.message);

    const rows = parsed.concepts.map((c, i) => ({
      user_id: userId,
      project_id: project.id,
      content_plan_id: plan.id,
      concept_index: i,
      concept_snapshot: c as any,
      niche_keywords: keywords,
      status: "suggested" as const,
    }));
    await supabase.from("concept_outcomes").insert(rows as any);

    return plan;
  });

export const getLatestPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) return null;
    const { data, error } = await supabase
      .from("content_plans")
      .select("*")
      .eq("project_id", project.id)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  });

/** Earlier plans stay readable instead of disappearing when a new one is made. */
export const getPlans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) return [];
    const { data, error } = await supabase
      .from("content_plans")
      .select("id, created_at, concepts_json")
      .eq("project_id", project.id)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);
    return data ?? [];
  });

const ConceptInput = z.object({
  hook: z.string().min(1).max(600),
  titles: z.array(z.string().max(300)).max(6),
  thumbnail_brief: z.string().max(1000),
  target_keyword: z.string().max(120),
  why_now: z.string().max(1000),
});

/** Move an idea from the pitch box into the newest plan, so it can be tracked like the others. */
export const saveConcept = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ConceptInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) throw new Error("Create a project first.");
    const { data: latest } = await supabase
      .from("content_plans")
      .select("id, concepts_json")
      .eq("project_id", project.id)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const existing = (latest?.concepts_json as Concept[] | undefined) ?? [];
    if (existing.some((c) => c.hook === data.hook)) throw new Error("That idea is already in your plan.");
    let planId = latest?.id;
    if (planId) {
      const { error } = await supabase
        .from("content_plans")
        .update({ concepts_json: [...existing, data] as any })
        .eq("id", planId)
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
    } else {
      const { data: created, error } = await supabase
        .from("content_plans")
        .insert({ user_id: userId, project_id: project.id, concepts_json: [data] as any } as any)
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      planId = created.id;
    }
    const { error } = await supabase.from("concept_outcomes").insert({
      user_id: userId,
      project_id: project.id,
      content_plan_id: planId,
      concept_index: existing.length,
      concept_snapshot: data as any,
      niche_keywords: project.niche_keywords ?? [],
      status: "suggested",
    } as any);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const MarkMadeInput = z.object({
  outcome_id: z.string().uuid(),
  video_url: z.string().trim().min(8).max(500),
});

/** Everything we store the moment a video is linked. The starting subscriber count lives in the snapshot. */
function measuredFields(
  v: { id: string; viewCount: number },
  project: any,
  liveSubs: number | null,
  snapshot: OutcomeSnapshot,
) {
  const now = new Date().toISOString();
  const start = liveSubs ?? undefined;
  return {
    status: "measured",
    video_url: `https://www.youtube.com/watch?v=${v.id}`,
    video_id: v.id,
    marked_made_at: now,
    measured_at: now,
    views: v.viewCount,
    outlier_score: outlierScore(v.viewCount, liveSubs ?? project?.subscriber_count ?? 0),
    subs_gained: start == null ? null : 0,
    concept_snapshot: { ...snapshot, subs_at_made: start },
  };
}

/** Track a video the creator already published, without it having been one of our ideas. */
export const trackVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ video_url: z.string().trim().min(8).max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) throw new Error("Create a project first.");
    const { parseYouTubeVideoId, getVideoById } = await import("./youtube.server");
    const vid = parseYouTubeVideoId(data.video_url);
    if (!vid) throw new Error("That is not a YouTube video link.");
    const { data: existing } = await supabase
      .from("concept_outcomes")
      .select("id")
      .eq("project_id", project.id)
      .eq("user_id", userId)
      .eq("video_id", vid)
      .limit(1);
    if (existing?.length) throw new Error("You are already tracking that video.");
    const v = await getVideoById(vid);
    if (!v) throw new Error("YouTube has no public video at that link. Check it and try again.");
    const { error } = await supabase.from("concept_outcomes").insert({
      user_id: userId,
      project_id: project.id,
      content_plan_id: null,
      concept_index: 0,
      niche_keywords: project.niche_keywords ?? [],
      ...measuredFields(v, project, await linkedChannelSubs(project), {
        hook: v.title,
        titles: [v.title],
        source: "own",
      }),
    } as any);
    if (error) throw new Error(error.message);
    return { video_title: v.title };
  });

/** Undo a wrong link. An idea goes back to the plan; a video the creator added is removed. */
export const untrackVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ outcome_id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row } = await supabase
      .from("concept_outcomes")
      .select("concept_snapshot")
      .eq("id", data.outcome_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!row) return { ok: true };
    const { subs_at_made: _start, ...snapshot } = (row.concept_snapshot ?? {}) as OutcomeSnapshot;
    const table = supabase.from("concept_outcomes");
    const { error } = await (
      snapshot.source === "own"
        ? table.delete()
        : table.update({
            status: "suggested",
            video_url: null,
            video_id: null,
            marked_made_at: null,
            measured_at: null,
            views: null,
            subs_gained: null,
            outlier_score: null,
            concept_snapshot: snapshot as any,
          })
    )
      .eq("id", data.outcome_id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const markConceptMade = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => MarkMadeInput.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { parseYouTubeVideoId, getVideoById } = await import("./youtube.server");
    const vid = parseYouTubeVideoId(data.video_url);
    if (!vid) throw new Error("That is not a YouTube video link.");

    // Verify the video exists before saving anything.
    const v = await getVideoById(vid);
    if (!v) throw new Error("YouTube has no public video at that link. Check it and try again.");

    const { data: row } = await supabase
      .from("concept_outcomes")
      .select("concept_snapshot")
      .eq("id", data.outcome_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!row) throw new Error("That idea no longer exists.");
    const project = await getActiveProject(supabase, userId);
    const baseUpdate = measuredFields(v, project, await linkedChannelSubs(project), {
      ...((row.concept_snapshot ?? {}) as OutcomeSnapshot),
    });

    const { error } = await supabase
      .from("concept_outcomes")
      .update(baseUpdate as any)
      .eq("id", data.outcome_id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true, video_title: v.title };
  });

export const getOutcomes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) return [];
    const { data, error } = await supabase
      .from("concept_outcomes")
      .select("*")
      .eq("project_id", project.id)
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return data ?? [];
  });

export const measureMyOutcomes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const project = await getActiveProject(supabase, userId);
    if (!project) return { measured: 0, skipped: 0 };
    const { data: rows } = await supabase
      .from("concept_outcomes")
      .select("*")
      .eq("project_id", project.id)
      .eq("user_id", userId)
      .in("status", ["made", "measured"]);
    if (!rows?.length) return { measured: 0, skipped: 0 };

    const { getVideoById } = await import("./youtube.server");
    const liveSubs = await linkedChannelSubs(project);
    const currentSubs: number = liveSubs ?? project.subscriber_count ?? 0;

    let measured = 0;
    let skipped = 0;
    for (const r of rows as any[]) {
      if (!r.video_id) { skipped++; continue; }
      try {
        const v = await getVideoById(r.video_id, { fresh: true });
        if (!v) {
          console.warn("measure: video not found", { outcome_id: r.id, video_id: r.video_id });
          skipped++;
          continue;
        }
        await supabase
          .from("concept_outcomes")
          .update({
            status: "measured",
            views: v.viewCount,
            outlier_score: outlierScore(v.viewCount, currentSubs),
            subs_gained: subsSince(liveSubs, r.concept_snapshot),
            measured_at: new Date().toISOString(),
          })
          .eq("id", r.id);
        measured++;
      } catch (e) {
        console.error("measure failed", r.id, e);
        skipped++;
      }
    }
    if (project.channel_id && currentSubs !== project.subscriber_count) {
      await supabase.from("projects").update({ subscriber_count: currentSubs }).eq("id", project.id);
    }
    return { measured, skipped };
  });
