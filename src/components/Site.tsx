import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { Mark } from "@/components/Primitives";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export function Brand({ to = "/" }: { to?: "/" | "/discover" }) {
  return (
    <Link to={to} aria-label="CreatorArena home" className="flex shrink-0 items-center gap-2.5">
      <Mark />
      <span className="wordmark text-lg">CreatorArena</span>
    </Link>
  );
}

/** For the pages anyone can read. */
export function SiteHeader() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
  }, []);
  return (
    <header className="border-b">
      <div className="page flex h-16 items-center gap-6">
        <Brand />
        <nav aria-label="Main" className="ml-auto flex items-center gap-5">
          <Link to="/help" className="hover:underline">
            Help
          </Link>
          <Button asChild variant="outline">
            {signedIn ? (
              <Link to="/discover">Back to my channels</Link>
            ) : (
              <Link to="/auth">Sign in</Link>
            )}
          </Button>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t bg-muted">
      <div className="page flex flex-col gap-x-10 gap-y-4 py-8 text-sm text-muted-foreground md:flex-row md:justify-between">
        <p className="max-w-[62ch]">
          CreatorArena reads public numbers through YouTube API Services. It is not run or endorsed
          by YouTube, and it never asks for access to your YouTube account.
        </p>
        <nav aria-label="About this site" className="flex shrink-0 gap-6">
          <Link to="/help" className="hover:underline">
            Help
          </Link>
          <Link to="/privacy" className="hover:underline">
            Privacy
          </Link>
          <Link to="/terms" className="hover:underline">
            Terms
          </Link>
        </nav>
      </div>
    </footer>
  );
}

/** A page of plain writing. */
export function Article({
  title,
  updated,
  children,
}: {
  title: string;
  updated?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="page flex-1 pb-20 pt-10">
        <article className="prose-plain max-w-[68ch]">
          <h1>{title}</h1>
          {updated && <p className="text-sm text-muted-foreground">Last changed {updated}</p>}
          {children}
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
