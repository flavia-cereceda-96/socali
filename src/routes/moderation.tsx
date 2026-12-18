import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import ModerationPage from "@/pages/ModerationPage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <ModerationPage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/moderation")({
  component: RouteComponent,
});
