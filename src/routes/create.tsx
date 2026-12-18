import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import CreateEventPage from "@/pages/CreateEventPage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <CreateEventPage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/create")({
  component: RouteComponent,
});
