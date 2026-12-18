import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import SettingsPage from "@/pages/SettingsPage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <SettingsPage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/settings")({
  component: RouteComponent,
});
