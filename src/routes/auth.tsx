import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getSettledSession } from "@/integrations/supabase/session";
import { lovable } from "@/integrations/lovable";
import { Mark } from "@/components/Primitives";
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
          "Access your CreatorArena workspace to get AI-generated video concepts and outcome tracking for your channel.",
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

  const onGoogle = async () => {
    setLoading(true);
    try {
      const res = await lovable.auth.signInWithOAuth("google", { redirect_uri: returnUrl });
      if (res.error) {
        toast.error(res.error.message ?? "Google sign-in failed");
        setLoading(false);
        return;
      }
      if (res.redirected) return;
      goPostAuth();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Sign-in failed");
      setLoading(false);
    }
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
    <main className="mx-auto min-h-screen max-w-sm px-5 pb-12 pt-[12vh]">
      <Link to="/" className="inline-flex items-center gap-2.5">
        <Mark />
        <span className="wordmark text-lg">CreatorArena</span>
      </Link>
      <h1 className="mt-9">{signingIn ? "Sign in" : "Create your account"}</h1>
      <p className="mt-1.5 text-muted-foreground">
        {signingIn
          ? "Your channels and ideas are where you left them."
          : "It is free and needs no card."}
      </p>

      <Button
        onClick={onGoogle}
        disabled={loading}
        variant="outline"
        size="lg"
        className="mt-7 w-full"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.1A6.6 6.6 0 0 1 5.48 12c0-.73.13-1.44.36-2.1V7.07H2.18A11 11 0 0 0 1 12c0 1.77.43 3.45 1.18 4.93l3.66-2.83Z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38Z"
          />
        </svg>
        Continue with Google
      </Button>
      <p className="my-5 text-sm text-muted-foreground">Or use your email address.</p>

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
    </main>
  );
}
