import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import PersonPage from "@/pages/PersonPage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <PersonPage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/person/$userId")({
  component: RouteComponent,
});
