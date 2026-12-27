import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { addToWatchlist, getWatchlist, removeFromWatchlist } from "./discovery.functions";
import { errorText } from "./format";

export type Channel = {
  channel_id: string;
  channel_name: string;
  subscriber_count: number;
  thumbnail_url?: string | null;
  niche_tag?: string | null;
  why_watch?: string | null;
};

export function useWatchlist(enabled = true) {
  const fn = useServerFn(getWatchlist);
  return useQuery({ queryKey: ["watchlist"], queryFn: () => fn(), enabled });
}

export function useWatchToggle() {
  const qc = useQueryClient();
  const addFn = useServerFn(addToWatchlist);
  const removeFn = useServerFn(removeFromWatchlist);
  const { data: watchlist } = useWatchlist();
  const saved = new Set((watchlist ?? []).map((w) => w.competitor_channel_id));

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["watchlist"] });
    qc.invalidateQueries({ queryKey: ["watchlist-videos"] });
  };
  const add = useMutation({
    mutationFn: (c: Channel) =>
      addFn({
        data: {
          channel_id: c.channel_id,
          channel_name: c.channel_name,
          subscriber_count: c.subscriber_count,
          thumbnail_url: c.thumbnail_url,
          niche_tag: c.niche_tag,
          why_watch: c.why_watch,
        },
      }),
    onSuccess: refresh,
    onError: (e) => toast.error(errorText(e, "Could not save that channel")),
  });
  const remove = useMutation({
    mutationFn: (c: Channel) => removeFn({ data: { channel_id: c.channel_id } }),
    onSuccess: (_r, c) => {
      refresh();
      toast(`Removed ${c.channel_name}`, {
        action: { label: "Undo", onClick: () => add.mutate(c) },
      });
    },
    onError: (e) => toast.error(errorText(e, "Could not remove that channel")),
  });

  return {
    isSaved: (id: string) => saved.has(id),
    isBusy: (id: string) =>
      (add.isPending && add.variables?.channel_id === id) ||
      (remove.isPending && remove.variables?.channel_id === id),
    toggle: (c: Channel) => (saved.has(c.channel_id) ? remove.mutate(c) : add.mutate(c)),
  };
}
