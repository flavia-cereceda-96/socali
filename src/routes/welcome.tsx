import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import SplashPage from "@/pages/SplashPage";

function RouteComponent() {
  const authed = useAuthed();
  return !authed ? <SplashPage /> : <Navigate to="/" replace />;
}

export const Route = createFileRoute("/welcome")({
  component: RouteComponent,
});
