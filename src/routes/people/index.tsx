import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import PeoplePage from "@/pages/PeoplePage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <PeoplePage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/people/")({
  component: RouteComponent,
});
