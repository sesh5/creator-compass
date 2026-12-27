import { Link } from "@tanstack/react-router";
import { Check, Plus, Trash2 } from "lucide-react";
import { Avatar, IconButton } from "@/components/Primitives";
import { Button } from "@/components/ui/button";
import { formatNumber, formatTimes } from "@/lib/format";
import { useProfile } from "@/lib/use-project";
import { type Channel, useWatchToggle } from "@/lib/use-watchlist";

/** One channel in a list. The name opens our page about it, because that is what people came for. */
export function ChannelRow({
  channel: c,
  note,
  watchlist,
}: {
  channel: Channel;
  note?: string | null;
  watchlist?: boolean;
}) {
  const { data: profile } = useProfile();
  const { isSaved, isBusy, toggle } = useWatchToggle();
  const mySubs = profile?.subscriber_count ?? 0;
  const saved = isSaved(c.channel_id);
  const busy = isBusy(c.channel_id);

  return (
    <li className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-4 gap-y-3 border-b py-4 md:grid-cols-[3.5rem_minmax(0,1fr)_auto] md:items-center">
      <Avatar src={c.thumbnail_url} name={c.channel_name} className="h-14 w-14 text-lg" />
      <div className="min-w-0">
        <p>
          <Link
            to="/teardown/$channelId"
            params={{ channelId: c.channel_id }}
            className="text-[17px] font-semibold hover:underline"
          >
            {c.channel_name}
          </Link>
        </p>
        <p className="text-sm text-muted-foreground">
          {formatNumber(c.subscriber_count)} subscribers
          {mySubs > 0 && `, ${formatTimes(c.subscriber_count / mySubs)} your size`}
        </p>
        {note && <p className="mt-1 line-clamp-2 max-w-[75ch] text-sm">{note}</p>}
      </div>
      <div className="col-start-2 flex items-center gap-2 md:col-start-3">
        <Button asChild variant="outline">
          <Link to="/teardown/$channelId" params={{ channelId: c.channel_id }}>
            See what works
          </Link>
        </Button>
        {watchlist ? (
          <IconButton label={`Remove ${c.channel_name}`} onClick={() => toggle(c)} disabled={busy}>
            <Trash2 />
          </IconButton>
        ) : (
          <Button
            variant={saved ? "secondary" : "default"}
            onClick={() => toggle(c)}
            disabled={busy}
            aria-pressed={saved}
            className="w-24"
          >
            {saved ? <Check /> : <Plus />}
            {saved ? "Saved" : "Save"}
          </Button>
        )}
      </div>
    </li>
  );
}
