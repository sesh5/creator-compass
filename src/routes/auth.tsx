import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getSettledSession } from "@/integrations/supabase/session";
import { GoogleButton } from "@/components/GoogleButton";
import { Brand, SiteFooter } from "@/components/Site";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";

function safeNext(next: string | undefined): string | null {
  if (!next) return null;
  if (!next.startsWith("/") || next.startsWith("//")) return null;
  return next;
}

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({
    next: typeof s.next === "string" ? s.next : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in to CreatorArena" },
      {
        name: "description",
        content:
          "Sign in or create a free CreatorArena account to plan your next YouTube video and track whether it grew your channel.",
      },
      { property: "og:title", content: "Sign in to CreatorArena" },
      {
        property: "og:description",
        content:
          "Sign in or create a free CreatorArena account to plan your next YouTube video and track whether it grew your channel.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://creatorarena.lovable.app/auth" },
      { name: "robots", content: "noindex" },
    ],
    links: [{ rel: "canonical", href: "https://creatorarena.lovable.app/auth" }],
  }),
  beforeLoad: async ({ search }) => {
    if (typeof window === "undefined") return;
    const session = await getSettledSession();
    if (session) {
      const next = safeNext(search.next);
      if (next) throw redirect({ href: next });
      throw redirect({ to: "/discover" });
    }
  },
  component: AuthPage,
});

function AuthPage() {
  const router = useRouter();
  const { next: rawNext } = Route.useSearch();
  const next = safeNext(rawNext);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Where to return after auth (Google OAuth round-trip and email confirmation).
  // Must be a full same-origin URL. Preserve ?next=... so consent flows resume.
  const returnUrl =
    typeof window !== "undefined"
      ? next
        ? `${window.location.origin}/auth?next=${encodeURIComponent(next)}`
        : window.location.origin
      : "/";

  const goPostAuth = () => {
    if (next) window.location.href = next;
    else router.navigate({ to: "/discover" });
  };

  const onEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: returnUrl },
        });
        if (error) throw error;
        if (!data.session) {
          toast.success("Check your email and confirm your account, then sign in here.");
          setMode("signin");
          setPassword("");
          return;
        }
        toast.success("Account created");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      goPostAuth();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const signingIn = mode === "signin";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b">
        <div className="page flex h-16 items-center">
          <Brand />
        </div>
      </header>
      <main className="mx-auto w-full max-w-[440px] flex-1 px-5 pb-16 pt-12">
        <h1>{signingIn ? "Sign in" : "Create your account"}</h1>
        <p className="mt-1.5 text-muted-foreground">
          {signingIn
            ? "Your channels and ideas are where you left them."
            : "It is free and needs no card."}
        </p>

        <GoogleButton returnTo={returnUrl} onDone={goPostAuth} className="mt-7 w-full" />
        <p className="mt-2.5 text-sm text-muted-foreground">
          Google will mention Lovable, the company that hosts this site.
        </p>

        <h2 className="mb-3 mt-9 border-t pt-7 text-base">
          {signingIn ? "Or sign in with your email address" : "Or use your email address"}
        </h2>
        <form onSubmit={onEmail} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete={signingIn ? "current-password" : "new-password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pr-11"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                title={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {!signingIn && <p className="text-sm text-muted-foreground">Six characters or more.</p>}
          </div>
          <Button type="submit" size="lg" disabled={loading} className="w-full">
            {loading ? "One moment" : signingIn ? "Sign in" : "Create account"}
          </Button>
        </form>

        <p className="mt-6 text-sm text-muted-foreground">
          {signingIn ? "New here?" : "Already have an account?"}{" "}
          <button
            type="button"
            onClick={() => setMode(signingIn ? "signup" : "signin")}
            className="link"
          >
            {signingIn ? "Create an account" : "Sign in"}
          </button>
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          By signing in you agree to the{" "}
          <Link to="/terms" className="link">
            terms
          </Link>{" "}
          and the{" "}
          <Link to="/privacy" className="link">
            privacy page
          </Link>
          . Other users cannot see what you search for or save.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
