import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { DialogTitle } from "@/components/ui/dialog";
import { getWatchlist } from "@/lib/discovery.functions";
import { useProfile, useSwitchProject } from "@/lib/use-project";
import { formatNumber } from "@/lib/format";

export const PAGES = [
  { to: "/discover", label: "Discover" },
  { to: "/plan", label: "What to make" },
  { to: "/results", label: "Results" },
  { to: "/analytics", label: "Analytics" },
  { to: "/projects", label: "Projects" },
] as const;

export function CommandMenu({
  open,
  onOpenChange,
  dark,
  onToggleTheme,
  onSignOut,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
}) {
  const navigate = useNavigate();
  const watchFn = useServerFn(getWatchlist);
  const { data: watchlist } = useQuery({
    queryKey: ["watchlist"],
    queryFn: () => watchFn(),
    enabled: open,
  });
  const { data: profile } = useProfile();
  const switchProject = useSwitchProject();
  const run = (action: () => void) => () => {
    onOpenChange(false);
    action();
  };
  const others = (profile?.projects ?? []).filter((p) => p.id !== profile?.active_project?.id);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <DialogTitle className="sr-only">Go to</DialogTitle>
      <CommandInput placeholder="Go to a page, channel or project" />
      <CommandList>
        <CommandEmpty>Nothing matches that.</CommandEmpty>
        <CommandGroup heading="Pages">
          {PAGES.map((p) => (
            <CommandItem key={p.to} onSelect={run(() => navigate({ to: p.to }))}>
              {p.label}
            </CommandItem>
          ))}
        </CommandGroup>
        {!!watchlist?.length && (
          <CommandGroup heading="Channel teardowns">
            {watchlist.map((w) => (
              <CommandItem
                key={w.id}
                value={`${w.channel_name} ${w.id}`}
                onSelect={run(() =>
                  navigate({
                    to: "/teardown/$channelId",
                    params: { channelId: w.competitor_channel_id },
                  }),
                )}
              >
                {w.channel_name}
                <span className="ml-auto text-muted-foreground">
                  {formatNumber(w.subscriber_count)}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {others.length > 0 && (
          <CommandGroup heading="Switch project">
            {others.map((p) => (
              <CommandItem
                key={p.id}
                value={`project ${p.name} ${p.id}`}
                onSelect={run(() => switchProject.mutate(p.id))}
              >
                {p.name}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading="Settings">
          <CommandItem onSelect={run(onToggleTheme)}>
            Use {dark ? "light" : "dark"} theme
          </CommandItem>
          <CommandItem onSelect={run(onSignOut)}>Sign out</CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
