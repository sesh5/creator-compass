import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import { Avatar, PageHeader } from "@/components/Primitives";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccount, exportMyData } from "@/lib/account.functions";
import { downloadText, errorText } from "@/lib/format";
import { useTheme } from "@/lib/theme";
import { useUser } from "@/lib/use-user";

export const Route = createFileRoute("/_authenticated/account")({
  head: () => ({
    meta: [{ title: "Your account | CreatorArena" }, { name: "robots", content: "noindex" }],
  }),
  component: AccountPage,
});

function Row({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-x-10 gap-y-3 border-t py-6 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h2>{title}</h2>
        <p className="mt-1 max-w-[58ch] text-muted-foreground">{children}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </section>
  );
}

function AccountPage() {
  const user = useUser();
  const qc = useQueryClient();
  const { dark, toggle } = useTheme();
  const exportFn = useServerFn(exportMyData);
  const deleteFn = useServerFn(deleteMyAccount);
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState("");

  const download = useMutation({
    mutationFn: () => exportFn(),
    onSuccess: ({ json }) => downloadText("creatorarena-my-data.json", json, "application/json"),
    onError: (e) => toast.error(errorText(e, "The download failed. Try again.")),
  });
  const remove = useMutation({
    mutationFn: () => deleteFn({ data: { confirm: "delete" } }),
    onSuccess: async () => {
      qc.clear();
      // The account is gone, so only this browser needs to forget it.
      await supabase.auth.signOut({ scope: "local" });
      window.location.assign("/");
    },
    onError: (e) => toast.error(errorText(e, "The account was not deleted. Try again.")),
  });

  return (
    <div className="max-w-[860px]">
      <PageHeader title="Your account" />
      <div className="mb-8 flex items-center gap-4">
        <Avatar src={user.picture} name={user.name} className="h-16 w-16 text-xl" />
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{user.name}</p>
          <p className="truncate text-muted-foreground">{user.email}</p>
          <p className="text-sm text-muted-foreground">
            {user.withGoogle ? "You sign in with Google." : "You sign in with your email address."}
          </p>
        </div>
      </div>

      <Row
        title="Theme"
        action={
          <Button variant="outline" onClick={toggle}>
            Use {dark ? "light" : "dark"} theme
          </Button>
        }
      >
        You are using the {dark ? "dark" : "light"} theme in this browser.
      </Row>
      <Row
        title="Search history"
        action={
          <Button asChild variant="outline">
            <Link to="/history">See or clear history</Link>
          </Button>
        }
      >
        Only you can see it. Each entry is deleted after 30 days.
      </Row>
      <Row
        title="Download your data"
        action={
          <Button variant="outline" onClick={() => download.mutate()} disabled={download.isPending}>
            {download.isPending ? "Collecting" : "Download"}
          </Button>
        }
      >
        One file with your projects, watchlists, history, ideas, results and questions.
      </Row>
      <Row
        title="Delete your account"
        action={
          <Button
            variant="outline"
            className="border-destructive text-destructive hover:text-destructive"
            onClick={() => {
              setTyped("");
              setDeleting(true);
            }}
          >
            Delete account
          </Button>
        }
      >
        Removes your sign-in and everything stored for you. The{" "}
        <Link to="/privacy" className="link">
          privacy page
        </Link>{" "}
        lists what that is.
      </Row>

      <AlertDialog open={deleting} onOpenChange={setDeleting}>
        <AlertDialogContent>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (typed.trim().toLowerCase() === "delete") remove.mutate();
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Delete your account?</AlertDialogTitle>
              <AlertDialogDescription>
                Every project, watchlist, idea and result for {user.email} is deleted. This cannot
                be undone, so download your data first if you want to keep it.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-delete">Type delete to confirm</Label>
              <Input
                id="confirm-delete"
                autoComplete="off"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel type="button">Keep my account</AlertDialogCancel>
              <Button
                type="submit"
                variant="destructive"
                disabled={typed.trim().toLowerCase() !== "delete" || remove.isPending}
              >
                {remove.isPending ? "Deleting" : "Delete account"}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
