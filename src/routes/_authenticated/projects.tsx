import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CopyButton, IconButton, PageHeader } from "@/components/Primitives";
import { ProjectFormDialog } from "@/components/ProjectFormDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorText, formatNumber } from "@/lib/format";
import { deleteProject, listProjects } from "@/lib/projects.functions";
import { useProfile, useRefreshProject, useSwitchProject } from "@/lib/use-project";

export const Route = createFileRoute("/_authenticated/projects")({
  head: () => ({
    meta: [{ title: "Projects | CreatorArena" }, { name: "robots", content: "noindex" }],
  }),
  component: ProjectsPage,
});

type Project = Awaited<ReturnType<typeof listProjects>>[number];

function ProjectsPage() {
  const listFn = useServerFn(listProjects);
  const delFn = useServerFn(deleteProject);
  const refresh = useRefreshProject();
  const switchProject = useSwitchProject();
  const { data: projects } = useQuery({ queryKey: ["projects"], queryFn: () => listFn() });
  const { data: profile } = useProfile();
  const activeId = profile?.active_project?.id ?? null;

  // Signed-in pages render in the browser only, so the address always matches the site being used.
  const mcpAddress = `${window.location.origin}/mcp`;
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [toDelete, setToDelete] = useState<Project | null>(null);

  const del = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => {
      refresh();
      setToDelete(null);
    },
    onError: (e) => toast.error(errorText(e, "Could not delete the project")),
  });

  return (
    <div>
      <PageHeader
        title="Projects"
        action={
          <Button onClick={() => setCreating(true)}>
            <Plus /> New project
          </Button>
        }
      >
        Keep one project for each channel or subject. Each has its own watchlist, ideas and results.
      </PageHeader>

      <ul className="border-t">
        {(projects ?? []).map((p) => {
          const active = p.id === activeId;
          return (
            <li
              key={p.id}
              className="flex flex-col gap-3 border-b py-4 md:flex-row md:items-center md:justify-between"
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {p.name}
                  {active && (
                    <span className="ml-2.5 text-sm font-normal text-success">Open now</span>
                  )}
                </p>
                <p className="text-sm text-muted-foreground">
                  {p.channel_title && `${p.channel_title}, `}
                  {formatNumber(p.subscriber_count ?? 0)} subscribers. About{" "}
                  {(p.niche_keywords ?? []).join(", ")}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {!active && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => switchProject.mutate(p.id)}
                    disabled={switchProject.isPending}
                  >
                    Open
                  </Button>
                )}
                <IconButton label={`Edit ${p.name}`} onClick={() => setEditing(p)}>
                  <Pencil />
                </IconButton>
                <IconButton
                  label={
                    (projects?.length ?? 0) > 1
                      ? `Delete ${p.name}`
                      : "Your only project cannot be deleted"
                  }
                  onClick={() => (projects?.length ?? 0) > 1 && setToDelete(p)}
                  aria-disabled={(projects?.length ?? 0) <= 1}
                  className="aria-disabled:opacity-40"
                >
                  <Trash2 />
                </IconButton>
              </div>
            </li>
          );
        })}
      </ul>

      <section className="mt-14 max-w-2xl">
        <h2>Use your research inside Claude</h2>
        <p className="mt-1.5 text-muted-foreground">
          Add this address to Claude as a custom connector and sign in. Claude can then read your
          projects, watchlist, teardowns and ideas. It cannot change anything.
        </p>
        <div className="mt-3 flex gap-2">
          <Input
            readOnly
            aria-label="Connector address"
            value={mcpAddress}
            onFocus={(e) => e.target.select()}
          />
          <CopyButton text={mcpAddress}>Copy</CopyButton>
        </div>
      </section>

      <ProjectFormDialog open={creating} onOpenChange={setCreating} />
      <ProjectFormDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        existing={editing}
      />

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {toDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Its watchlist, ideas and tracked results are deleted with it. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => toDelete && del.mutate(toDelete.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete project
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
