import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import OnboardingPage from "@/pages/OnboardingPage";

function RouteComponent() {
  const authed = useAuthed();
  return !authed ? <OnboardingPage /> : <Navigate to="/" replace />;
}

export const Route = createFileRoute("/onboarding")({
  component: RouteComponent,
});
