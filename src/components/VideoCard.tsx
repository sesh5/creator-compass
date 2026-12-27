import { Link } from "@tanstack/react-router";
import { CopyIcon, SizeBar, Thumb, Views } from "@/components/Primitives";
import { Button } from "@/components/ui/button";
import { formatDay, ideaFrom, videoUrl } from "@/lib/format";
import type { OutlierVideo } from "@/lib/teardown.functions";

export function VideoCard({
  video: v,
  max,
  channel,
  channelId,
}: {
  video: OutlierVideo;
  /** The highest score in the list, so that all bars in it can be compared. */
  max: number;
  channel: string;
  /** Set where videos from several channels are mixed. */
  channelId?: string;
}) {
  return (
    <li className="flex flex-col">
      <Thumb id={v.video_id} src={v.thumbnail} title={v.title} />
      <h3 className="mt-3 line-clamp-2 text-base font-semibold leading-snug">
        <a href={videoUrl(v.video_id)} target="_blank" rel="noreferrer" className="hover:underline">
          {v.title}
        </a>
      </h3>
      <p className="mb-3 mt-1 text-sm text-muted-foreground">
        {channelId && (
          <>
            <Link
              to="/teardown/$channelId"
              params={{ channelId }}
              className="hover:text-foreground hover:underline"
            >
              {channel}
            </Link>
            ,{" "}
          </>
        )}
        {formatDay(v.published_at)}
      </p>
      <div className="mt-auto space-y-2">
        <SizeBar score={v.outlier_score} max={max} />
        <Views views={v.views} score={v.outlier_score} />
        <div className="flex items-center gap-1">
          <Button asChild size="sm" variant="outline">
            <Link to="/plan" search={{ idea: ideaFrom(v.title, channel) }}>
              Make my version
            </Link>
          </Button>
          <CopyIcon text={v.title} label="Copy title" />
        </div>
      </div>
    </li>
  );
}
