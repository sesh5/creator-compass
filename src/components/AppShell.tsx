import { Link, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { type ReactNode, useEffect, useState } from "react";
import {
  BarChart3,
  Clapperboard,
  LineChart,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Sun,
  Telescope,
} from "lucide-react";
import { CommandMenu } from "@/components/CommandMenu";
import { Avatar, IconButton, Mark } from "@/components/Primitives";
import { ProjectSwitcher } from "@/components/ProjectSwitcher";
import { SubsEditor } from "@/components/SubsEditor";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { getWatchlist } from "@/lib/discovery.functions";
import { useTheme } from "@/lib/theme";
import { useProfile } from "@/lib/use-project";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/discover", label: "Discover", short: "Discover", icon: Telescope },
  { to: "/plan", label: "What to make", short: "Make", icon: Clapperboard },
  { to: "/results", label: "Results", short: "Results", icon: BarChart3 },
  { to: "/analytics", label: "Analytics", short: "Analytics", icon: LineChart },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [collapsed, setCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const { dark, toggle: toggleTheme } = useTheme();
  const { data: profile } = useProfile();
  const watchFn = useServerFn(getWatchlist);
  const onboarded = !!profile?.onboarded;
  const { data: watchlist } = useQuery({
    queryKey: ["watchlist"],
    queryFn: () => watchFn(),
    enabled: onboarded,
  });

  useEffect(() => {
    setCollapsed(localStorage.getItem("ca-sidebar-collapsed") === "1");
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem("ca-sidebar-collapsed", next ? "1" : "0");
  };

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    router.navigate({ to: "/auth", replace: true });
  };

  const project = onboarded && (
    <ProjectSwitcher active={profile.active_project ?? null} projects={profile.projects ?? []} />
  );
  const subs = onboarded && <SubsEditor subs={profile.subscriber_count} />;
  const themeLabel = dark ? "Use light theme" : "Use dark theme";

  const row = cn(
    "flex h-9 items-center gap-2.5 rounded-md text-[15px] text-muted-foreground hover:bg-secondary hover:text-foreground",
    collapsed ? "w-9 justify-center" : "px-2.5",
  );
  const withTip = (label: string, el: ReactNode) =>
    collapsed ? (
      <Tooltip key={label}>
        <TooltipTrigger asChild>{el}</TooltipTrigger>
        <TooltipContent side="right">{label}</TooltipContent>
      </Tooltip>
    ) : (
      el
    );

  return (
    <TooltipProvider delayDuration={250}>
      <div className="flex min-h-screen">
        <aside
          className={cn(
            "sticky top-0 hidden h-screen shrink-0 flex-col gap-4 overflow-y-auto border-r bg-muted py-3.5 md:flex",
            collapsed ? "w-[60px] items-center px-2" : "w-[228px] px-3",
          )}
        >
          <div
            className={cn(
              "flex items-center",
              collapsed ? "flex-col gap-2" : "justify-between pl-2.5",
            )}
          >
            <Link
              to="/discover"
              aria-label="CreatorArena, go to Discover"
              className="wordmark text-[17px]"
            >
              {collapsed ? <Mark /> : "CreatorArena"}
            </Link>
            <IconButton
              label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              side="right"
              onClick={toggleCollapsed}
            >
              {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            </IconButton>
          </div>

          {!collapsed && onboarded && (
            <div>
              {project}
              {subs}
            </div>
          )}

          <nav aria-label="Main" className="flex flex-col gap-0.5">
            {withTip(
              "Search",
              <button
                key="search"
                type="button"
                onClick={() => setCommandOpen(true)}
                aria-label="Search pages, channels and projects"
                className={row}
              >
                <Search className="h-[18px] w-[18px] shrink-0" />
                {!collapsed && (
                  <>
                    Go to
                    <kbd className="ml-auto font-sans text-[13px]">⌘K</kbd>
                  </>
                )}
              </button>,
            )}
            {NAV.map(({ to, label, icon: Icon }) =>
              withTip(
                label,
                <Link
                  key={to}
                  to={to}
                  aria-label={collapsed ? label : undefined}
                  className={row}
                  activeProps={{ className: "bg-secondary font-semibold !text-foreground" }}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {!collapsed && label}
                </Link>,
              ),
            )}
          </nav>

          {!!watchlist?.length && (
            <nav aria-label="Watchlist" className="flex min-h-0 flex-col gap-0.5">
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[13px] text-muted-foreground">Watchlist</p>
              )}
              {watchlist.slice(0, 12).map((w) =>
                withTip(
                  w.channel_name,
                  <Link
                    key={w.id}
                    to="/teardown/$channelId"
                    params={{ channelId: w.competitor_channel_id }}
                    aria-label={collapsed ? w.channel_name : undefined}
                    className={row}
                    activeProps={{ className: "bg-secondary font-semibold !text-foreground" }}
                  >
                    <Avatar
                      src={w.thumbnail_url}
                      name={w.channel_name}
                      className="h-6 w-6 text-xs"
                    />
                    {!collapsed && <span className="truncate">{w.channel_name}</span>}
                  </Link>,
                ),
              )}
            </nav>
          )}

          <div className="mt-auto flex flex-col gap-0.5">
            {withTip(
              themeLabel,
              <button type="button" onClick={toggleTheme} aria-label={themeLabel} className={row}>
                {dark ? (
                  <Sun className="h-[18px] w-[18px]" />
                ) : (
                  <Moon className="h-[18px] w-[18px]" />
                )}
                {!collapsed && (dark ? "Light theme" : "Dark theme")}
              </button>,
            )}
            {withTip(
              "Sign out",
              <button type="button" onClick={signOut} aria-label="Sign out" className={row}>
                <LogOut className="h-[18px] w-[18px]" />
                {!collapsed && "Sign out"}
              </button>,
            )}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 border-b bg-background md:hidden">
            <div className="flex h-14 items-center justify-between pl-4 pr-2">
              <Link to="/discover" className="wordmark text-[17px]">
                CreatorArena
              </Link>
              <div className="flex">
                <IconButton label="Search" onClick={() => setCommandOpen(true)}>
                  <Search />
                </IconButton>
                <IconButton label={themeLabel} onClick={toggleTheme}>
                  {dark ? <Sun /> : <Moon />}
                </IconButton>
                <IconButton label="Sign out" onClick={signOut}>
                  <LogOut />
                </IconButton>
              </div>
            </div>
            {onboarded && (
              <div className="grid grid-cols-2 gap-1 border-t px-2 py-1">
                {project}
                {subs}
              </div>
            )}
          </header>

          <main className="flex-1 px-4 pb-28 pt-6 sm:px-8 md:pb-16 md:pt-8">
            <div className="mx-auto max-w-[1160px]">{children}</div>
          </main>

          {onboarded && (
            <nav
              aria-label="Main"
              className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
            >
              {NAV.map(({ to, short, icon: Icon }) => (
                <Link
                  key={to}
                  to={to}
                  className="flex h-14 flex-col items-center justify-center gap-0.5 text-xs text-muted-foreground"
                  activeProps={{ className: "font-semibold !text-foreground" }}
                >
                  <Icon className="h-5 w-5" />
                  {short}
                </Link>
              ))}
            </nav>
          )}
        </div>

        <CommandMenu
          open={commandOpen}
          onOpenChange={setCommandOpen}
          dark={dark}
          onToggleTheme={toggleTheme}
          onSignOut={signOut}
        />
      </div>
    </TooltipProvider>
  );
}
