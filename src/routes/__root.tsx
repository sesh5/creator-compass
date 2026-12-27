import type { ErrorComponentProps } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { supabase } from "@/integrations/supabase/client";
import { Mark } from "@/components/Primitives";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";

function Message({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <main className="mx-auto min-h-screen max-w-xl px-6 pt-[18vh]">
      <Mark className="mb-6 h-8 w-8" />
      <h1>{title}</h1>
      <div className="mt-2 space-y-2 text-muted-foreground">{children}</div>
      <div className="mt-6 flex flex-wrap gap-2">{actions}</div>
    </main>
  );
}

function NotFoundComponent() {
  return (
    <Message
      title="There is no page here"
      actions={
        <Button asChild>
          <Link to="/">Go to the start</Link>
        </Button>
      }
    >
      <p>The link may be old or have a letter missing.</p>
    </Message>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <Message
      title="This page did not load"
      actions={
        <>
          <Button
            onClick={() => {
              router.invalidate();
              reset();
            }}
          >
            Try again
          </Button>
          <Button asChild variant="outline">
            <a href="/">Go to the start</a>
          </Button>
        </>
      }
    >
      <p>Trying again usually fixes it. If it does not, this is what went wrong:</p>
      <p className="break-words text-sm">{(error as Error).message}</p>
    </Message>
  );
}

const TITLE = "CreatorArena: see which YouTube videos work for channels like yours";
const DESCRIPTION =
  "See which videos beat the size of the channels like yours, get ideas built on them, and track how your own versions do.";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "google-site-verification", content: "dSxvkgUq7rTxlUE0Nxj7FUsv9F3lOh90Rngv0c-QZiI" },
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESCRIPTION },
      {
        property: "og:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/ad5936dc-c40c-4cad-9f3c-b8c087445180/id-preview-4833e81c--2c5d4f54-03ce-443d-b997-94722fb6dcfd.lovable.app-1782975493623.png",
      },
      {
        name: "twitter:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/ad5936dc-c40c-4cad-9f3c-b8c087445180/id-preview-4833e81c--2c5d4f54-03ce-443d-b997-94722fb6dcfd.lovable.app-1782975493623.png",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Mona+Sans:wdth,wght@100..125,400..800&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

// Runs before first paint so a saved dark preference never flashes white.
const themeInitScript = `try{if(localStorage.getItem("ca-theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    // Versions before the history table kept suggestions here, where the next person could find them.
    for (const key of Object.keys(localStorage))
      if (key.startsWith("ca-suggestions:")) localStorage.removeItem(key);

    let current: string | undefined;
    const { data: sub } = supabase.auth.onAuthStateChange(async (event, session) => {
      const before = current;
      current = session?.user.id;
      // Someone else signed in on this browser, perhaps in another tab. Nothing of the last person stays.
      if (before && current && before !== current) queryClient.clear();
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      if (event === "SIGNED_OUT") {
        // Cancel in-flight protected queries and navigate away BEFORE invalidating,
        // so protected loaders don't re-fire with no bearer token and 401 the app.
        await queryClient.cancelQueries();
        queryClient.clear();
        await router.navigate({ to: "/auth", replace: true });
        return;
      }
      router.invalidate();
      queryClient.invalidateQueries();
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <Toaster position="bottom-center" />
    </QueryClientProvider>
  );
}
