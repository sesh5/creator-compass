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
