import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { KeywordInput } from "@/components/KeywordInput";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorText, parseSubs } from "@/lib/format";
import { createProject, updateProject } from "@/lib/projects.functions";
import { useRefreshProject } from "@/lib/use-project";

export const GOALS = [
  { id: "first_1k", title: "Reach 1,000 subscribers" },
  { id: "more_views", title: "Get more views" },
  { id: "monetization", title: "Earn from YouTube" },
] as const;

export type Goal = (typeof GOALS)[number]["id"];

export type EditableProject = {
  id: string;
  name: string;
  channel_url?: string | null;
  subscriber_count?: number | null;
  niche_keywords?: string[] | null;
  goal?: string | null;
};

export function GoalPicker({
  value,
  onChange,
}: {
  value: Goal | null;
  onChange: (g: Goal) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Goal</legend>
      {GOALS.map((g) => (
        <label key={g.id} className="flex min-h-9 cursor-pointer items-center gap-2.5">
          <input
            type="radio"
            name="goal"
            checked={value === g.id}
            onChange={() => onChange(g.id)}
            className="h-4 w-4 accent-foreground"
          />
          {g.title}
        </label>
      ))}
    </fieldset>
  );
}

export function ProjectFormDialog({
  open,
  onOpenChange,
  existing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existing?: EditableProject | null;
}) {
  const createFn = useServerFn(createProject);
  const updateFn = useServerFn(updateProject);
  const refresh = useRefreshProject();

  const [name, setName] = useState("");
  const [channelUrl, setChannelUrl] = useState("");
  const [subCount, setSubCount] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [goal, setGoal] = useState<Goal>("first_1k");

  useEffect(() => {
    if (!open) return;
    setName(existing?.name ?? "");
    setChannelUrl(existing?.channel_url ?? "");
    setSubCount(existing?.subscriber_count != null ? String(existing.subscriber_count) : "");
    setKeywords(existing?.niche_keywords ?? []);
    setGoal((existing?.goal as Goal) ?? "first_1k");
  }, [open, existing]);

  const mut = useMutation({
    mutationFn: async () => {
      const shared = {
        name: name.trim(),
        channel_url: channelUrl.trim() || null,
        niche_keywords: keywords,
        goal,
      };
      if (existing) {
        await updateFn({
          data: { ...shared, id: existing.id, subscriber_count: parseSubs(subCount) },
        });
      } else {
        await createFn({
          data: { ...shared, subscriber_count: subCount.trim() ? parseSubs(subCount) : null },
        });
      }
    },
    onSuccess: () => {
      refresh();
      onOpenChange(false);
    },
    onError: (e) => toast.error(errorText(e, "Could not save the project")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>{existing ? "Edit project" : "New project"}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            mut.mutate();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="pname">Name</Label>
            <Input
              id="pname"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pkeywords">What the channel is about</Label>
            <KeywordInput id="pkeywords" value={keywords} onChange={setKeywords} />
          </div>
          <div className="grid gap-5 sm:grid-cols-[1fr_9rem]">
            <div className="space-y-1.5">
              <Label htmlFor="purl">Channel link or @handle, if you have one</Label>
              <Input id="purl" value={channelUrl} onChange={(e) => setChannelUrl(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="psubs">Subscribers</Label>
              <Input
                id="psubs"
                inputMode="numeric"
                value={subCount}
                onChange={(e) => setSubCount(e.target.value)}
              />
            </div>
          </div>
          <GoalPicker value={goal} onChange={setGoal} />
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!name.trim() || !keywords.length || mut.isPending}>
              {mut.isPending ? "Saving" : existing ? "Save" : "Create project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
