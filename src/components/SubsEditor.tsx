import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { errorText, formatNumber, parseSubs } from "@/lib/format";
import { pickPeerBand } from "@/lib/peer-band";
import { updateSubscriberCount } from "@/lib/profile.functions";
import { useRefreshProject } from "@/lib/use-project";

export function SubsEditor({ subs }: { subs: number | null | undefined }) {
  const updateFn = useServerFn(updateSubscriberCount);
  const refresh = useRefreshProject();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");

  const mut = useMutation({
    mutationFn: (n: number) => updateFn({ data: { subscriber_count: n } }),
    onSuccess: () => {
      refresh();
      setOpen(false);
    },
    onError: (e) => toast.error(errorText(e, "Could not save that")),
  });

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (o) setValue(String(subs ?? 0));
        setOpen(o);
      }}
    >
      <PopoverTrigger
        aria-label={`You have ${formatNumber(subs ?? 0)} subscribers. Change`}
        className="group flex h-9 w-full items-center justify-between gap-2 rounded-md px-2.5 text-left text-muted-foreground hover:bg-secondary hover:text-foreground"
      >
        {formatNumber(subs ?? 0)} subscribers
        <Pencil className="h-3.5 w-3.5 shrink-0" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            mut.mutate(parseSubs(value));
          }}
        >
          <Label htmlFor="my-subs">Your subscribers</Label>
          <Input
            id="my-subs"
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <p className="text-[13px] text-muted-foreground">
            We will look for channels with {pickPeerBand(parseSubs(value)).label} subscribers.
          </p>
          <Button type="submit" size="sm" disabled={mut.isPending}>
            {mut.isPending ? "Saving" : "Save"}
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
