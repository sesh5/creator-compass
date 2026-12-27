import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { KeywordInput } from "@/components/KeywordInput";
import { GoalPicker, type Goal } from "@/components/ProjectFormDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorText, parseSubs } from "@/lib/format";
import { pickPeerBand } from "@/lib/peer-band";
import { completeOnboarding } from "@/lib/profile.functions";
import { useProfile, useRefreshProject } from "@/lib/use-project";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({
    meta: [{ title: "Welcome to CreatorArena" }, { name: "robots", content: "noindex" }],
  }),
  component: Onboarding,
});

function Onboarding() {
  const router = useRouter();
  const refresh = useRefreshProject();
  const { data: profile } = useProfile();
  const [channelUrl, setChannelUrl] = useState("");
  const [subCount, setSubCount] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [goal, setGoal] = useState<Goal>("first_1k");

  useEffect(() => {
    if (profile?.onboarded) router.navigate({ to: "/discover" });
  }, [profile, router]);

  const submit = useServerFn(completeOnboarding);
  const mut = useMutation({
    mutationFn: () =>
      submit({
        data: {
          channel_url: channelUrl.trim() || null,
          subscriber_count: subCount.trim() ? parseSubs(subCount) : null,
          niche_keywords: keywords,
          goal,
        },
      }),
    onSuccess: async (r) => {
      if (r.channel_title) toast(`Linked ${r.channel_title}`);
      // Discover sends anyone who is not set up back here, so it must not see the old profile.
      await refresh();
      router.navigate({ to: "/discover" });
    },
    onError: (e) => toast.error(errorText(e, "Could not save that. Try again.")),
  });

  return (
    <form
      className="max-w-xl space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        mut.mutate();
      }}
    >
      <div>
        <h1>Tell us about your channel</h1>
        <p className="mt-1.5 text-muted-foreground">
          This decides which channels we compare you with. You can change it later.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="keywords">What are your videos about?</Label>
        <KeywordInput id="keywords" value={keywords} onChange={setKeywords} />
        <p className="text-sm text-muted-foreground">
          Three to five works well. Use words a viewer would type into YouTube.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="channel">Your channel link or @handle</Label>
        <Input
          id="channel"
          placeholder="@yourchannel"
          value={channelUrl}
          onChange={(e) => setChannelUrl(e.target.value)}
        />
        <p className="text-sm text-muted-foreground">
          Leave it empty if you have not started one. With a link, we can also show subscriber
          growth.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="subs">Subscribers today</Label>
        <Input
          id="subs"
          inputMode="numeric"
          placeholder="0"
          className="max-w-[10rem]"
          value={subCount}
          onChange={(e) => setSubCount(e.target.value)}
        />
        <p className="text-sm text-muted-foreground">
          We will look for channels with {pickPeerBand(parseSubs(subCount)).label} subscribers. If
          you gave a link, the real count from YouTube is used.
        </p>
      </div>

      <GoalPicker value={goal} onChange={setGoal} />

      <div>
        <Button type="submit" size="lg" disabled={!keywords.length || mut.isPending}>
          {mut.isPending ? "Setting up" : "Start"}
        </Button>
        {!keywords.length && (
          <p className="mt-2 text-sm text-muted-foreground">
            Add at least one subject to continue.
          </p>
        )}
      </div>
    </form>
  );
}
