import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import ProfilePage from "@/pages/ProfilePage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <ProfilePage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/profile")({
  component: RouteComponent,
});
