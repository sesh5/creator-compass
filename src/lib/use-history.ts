import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { errorText } from "./format";
import { deleteHistory, listHistory, type HistoryEntry } from "./history.functions";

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
