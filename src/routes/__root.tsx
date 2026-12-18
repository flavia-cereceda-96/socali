// ported from main.tsx
import "../i18n";

import { useEffect, useState } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  type ErrorComponentProps,
  useRouter,
} from "@tanstack/react-router";
import type { Session } from "@supabase/supabase-js";
import { useTranslation } from "react-i18next";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { BottomNav } from "@/components/BottomNav";
import { NativePushBridge } from "@/components/NativePushBridge";
import { PushSoftPrompt } from "@/components/PushSoftPrompt";
import { WhatsNewModal } from "@/components/WhatsNewModal";
import { useSyncLanguageFromProfile } from "@/hooks/useLanguagePreference";
import { supabase } from "@/integrations/supabase/client";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import { AuthedContext } from "@/lib/session";
import { consumePendingInvite } from "@/pages/InviteEventPage";
import NotFound from "@/pages/NotFound";
import appCss from "../styles.css?url";

const TITLE = "Cali — A shared social calendar for friends";
const DESCRIPTION = "A friendly and social shared calendar app to help plan events with your loved ones";
const OG_IMAGE =
  "https://storage.googleapis.com/gpt-engineer-file-uploads/attachments/og-images/71ecd200-5f0d-4087-9573-d632e0d96b88";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0, viewport-fit=cover" },
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "author", content: "Lovable" },
      { property: "og:type", content: "website" },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@Lovable" },
      { name: "twitter:image", content: OG_IMAGE },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESCRIPTION },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,100..1000;1,9..40,100..1000&display=swap",
      },
      { rel: "icon", type: "image/png", sizes: "48x48", href: "/favicon-48.png" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: RootError,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function AuthedShell({ children }: { children: React.ReactNode }) {
  // Sync user's preferred language from profile once authenticated
  useSyncLanguageFromProfile();
  return <>{children}</>;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const { t } = useTranslation();

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      setSession(session);
      setLoading(false);
      if (event === "USER_UPDATED" && session?.user.email) {
        const { id, email } = session.user;
        setTimeout(() => {
          supabase
            .from("profiles")
            .update({ email })
            .eq("user_id", id)
            .then(() => {});
        }, 0);
      }
      if (event === "SIGNED_IN" && session) {
        const token = await consumePendingInvite();
        if (token) {
          // Defer to give router time to mount
          setTimeout(() => {
            window.location.assign(`/invite/event/${token}`);
          }, 50);
        }
      }
    });

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <div id="root" className="flex min-h-screen items-center justify-center">
        {/* The server renders this in the default language; the browser may pick another. */}
        <div className="text-muted-foreground text-sm" suppressHydrationWarning>
          {t("common.loading")}
        </div>
      </div>
    );
  }

  const authed = !!session;

  return (
    <QueryClientProvider client={queryClient}>
        <AuthedContext.Provider value={authed}>
          <div id="root">
            <Toaster />
            <Sonner />
            <NativePushBridge userId={session?.user.id} />
            {session && <PushSoftPrompt />}
            <AuthedShell>
              <Outlet />
              {authed && <BottomNav />}
              {authed && <WhatsNewModal />}
            </AuthedShell>
          </div>
        </AuthedContext.Provider>
    </QueryClientProvider>
  );
}

function RootError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();

  useEffect(() => {
    console.error(error);
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="max-w-sm text-center">
        <h1 className="text-2xl font-bold text-foreground">This page didn't load</h1>
        <p className="mt-2 text-sm text-muted-foreground">Something went wrong on our side. Please try again.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="h-11 rounded-2xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
          >
            Try again
          </button>
          <Link
            to="/"
            className="flex h-11 items-center rounded-2xl bg-muted px-5 text-sm font-semibold text-foreground"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}
