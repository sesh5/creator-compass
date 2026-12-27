import { Link, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { BarChart3, Clapperboard, History, LineChart, Moon, Sun, Tv } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar } from "@/components/Primitives";
import { ProjectSwitcher } from "@/components/ProjectSwitcher";
import { SearchBox } from "@/components/SearchBox";
import { Brand, SiteFooter } from "@/components/Site";
import { SubsEditor } from "@/components/SubsEditor";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TooltipProvider } from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { useTheme } from "@/lib/theme";
import { useMoveOldSuggestions } from "@/lib/use-history";
import { useProfile } from "@/lib/use-project";
import { useUser } from "@/lib/use-user";

const NAV = [
  { to: "/discover", label: "Discover", short: "Discover", icon: Tv },
  { to: "/plan", label: "What to make", short: "Make", icon: Clapperboard },
  { to: "/results", label: "Results", short: "Results", icon: BarChart3 },
  { to: "/analytics", label: "Analytics", short: "Analytics", icon: LineChart },
  { to: "/history", label: "History", short: "History", icon: History },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { data: profile } = useProfile();
  const onboarded = !!profile?.onboarded;
  useMoveOldSuggestions(onboarded ? profile.projects?.map((p) => p.id) : undefined);

  const project = onboarded && (
    <>
      <ProjectSwitcher active={profile.active_project ?? null} projects={profile.projects ?? []} />
      <SubsEditor subs={profile.subscriber_count} />
    </>
  );

  return (
    <TooltipProvider delayDuration={250}>
      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-40 border-b bg-background">
          <div className="page flex h-16 items-center justify-between gap-6">
            <Brand to="/discover" />
            {onboarded && <SearchBox className="hidden max-w-[560px] flex-1 md:flex" />}
            <AccountMenu />
          </div>
          {onboarded && (
            <>
              <div className="page pb-3 md:hidden">
                <SearchBox />
              </div>
              <div className="page hidden h-11 items-stretch justify-between gap-6 md:flex">
                <nav aria-label="Main" className="flex items-stretch gap-7">
                  {NAV.map(({ to, label }) => (
                    <Link
                      key={to}
                      to={to}
                      className="flex items-center border-b-[3px] border-transparent pt-[3px] hover:border-border"
                      activeProps={{ className: "!border-foreground font-semibold" }}
                    >
                      {label}
                    </Link>
                  ))}
                </nav>
                <div className="flex min-w-0 items-center gap-1">{project}</div>
              </div>
            </>
          )}
        </header>

        {onboarded && (
          <div className="page flex items-center justify-between gap-2 border-b py-1 md:hidden">
            {project}
          </div>
        )}

        <main className="page flex-1 pb-20 pt-7 md:pt-9">{children}</main>

        <div className={onboarded ? "pb-16 md:pb-0" : undefined}>
          <SiteFooter />
        </div>

        {onboarded && (
          <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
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
    </TooltipProvider>
  );
}

function AccountMenu() {
  const router = useRouter();
  const qc = useQueryClient();
  const user = useUser();
  const { dark, toggle } = useTheme();

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    router.navigate({ to: "/auth", replace: true });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account: ${user.name}`}
        className="shrink-0 rounded-full hover:opacity-85"
      >
        <Avatar src={user.picture} name={user.name} className="h-9 w-9" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 text-[15px]">
        <DropdownMenuLabel className="px-3 py-2.5 font-normal">
          <span className="block truncate font-semibold">{user.name}</span>
          <span className="block truncate text-sm text-muted-foreground">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="px-3 py-2 text-[15px]">
          <Link to="/account">Account and privacy</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="px-3 py-2 text-[15px]">
          <Link to="/projects">Projects</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="px-3 py-2 text-[15px]">
          <Link to="/help">Help</Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={toggle} className="justify-between px-3 py-2 text-[15px]">
          Use {dark ? "light" : "dark"} theme
          {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut} className="px-3 py-2 text-[15px]">
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
