import type { SupabaseClient } from "@supabase/supabase-js";

export type HistoryKind = "lookup" | "suggest" | "channel";

/** The generated database types do not list this table yet. */
export const historyTable = (sb: unknown) => (sb as SupabaseClient).from("search_history");

export const KEEP_DAYS = 30;
export const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

/**
 * Adds one line to the signed-in person's history. The same search again replaces the older line, so
 * the list stays short. History is never worth failing a search for, so problems are only logged.
 */
export async function remember(
  sb: unknown,
  userId: string,
  entry: { kind: HistoryKind; query: string; projectId?: string | null; results: object },
): Promise<string | null> {
  const query = entry.query.trim().slice(0, 400);
  if (!query) return null;
  const { data, error } = await historyTable(sb)
    .insert({
      user_id: userId,
      project_id: entry.projectId ?? null,
      kind: entry.kind,
      query,
      results: entry.results,
    })
    .select("id")
    .single();
  if (error) {
    console.error("history not saved", error.message);
    return null;
  }
  let older = historyTable(sb)
    .delete()
    .eq("user_id", userId)
    .eq("kind", entry.kind)
    .eq("query", query)
    .neq("id", data.id);
  if (entry.kind === "suggest" && entry.projectId) older = older.eq("project_id", entry.projectId);
  const { error: tidyError } = await older;
  if (tidyError) console.error("old history not removed", tidyError.message);
  return data.id as string;
}
