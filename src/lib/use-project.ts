import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCallback } from "react";
import { toast } from "sonner";
import { getMyProfile } from "./profile.functions";
import { setActiveProject } from "./projects.functions";
import { errorText } from "./format";

export function useProfile() {
  const fn = useServerFn(getMyProfile);
  return useQuery({ queryKey: ["profile"], queryFn: () => fn() });
}

/** Everything on screen belongs to one project, so all of it reloads when the project changes. */
export function useRefreshProject() {
  const qc = useQueryClient();
  return useCallback(
    () =>
      Promise.all(
        [
          "profile",
          "projects",
          "watchlist",
          "watchlist-videos",
          "plans",
          "outcomes",
          "project-analytics",
        ].map((key) => qc.invalidateQueries({ queryKey: [key] })),
      ),
    [qc],
  );
}

export function useSwitchProject() {
  const fn = useServerFn(setActiveProject);
  const refresh = useRefreshProject();
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: refresh,
    onError: (e) => toast.error(errorText(e, "Could not switch project")),
  });
}
