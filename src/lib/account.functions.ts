import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const OWN_TABLES = [
  "projects",
  "watchlist",
  "search_history",
  "content_plans",
  "concept_outcomes",
  "teardown_chats",
  "title_lab_runs",
  "benchmark_targets",
  "benchmark_snapshots",
] as const;

/** Reads every table as the signed-in person, so the database itself decides what is theirs. */
export const exportMyData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ json: string }> => {
    const sb = context.supabase as unknown as SupabaseClient;
    const { data: profile, error } = await sb.from("profiles").select("*").eq("id", context.userId);
    if (error) throw new Error(error.message);
    const tables = await Promise.all(
      OWN_TABLES.map(async (t) => {
        const { data, error } = await sb.from(t).select("*").eq("user_id", context.userId);
        if (error) throw new Error(error.message);
        return [t, data ?? []] as const;
      }),
    );
    const all = { exported_at: new Date().toISOString(), profile, ...Object.fromEntries(tables) };
    return { json: JSON.stringify(all, null, 2) };
  });

/** Deletes the sign-in. Every table refers to it, so the database removes all their rows with it. */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ confirm: z.literal("delete") }).parse(d))
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
