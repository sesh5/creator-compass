import type { User } from "@supabase/supabase-js";
import { useRouteContext } from "@tanstack/react-router";

/** What the sign-in tells us about the person. Google sends a name and a picture, email does not. */
export function describeUser(user: User) {
  const meta = (user.user_metadata ?? {}) as Record<string, string | undefined>;
  const email = user.email ?? "";
  const providers = (user.app_metadata?.providers as string[] | undefined) ?? [];
  return {
    email,
    name: meta.full_name || meta.name || email.split("@")[0] || "You",
    picture: meta.avatar_url || meta.picture || null,
    withGoogle: providers.includes("google"),
  };
}

export function useUser() {
  return describeUser(useRouteContext({ from: "/_authenticated" }).user);
}
