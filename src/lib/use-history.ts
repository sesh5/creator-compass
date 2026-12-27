import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { toast } from "sonner";
import { errorText } from "./format";
import {
  deleteHistory,
  importSuggestions,
  listHistory,
  type HistoryEntry,
} from "./history.functions";

export function useHistory(enabled = true) {
  const fn = useServerFn(listHistory);
  return useQuery({ queryKey: ["history"], queryFn: () => fn(), enabled });
}

/** Removes one entry straight away, or all of them, and puts the list back if the server says no. */
export function useDeleteHistory() {
  const qc = useQueryClient();
  const fn = useServerFn(deleteHistory);
  return useMutation({
    mutationFn: (id?: string) => fn({ data: { id } }),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ["history"] });
      const before = qc.getQueryData<HistoryEntry[]>(["history"]);
      qc.setQueryData<HistoryEntry[]>(["history"], (h) =>
        id ? h?.filter((e) => e.id !== id) : [],
      );
      return { before };
    },
    onError: (e, _id, ctx) => {
      qc.setQueryData(["history"], ctx?.before);
      toast.error(errorText(e, "Could not remove that"));
    },
    onSuccess: () => {
      // Results and suggestions are read from the history, so forget the copies held on this page too.
      qc.removeQueries({ queryKey: ["search"], type: "inactive" });
      qc.invalidateQueries({ queryKey: ["suggestions"] });
      qc.invalidateQueries({ queryKey: ["history"] });
    },
  });
}

const OLD_KEY = "ca-suggestions:";

/**
 * Suggestions used to be kept in the browser, where the next person to sign in could find them. This
 * moves the ones for the signed-in person's own projects to their history and removes the rest.
 */
export function useMoveOldSuggestions(projectIds: string[] | undefined) {
  const qc = useQueryClient();
  const fn = useServerFn(importSuggestions);
  const ids = projectIds?.join(",");
  useEffect(() => {
    if (ids === undefined) return;
    const own = new Set(ids.split(","));
    const old = Object.keys(localStorage).filter((k) => k.startsWith(OLD_KEY));
    for (const key of old) {
      const projectId = key.slice(OLD_KEY.length);
      const text = localStorage.getItem(key);
      localStorage.removeItem(key);
      if (!text || !own.has(projectId)) continue;
      Promise.resolve()
        .then(() => fn({ data: { project_id: projectId, ...JSON.parse(text) } }))
        .then(() => {
          qc.invalidateQueries({ queryKey: ["suggestions"] });
          qc.invalidateQueries({ queryKey: ["history"] });
        })
        .catch((e) => {
          console.error("old suggestions not moved", e);
          localStorage.setItem(key, text);
        });
    }
  }, [ids, fn, qc]);
}
