import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "@/lib/router-compat";
import { useAuthed } from "@/lib/session";
import EventDetailPage from "@/pages/EventDetailPage";

function RouteComponent() {
  const authed = useAuthed();
  return authed ? <EventDetailPage /> : <Navigate to="/login" replace />;
}

export const Route = createFileRoute("/event/$id")({
  component: RouteComponent,
});
