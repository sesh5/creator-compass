import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { getActiveProject } from "./projects.functions";
import type { ChannelHit, Suggestions } from "./discovery.functions";

export type HistoryEntry = {
  id: string;
  project_id: string | null;
  created_at: string;
} & (
  | { kind: "lookup"; query: string; results: { channels: ChannelHit[] } }
  | { kind: "suggest"; query: string; results: Suggestions }
  | {
      kind: "channel";
      query: string;
      results: { channel_id: string; subscriber_count: number };
    }
);

/** Everything the signed-in person searched for or opened in the last 30 days, newest first. */
export const listHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<HistoryEntry[]> => {
    const { historyTable, daysAgo, KEEP_DAYS } = await import("./history.server");
    const { data, error } = await historyTable(context.supabase)
      .select("id, project_id, kind, query, results, created_at")
      .eq("user_id", context.userId)
      .gte("created_at", daysAgo(KEEP_DAYS))
      .order("created_at", { ascending: false })
      .limit(300);
    if (error) throw new Error(error.message);
    return (data ?? []) as HistoryEntry[];
  });

/** The newest suggestions for the open project, or one earlier set by its id. */
export const getSuggestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid().optional() }).parse(d))
  .handler(
    async ({
      data,
      context,
    }): Promise<{ id: string | null; at: string; data: Suggestions } | null> => {
      const { supabase, userId } = context;
      const { historyTable, daysAgo, KEEP_DAYS } = await import("./history.server");
      let q = historyTable(supabase)
        .select("id, results, created_at")
        .eq("user_id", userId)
        .eq("kind", "suggest")
        .gte("created_at", daysAgo(KEEP_DAYS));
      if (data.id) q = q.eq("id", data.id);
      else {
        const project = await getActiveProject(supabase, userId);
        if (!project) return null;
        q = q.eq("project_id", project.id);
      }
      const { data: row, error } = await q
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return row ? { id: row.id, at: row.created_at, data: row.results as Suggestions } : null;
    },
  );

/** Removes one entry, or everything when no id is given. The database only lets people delete their own. */
export const deleteHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { historyTable } = await import("./history.server");
    let q = historyTable(context.supabase).delete().eq("user_id", context.userId);
    if (data.id) q = q.eq("id", data.id);
    const { error } = await q;
    if (error) throw new Error(error.message);
    return { ok: true };
  });

const OldSuggestions = z.object({
  project_id: z.string().uuid(),
  at: z.string().datetime(),
  data: z.object({
    band_label: z.string().max(80),
    user_subs: z.number(),
    candidate_count: z.number(),
    competitors: z
      .array(
        z.object({
          channel_id: z.string().max(64),
          channel_name: z.string().max(200),
          subscriber_count: z.number(),
          thumbnail_url: z.string().max(500),
          view_count: z.number(),
          video_count: z.number(),
          niche_tag: z.string().max(200),
          why_watch: z.string().max(600),
        }),
      )
      .max(12),
  }),
});

/** Moves suggestions that an earlier version kept in the browser into the person's own history. */
export const importSuggestions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => OldSuggestions.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { historyTable, daysAgo, KEEP_DAYS } = await import("./history.server");
    if (data.at < daysAgo(KEEP_DAYS)) return { ok: true };
    const { data: project } = await supabase
      .from("projects")
      .select("niche_keywords")
      .eq("id", data.project_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!project) return { ok: true };
    const { error } = await historyTable(supabase).insert({
      user_id: userId,
      project_id: data.project_id,
      kind: "suggest",
      query: (project.niche_keywords ?? []).join(", ").slice(0, 400) || "your keywords",
      results: data.data,
      created_at: data.at > new Date().toISOString() ? new Date().toISOString() : data.at,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
