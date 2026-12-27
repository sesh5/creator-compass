import { Link } from "@tanstack/react-router";
import { Check, ChevronsUpDown, Plus, Settings2 } from "lucide-react";
import { useState } from "react";
import { ProjectFormDialog } from "@/components/ProjectFormDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSwitchProject } from "@/lib/use-project";
import { cn } from "@/lib/utils";

type ProjectLite = { id: string; name: string; niche_keywords?: string[] | null };

export function ProjectSwitcher({
  active,
  projects,
}: {
  active: ProjectLite | null;
  projects: ProjectLite[];
}) {
  const [creating, setCreating] = useState(false);
  const switchProject = useSwitchProject();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Project: ${active?.name ?? "none"}. Switch project`}
          className="flex h-10 w-full items-center justify-between gap-2 rounded-md px-2.5 text-left font-semibold hover:bg-secondary"
        >
          <span className="truncate">{active?.name ?? "No project"}</span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          {projects.map((p) => {
            const isActive = p.id === active?.id;
            return (
              <DropdownMenuItem
                key={p.id}
                onClick={() => {
                  if (!isActive) switchProject.mutate(p.id);
                }}
                className="items-start gap-2 py-2"
              >
                <Check className={cn("mt-0.5 h-4 w-4", !isActive && "opacity-0")} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.name}</span>
                  {!!p.niche_keywords?.length && (
                    <span className="block truncate text-[13px] text-muted-foreground">
                      {p.niche_keywords.slice(0, 3).join(", ")}
                    </span>
                  )}
                </span>
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New project
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/projects">
              <Settings2 className="h-4 w-4" /> Manage projects
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ProjectFormDialog open={creating} onOpenChange={setCreating} />
    </>
  );
}
